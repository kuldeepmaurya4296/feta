import type { AccountRole, OtpChannel, UserAccount } from "@/data/types";
import { API_PAYMENTS, DEMO_MODE } from "@/lib/demo";
import { MIN_PASSWORD_LENGTH } from "@/lib/schemas/auth";
import { demoPasswordHash, makeOtp } from "@/lib/demoAuth";
import { timeId } from "@/lib/ids";
import { maskAddress, otpChannels } from "@/lib/messaging";
import { fail, ok, type Result } from "@/lib/result";
import { phoneDigits, validateEmail, validateIndianPhone } from "@/lib/validation";
import type { SliceContext } from "./types";

/** Codes waiting to be typed in. The server keeps these in its database with a short expiry. */
export type OtpStore = Map<string, { code: string; accountId: string; expiresAt: number; attempts: number; sentAt: number }>;

const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_SECONDS = 30;

const norm = (identifier: string) => identifier.trim().toLowerCase();

/** Problem with a new password, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  return null;
}

export function createAuthActions(ctx: SliceContext, otps: OtpStore) {
  const { state, setState, send, log, actor } = ctx;

  /** Finds an account by email, phone (last 10 digits) or, for students, roll number. */
  const findAccount = (identifier: string): UserAccount | undefined => {
    const q = norm(identifier);
    if (!q) return undefined;
    const digits = phoneDigits(q);
    const byRoll = state.students.find((s) => s.rollNo.toLowerCase() === q);
    return state.accounts.find(
      (a) =>
        a.email.toLowerCase() === q ||
        (digits.length === 10 && phoneDigits(a.phone) === digits) ||
        (byRoll && a.studentId === byRoll._id)
    );
  };

  /**
   * Looks the account up in the latest state, so an account made in the same click can be signed in.
   * Admins start with `secondStepPending` until they enter the code sent to their email.
   */
  const startSessionWhere = (match: (a: UserAccount) => boolean, { secondStep = true } = {}) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const account = prev.accounts.find(match);
      if (!account || account.status !== "active") return prev;
      return {
        ...prev,
        session: {
          userId: account._id,
          role: account.role,
          signedInAt: now,
          ...(secondStep && account.role === "admin" ? { secondStepPending: true } : {}),
        },
        accounts: prev.accounts.map((a) => (a._id === account._id ? { ...a, lastLoginAt: now } : a)),
      };
    });
  };
  const startSession = (account: UserAccount) => startSessionWhere((a) => a._id === account._id);

  const blocked = (account: UserAccount | undefined): string | null => {
    if (!account) return "No account found with that email, phone or roll number.";
    if (account.status === "disabled") return "This account is switched off. Please contact the FETA front desk.";
    if (account.studentId && state.students.find((s) => s._id === account.studentId)?.status === "dropped")
      return "This enrollment is closed. Please contact the FETA front desk.";
    return null;
  };

  /** Creates a code, sends it and remembers it under `key`. */
  const issueCode = (
    key: string,
    accountId: string,
    to: { name: string; email?: string; phone?: string; studentId?: string },
    channel: OtpChannel,
    subject: string,
    what: string,
    event: "otp" | "password_reset" = "otp"
  ): Result<{ code: string }> => {
    const pending = otps.get(key);
    if (pending && Date.now() - pending.sentAt < OTP_RESEND_SECONDS * 1000)
      return fail("rate_limited", `Please wait ${OTP_RESEND_SECONDS} seconds before asking for a new code.`);
    const code = makeOtp();
    otps.set(key, { code, accountId, expiresAt: Date.now() + OTP_MINUTES * 60_000, attempts: 0, sentAt: Date.now() });
    send(event, to, { subject, body: `${code} is your FETA ${what} code. It works for ${OTP_MINUTES} minutes. Never share it with anyone.` }, channel);
    return ok({ code });
  };

  /** Checks a code kept under `key`; a right code is used up, five wrong ones void it. */
  const consumeCode = (key: string, code: string): Result<{ accountId: string }> => {
    const pending = otps.get(key);
    if (!pending || pending.expiresAt < Date.now()) {
      otps.delete(key);
      return fail("invalid", "This code has expired. Ask for a new one.", "code");
    }
    if (pending.attempts >= OTP_MAX_ATTEMPTS) {
      otps.delete(key);
      return fail("rate_limited", "Too many wrong codes. Ask for a new one.", "code");
    }
    if (pending.code !== code.trim()) {
      pending.attempts += 1;
      return fail("invalid", "That code is not right. Check the latest message and try again.", "code");
    }
    otps.delete(key);
    return ok({ accountId: pending.accountId });
  };

  const registrationKey = (channel: OtpChannel, address: string) =>
    `register:${channel === "email" ? address.trim().toLowerCase() : phoneDigits(address)}`;

  /** Website registration: a code to the email (or phone) the visitor typed, before any account exists. */
  const requestRegistrationCode = (address: string, channel: OtpChannel): Result<{ sentTo: string; demoCode?: string }> => {
    const problem = channel === "email" ? validateEmail(address, true) : validateIndianPhone(address);
    if (problem) return fail("invalid", problem, "identifier");
    const res = issueCode(
      registrationKey(channel, address),
      "",
      channel === "email" ? { name: "New student", email: address.trim() } : { name: "New student", phone: address.trim() },
      channel,
      "Your FETA registration code",
      "registration"
    );
    if (!res.ok) return res;
    return ok({ sentTo: maskAddress(address.trim()), demoCode: DEMO_MODE ? res.data.code : undefined });
  };

  /** Checks the registration code sent to this email or phone. */
  const checkRegistrationCode = (email: string | undefined, phone: string, code: string): Result<true> => {
    if (!/^\d{6}$/.test(code.trim())) return fail("invalid", "Enter the 6-digit code we sent you.", "code");
    const keys = [email ? registrationKey("email", email) : "", registrationKey("sms", phone)].filter(Boolean);
    const key = keys.find((k) => otps.has(k));
    if (!key) return fail("invalid", "Ask for a code first, or ask for a new one.", "code");
    const res = consumeCode(key, code);
    return res.ok ? ok(true) : res;
  };

  const requestOtp = (
    identifier: string,
    channel: OtpChannel,
    purpose: "login" | "reset" | "registration" = "login"
  ): Result<{ sentTo: string; demoCode?: string }> => {
    if (!otpChannels(state.notificationSettings).includes(channel))
      return fail("unavailable", "Codes can't be sent this way right now. Choose another option.");
    if (purpose === "registration") return requestRegistrationCode(identifier, channel);
    const account = findAccount(identifier);
    const problem = blocked(account);
    if (problem || !account) return fail("not_found", problem ?? "Account not found.", "identifier");
    const address = channel === "email" ? account.email : account.phone;
    if (!address?.trim())
      return fail("invalid", channel === "email" ? "This account has no email address." : "This account has no phone number.");
    const res = issueCode(
      norm(identifier),
      account._id,
      { name: account.name, email: account.email, phone: account.phone, studentId: account.studentId },
      channel,
      purpose === "reset" ? "Your FETA password reset code" : "Your FETA sign-in code",
      purpose === "reset" ? "password reset" : "sign-in",
      purpose === "reset" ? "password_reset" : "otp"
    );
    if (!res.ok) return res;
    return ok({ sentTo: maskAddress(address), demoCode: DEMO_MODE ? res.data.code : undefined });
  };

  const checkOtp = (identifier: string, code: string): Result<UserAccount> => {
    const pending = otps.get(norm(identifier));
    // The account is checked before the code is used up, so a switched-off account keeps its code void.
    const account = pending ? state.accounts.find((a) => a._id === pending.accountId) : undefined;
    if (pending && pending.expiresAt >= Date.now() && pending.code === code.trim()) {
      const problem = blocked(account);
      if (problem || !account) return fail("forbidden", problem ?? "Account not found.");
    }
    const res = consumeCode(norm(identifier), code);
    if (!res.ok) return res;
    return account ? ok(account) : fail("forbidden", "Account not found.");
  };

  // ---------------- Admin second step (decision H) ----------------
  const secondStepKey = (userId: string) => `second-step:${userId}`;

  /** The admin who signed in but still owes the emailed code, or an error. */
  const pendingAdmin = (): Result<UserAccount> => {
    const account = state.accounts.find((a) => a._id === state.session?.userId && a.status === "active");
    if (!account) return fail("unauthenticated", "Please sign in again.");
    if (account.role !== "admin" || !state.session?.secondStepPending) return fail("conflict", "No code is needed for this account.");
    return ok(account);
  };

  /** Sends the admin's sign-in code, to their email when email is set up, otherwise to their phone. */
  const requestSecondStep = (): Result<{ sentTo: string; demoCode?: string }> => {
    const who = pendingAdmin();
    if (!who.ok) return who;
    const account = who.data;
    const channels = otpChannels(state.notificationSettings);
    const channel: OtpChannel | undefined =
      channels.includes("email") && account.email ? "email" : channels.find((c) => c !== "email" && account.phone);
    if (!channel) return fail("unavailable", "Codes can't be sent right now. Ask the developer to set up email in Settings → Messages.");
    const address = channel === "email" ? account.email : account.phone;
    const res = issueCode(
      secondStepKey(account._id),
      account._id,
      { name: account.name, email: account.email, phone: account.phone },
      channel,
      "Your FETA admin sign-in code",
      "admin sign-in"
    );
    if (!res.ok) return res;
    return ok({ sentTo: maskAddress(address), demoCode: DEMO_MODE ? res.data.code : undefined });
  };

  /** Checks the admin's code and opens the admin panel for this session. */
  const verifySecondStep = (code: string): Result<UserAccount> => {
    const who = pendingAdmin();
    if (!who.ok) return who;
    if (!/^\d{6}$/.test(code.trim())) return fail("invalid", "Enter the 6-digit code.", "code");
    const res = consumeCode(secondStepKey(who.data._id), code);
    if (!res.ok) return res;
    setState((prev) =>
      prev.session?.userId === who.data._id ? { ...prev, session: { ...prev.session, secondStepPending: false } } : prev
    );
    return ok(who.data);
  };

  const verifyOtpAndSignIn = (identifier: string, code: string): Result<UserAccount> => {
    const res = checkOtp(identifier, code);
    if (res.ok) startSession(res.data);
    return res;
  };

  const signInWithPassword = (identifier: string, password: string): Result<UserAccount> => {
    const account = findAccount(identifier);
    const problem = blocked(account);
    if (problem || !account) return fail("not_found", problem ?? "Account not found.", "identifier");
    if (!account.passwordHash)
      return fail("invalid", "No password is set for this account yet. Sign in with a code, then set one in your profile.", "password");
    if (account.passwordHash !== demoPasswordHash(password))
      return fail("invalid", "Wrong password. Try again or use “Forgot password”.", "password");
    startSession(account);
    return ok(account);
  };

  const resetPasswordWithOtp = (identifier: string, code: string, newPassword: string): Result<UserAccount> => {
    const weak = passwordProblem(newPassword);
    if (weak) return fail("invalid", weak, "password");
    const res = checkOtp(identifier, code);
    if (!res.ok) return res;
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a._id === res.data._id ? { ...a, passwordHash: demoPasswordHash(newPassword) } : a)),
    }));
    startSession(res.data);
    return ok(res.data);
  };

  /** Signed-in user changes (or first sets) their password. */
  const changePassword = (currentPassword: string, newPassword: string): Result<true> => {
    const account = state.accounts.find((a) => a._id === state.session?.userId);
    if (!account) return fail("unauthenticated", "Please sign in again.");
    if (account.passwordHash && account.passwordHash !== demoPasswordHash(currentPassword))
      return fail("invalid", "Your current password is not right.", "current");
    const weak = passwordProblem(newPassword);
    if (weak) return fail("invalid", weak, "password");
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a._id === account._id ? { ...a, passwordHash: demoPasswordHash(newPassword) } : a)),
    }));
    return ok(true);
  };

  const signOut = () => setState((prev) => ({ ...prev, session: null }));

  /**
   * A visitor who just registered is signed in to their new account. Staff registering
   * someone at the centre stay signed in as themselves. (The server returns the new session.)
   */
  const signInRegisteredStudent = (studentId: string) => {
    if (state.session) return;
    startSessionWhere((a) => a.studentId === studentId);
  };

  /**
   * API sign-in (NEXT_PUBLIC_API_AUTH): the server has signed this person in; the browser follows.
   * The server already decided; this only mirrors it, so it skips the browser's own checks.
   */
  const adoptServerSession = (who: { userId: string; role: AccountRole; secondStepPending: boolean; name?: string; studentId?: string; facultyId?: string }) => {
    // With registration on the API (M3) the server makes logins the browser never saw: a student's login is
    // matched by their student record, or made from what the server said.
    const known = state.accounts.some((a) => a._id === who.userId);
    const byStudent = !known && API_PAYMENTS && who.studentId ? state.accounts.find((a) => a.studentId === who.studentId) : undefined;
    if (!known && !(API_PAYMENTS && who.role === "student" && who.studentId)) {
      return fail("not_found", "Your account isn't in this app's data yet. Please contact the FETA front desk.");
    }
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      accounts: known
        ? prev.accounts
        : byStudent
          ? prev.accounts.map((a) => (a._id === byStudent._id ? { ...a, _id: who.userId } : a))
          : [
              ...prev.accounts,
              { _id: who.userId, role: who.role, name: who.name ?? "", email: "", phone: "", studentId: who.studentId, status: "active" as const, createdAt: now },
            ],
      session: {
        userId: who.userId,
        role: who.role,
        signedInAt: prev.session?.userId === who.userId ? prev.session.signedInAt : now,
        ...(who.role === "admin" && who.secondStepPending ? { secondStepPending: true } : {}),
      },
    }));
    return ok(true);
  };

  /** Demo shortcut: sign in as any account without a password. */
  const demoSignInAs = (accountId: string) => {
    const account = state.accounts.find((a) => a._id === accountId);
    // Demo shortcut only, so it skips the admin code. It is removed with the backend.
    if (DEMO_MODE && account) startSessionWhere((a) => a._id === account._id, { secondStep: false });
  };

  // ---------------- Staff accounts (Admin → Settings → Staff) ----------------
  const contactProblem = (email: string, phone: string, exceptId?: string): string | null => {
    const emailErr = validateEmail(email, true);
    if (emailErr) return emailErr;
    const phoneErr = validateIndianPhone(phone);
    if (phoneErr) return phoneErr;
    const clash = state.accounts.find(
      (a) =>
        a._id !== exceptId &&
        (a.email.toLowerCase() === email.trim().toLowerCase() || phoneDigits(a.phone) === phoneDigits(phone))
    );
    return clash ? `${clash.name} already uses this email or phone number.` : null;
  };

  const addStaffAccount = (input: {
    role: Exclude<AccountRole, "student">;
    name: string;
    email: string;
    phone: string;
    facultyId?: string;
    password: string;
  }): Result<UserAccount> => {
    if (!input.name.trim()) return fail("invalid", "Enter the person's name.", "name");
    const problem = contactProblem(input.email, input.phone);
    if (problem) return fail("conflict", problem);
    const weak = passwordProblem(input.password);
    if (weak) return fail("invalid", weak, "password");
    if (input.role === "trainer" && !input.facultyId) return fail("invalid", "Pick the trainer profile this login belongs to.", "facultyId");
    if (input.facultyId && state.accounts.some((a) => a.facultyId === input.facultyId))
      return fail("conflict", "This trainer already has a login.", "facultyId");
    const account: UserAccount = {
      _id: timeId("acc"),
      role: input.role,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      facultyId: input.role === "trainer" ? input.facultyId : undefined,
      passwordHash: demoPasswordHash(input.password),
      status: "active",
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, accounts: [...prev.accounts, account] }));
    log("staff", account._id, "created", `Created ${input.role.replace("_", " ")} login for ${account.name}`);
    return ok(account);
  };

  const updateAccount = (
    accountId: string,
    patch: Partial<Pick<UserAccount, "name" | "email" | "phone" | "role" | "facultyId">>
  ): Result<true> => {
    const current = state.accounts.find((a) => a._id === accountId);
    if (!current) return fail("not_found", "Account not found.");
    if (current.role === "student" || (patch.role && (patch.role as AccountRole) === "student"))
      return fail("forbidden", "Student logins are managed from the student's profile.");
    const next = { ...current, ...patch };
    const problem = contactProblem(next.email, next.phone, accountId);
    if (problem) return fail("conflict", problem);
    if (accountId === actor.id && patch.role && patch.role !== current.role)
      return fail("forbidden", "You can't change your own role.");
    setState((prev) => ({ ...prev, accounts: prev.accounts.map((a) => (a._id === accountId ? next : a)) }));
    log("staff", accountId, "updated", `Updated login of ${next.name}`);
    return ok(true);
  };

  const setAccountStatus = (accountId: string, status: UserAccount["status"]): Result<true> => {
    const current = state.accounts.find((a) => a._id === accountId);
    if (!current) return fail("not_found", "Account not found.");
    if (accountId === actor.id) return fail("forbidden", "You can't switch off your own login.");
    const otherAdmins = state.accounts.filter((a) => a.role === "admin" && a.status === "active" && a._id !== accountId);
    if (status === "disabled" && current.role === "admin" && otherAdmins.length === 0)
      return fail("forbidden", "Keep at least one active admin login.");
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a._id === accountId ? { ...a, status } : a)),
    }));
    log("staff", accountId, status === "active" ? "enabled" : "disabled", `${status === "active" ? "Switched on" : "Switched off"} the login of ${current.name}`);
    return ok(true);
  };

  /** Admin sets a new password for someone (they should change it after signing in). */
  const setAccountPassword = (accountId: string, password: string): Result<true> => {
    const weak = passwordProblem(password);
    if (weak) return fail("invalid", weak, "password");
    const current = state.accounts.find((a) => a._id === accountId);
    if (!current) return fail("not_found", "Account not found.");
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a._id === accountId ? { ...a, passwordHash: demoPasswordHash(password) } : a)),
    }));
    log("staff", accountId, "password_reset", `Set a new password for ${current.name}`);
    return ok(true);
  };

  return {
    findAccount,
    requestOtp,
    checkRegistrationCode,
    requestSecondStep,
    verifySecondStep,
    verifyOtpAndSignIn,
    signInWithPassword,
    resetPasswordWithOtp,
    changePassword,
    signOut,
    signInRegisteredStudent,
    adoptServerSession,
    demoSignInAs,
    addStaffAccount,
    updateAccount,
    setAccountStatus,
    setAccountPassword,
  };
}

export type AuthActions = ReturnType<typeof createAuthActions>;
