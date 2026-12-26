import { randomBytes, scryptSync } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { claimsForUser, grantSecondStep, refreshClaims, verifyClaims, RECHECK_MS } from "@/server/auth/claims";
import { checkCode, issueCode } from "@/server/auth/otp";
import { hashPassword } from "@/server/auth/password";
import type { SessionUser } from "@/server/auth/session";
import { accountCodeKey, googleSignIn, otpSignIn, passwordSignIn } from "@/server/auth/sign-in";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import type { UserDoc } from "@/server/db/types";
import { ensureIndexes } from "@/server/db/indexes";
import { resetEnvCache } from "@/server/env";
import { sendEmail, setMailSenderForTests, type Email } from "@/server/integrations/mail";
import * as auth from "@/server/services/auth";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("auth", { apiAuth: true });
const IP = "203.0.113.7";
const PASSWORD = "Mango-Tractor-42";

let outbox: Email[] = [];
beforeAll(() => setMailSenderForTests(async (mail) => void outbox.push(mail)));
afterAll(() => setMailSenderForTests(undefined));

/** The newest code mailed to this address (codes are sent after the response, so wait for it). */
async function codeSentTo(email: string) {
  let code = "";
  await vi.waitFor(() => {
    const mail = outbox.filter((m) => m.to === email).at(-1);
    code = mail?.text.match(/\b\d{6}\b/)?.[0] ?? "";
    expect(code).not.toBe("");
  });
  return code;
}

const now = new Date();
const base = { emailVerified: true, phoneVerified: false, tokenVersion: 0, createdAt: now, updatedAt: now };
let users: Record<"student" | "dropped" | "admin" | "desk" | "unverified", UserDoc>;

beforeAll(async () => {
  await ensureIndexes(testDb());
  const hash = await hashPassword(PASSWORD);
  users = {
    student: { ...base, _id: "u_stu", role: "student", status: "active", name: "Zoya", email: "zoya@example.com", phone: "9876543210", passwordHash: hash, studentId: "stu_1" },
    dropped: { ...base, _id: "u_drop", role: "student", status: "active", name: "Ravi", email: "ravi@example.com", passwordHash: hash, studentId: "stu_2" },
    admin: { ...base, _id: "u_admin", role: "admin", status: "active", name: "Admin", email: "admin@example.com", passwordHash: hash },
    desk: { ...base, _id: "u_desk", role: "front_desk", status: "active", name: "Desk", email: "desk@example.com", passwordHash: hash },
    unverified: { ...base, _id: "u_unv", role: "student", status: "active", name: "Neha", email: "neha@example.com", emailVerified: false, studentId: "stu_3" },
  };
  await col("users").insertMany(Object.values(users));
  await col("students").insertMany([
    { _id: "stu_1", rollNo: "FETA-2026-0001", phone: "9876543210", status: "active" },
    { _id: "stu_2", rollNo: "FETA-2026-0002", phone: "9876500002", status: "dropped" },
    { _id: "stu_3", rollNo: "FETA-2026-0003", phone: "9876500003", status: "active" },
  ] as never);
});

beforeEach(async () => {
  outbox = [];
  // Each test starts with fresh limits and codes.
  await col("rateLimits").deleteMany({});
  await col("otpCodes").deleteMany({});
});

describe("one-time codes", () => {
  const who = "user:test-otp";

  test("a right code works once, and only for its purpose and identifier", async () => {
    const code = await issueCode({ identifier: who, purpose: "login" });
    expect(await checkCode({ identifier: who, purpose: "reset", code })).toMatchObject({ ok: false });
    expect(await checkCode({ identifier: "user:someone-else", purpose: "login", code })).toMatchObject({ ok: false });
    expect(await checkCode({ identifier: who, purpose: "login", code })).toEqual({ ok: true });
    expect(await checkCode({ identifier: who, purpose: "login", code })).toMatchObject({ ok: false, message: expect.stringContaining("expired") });
  });

  test("only a hash is stored", async () => {
    const code = await issueCode({ identifier: who, purpose: "login" });
    const doc = await col("otpCodes").findOne({ purpose: "login" });
    expect(JSON.stringify(doc)).not.toContain(code);
    expect(JSON.stringify(doc)).not.toContain("test-otp");
  });

  test("five wrong tries are allowed; the sixth try is refused even with the right code", async () => {
    const code = await issueCode({ identifier: who, purpose: "login" });
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      expect(await checkCode({ identifier: who, purpose: "login", code: wrong })).toMatchObject({ ok: false, code: "invalid" });
    }
    expect(await checkCode({ identifier: who, purpose: "login", code })).toMatchObject({ ok: false, code: "rate_limited" });
  });

  test("parallel wrong guesses can't get more than five tries between them", async () => {
    const code = await issueCode({ identifier: who, purpose: "login" });
    const wrong = code === "000000" ? "111111" : "000000";
    await Promise.all(Array.from({ length: 20 }, () => checkCode({ identifier: who, purpose: "login", code: wrong })));
    expect(await checkCode({ identifier: who, purpose: "login", code })).toMatchObject({ ok: false });
  });

  test("two parallel uses of one code: exactly one succeeds", async () => {
    const code = await issueCode({ identifier: who, purpose: "login" });
    const results = await Promise.all(Array.from({ length: 5 }, () => checkCode({ identifier: who, purpose: "login", code })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  test("an expired code is refused", async () => {
    const code = await issueCode({ identifier: who, purpose: "login" });
    await col("otpCodes").updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await checkCode({ identifier: who, purpose: "login", code })).toMatchObject({ ok: false, message: expect.stringContaining("expired") });
  });

  test("a new code replaces the old one", async () => {
    const first = await issueCode({ identifier: who, purpose: "login" });
    const second = await issueCode({ identifier: who, purpose: "login" });
    if (first !== second) expect(await checkCode({ identifier: who, purpose: "login", code: first })).toMatchObject({ ok: false });
    expect(await checkCode({ identifier: who, purpose: "login", code: second })).toEqual({ ok: true });
  });
});

describe("password sign-in", () => {
  test("email, phone and roll number all work", async () => {
    for (const identifier of ["Zoya@Example.com", "98765 43210", "feta-2026-0001"]) {
      expect(await passwordSignIn({ identifier, password: PASSWORD }, IP), identifier).toMatchObject({ ok: true, user: { _id: "u_stu" } });
    }
  });

  test("a wrong password and an unknown account get the same answer", async () => {
    const wrong = await passwordSignIn({ identifier: "zoya@example.com", password: "Wrong-pass-1" }, IP);
    const unknown = await passwordSignIn({ identifier: "nobody@example.com", password: PASSWORD }, IP);
    expect(wrong).toEqual(unknown);
    expect(wrong).toMatchObject({ ok: false, code: "invalid_credentials" });
  });

  test("the result never carries the password hash to the session", async () => {
    const res = await passwordSignIn({ identifier: "zoya@example.com", password: PASSWORD }, IP);
    if (!res.ok) throw new Error("expected sign-in");
    const claims = claimsForUser(res.user);
    expect(JSON.stringify(claims)).not.toMatch(/scrypt|zoya|9876543210/);
  });

  test("a dropped student and a disabled account can't sign in", async () => {
    expect(await passwordSignIn({ identifier: "ravi@example.com", password: PASSWORD }, IP)).toMatchObject({ ok: false, code: "blocked" });
    await col("users").updateOne({ _id: "u_desk" }, { $set: { status: "disabled" } });
    expect(await passwordSignIn({ identifier: "desk@example.com", password: PASSWORD }, IP)).toMatchObject({ ok: false, code: "blocked" });
    await col("users").updateOne({ _id: "u_desk" }, { $set: { status: "active" } });
  });

  test("ten tries per 15 minutes from one network for one account", async () => {
    for (let i = 0; i < 10; i++) await passwordSignIn({ identifier: "desk@example.com", password: PASSWORD }, IP);
    expect(await passwordSignIn({ identifier: "desk@example.com", password: PASSWORD }, IP)).toMatchObject({ ok: false, code: "rate_limited" });
    // Another network is not blocked by the first one.
    expect(await passwordSignIn({ identifier: "desk@example.com", password: PASSWORD }, "198.51.100.9")).toMatchObject({ ok: true });
  });

  test("after ten wrong passwords in an hour the account signs in by code only (no hard lockout)", async () => {
    for (let i = 0; i < 10; i++) {
      await passwordSignIn({ identifier: "admin@example.com", password: "Wrong-pass-1" }, `198.51.100.${i + 20}`);
    }
    expect(await passwordSignIn({ identifier: "admin@example.com", password: PASSWORD }, "192.0.2.1")).toMatchObject({ ok: false, code: "use_otp" });
    // A code still works.
    const code = await issueCode({ identifier: accountCodeKey("u_admin"), purpose: "login", userId: "u_admin" });
    expect(await otpSignIn({ identifier: "admin@example.com", code }, "192.0.2.1")).toMatchObject({ ok: true });
  });

  test("an old, cheaper hash is upgraded on a right sign-in", async () => {
    const salt = randomBytes(16);
    const key = scryptSync(PASSWORD, salt, 32, { N: 2 ** 14, r: 8, p: 1 });
    const old = `scrypt$1$16384$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
    await col("users").updateOne({ _id: "u_stu" }, { $set: { passwordHash: old } });
    expect(await passwordSignIn({ identifier: "zoya@example.com", password: PASSWORD }, IP)).toMatchObject({ ok: true });
    const after = await col("users").findOne({ _id: "u_stu" });
    expect(after?.passwordHash).toMatch(/^scrypt\$1\$32768\$8\$3\$/);
  });
});

describe("code sign-in", () => {
  test("request → code by email → sign in; the same answer for unknown accounts", async () => {
    const known = await auth.requestOtp({ identifier: "zoya@example.com", channel: "email", purpose: "login" }, IP);
    const unknown = await auth.requestOtp({ identifier: "nobody@example.com", channel: "email", purpose: "login" }, IP);
    expect(known).toMatchObject({ ok: true, data: { sentTo: "z•••@example.com" } });
    expect(unknown).toMatchObject({ ok: true, data: { sentTo: "n•••@example.com" } });
    // Tests run with NODE_ENV=test, where codes never come back in the answer.
    expect(JSON.stringify(known)).not.toMatch(/demoCode/);

    const code = await codeSentTo("zoya@example.com");
    expect(outbox.some((m) => m.to === "nobody@example.com")).toBe(false);
    expect(await otpSignIn({ identifier: "feta-2026-0001", code }, IP)).toMatchObject({ ok: true, user: { _id: "u_stu" } });
  });

  test("a code proves the email, which then allows Google linking", async () => {
    await auth.requestOtp({ identifier: "neha@example.com", channel: "email", purpose: "login" }, IP);
    expect(await googleSignIn({ sub: "g-neha", email: "neha@example.com", email_verified: true }, IP)).toEqual({ ok: false, code: "GoogleLinkNeedsCode" });
    const code = await codeSentTo("neha@example.com");
    expect(await otpSignIn({ identifier: "neha@example.com", code }, IP)).toMatchObject({ ok: true });
    expect(await googleSignIn({ sub: "g-neha", email: "neha@example.com", email_verified: true }, IP)).toMatchObject({ ok: true, user: { _id: "u_unv" } });
  });

  test("one code per minute per identifier", async () => {
    expect(await auth.requestOtp({ identifier: "zoya@example.com", channel: "email", purpose: "login" }, IP)).toMatchObject({ ok: true });
    expect(await auth.requestOtp({ identifier: "zoya@example.com", channel: "email", purpose: "login" }, IP)).toMatchObject({ ok: false, error: { code: "rate_limited" } });
  });

  test("a reset code can't sign in", async () => {
    await auth.requestOtp({ identifier: "zoya@example.com", channel: "email", purpose: "reset" }, IP);
    const code = await codeSentTo("zoya@example.com");
    expect(await otpSignIn({ identifier: "zoya@example.com", code }, IP)).toMatchObject({ ok: false });
  });

  test("channels that can't send are refused", async () => {
    expect(await auth.requestOtp({ identifier: "zoya@example.com", channel: "sms", purpose: "login" }, IP)).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});

describe("password reset and change", () => {
  test("reset needs the emailed code, refuses common passwords, and ends other sessions", async () => {
    const before = (await findUserById("u_desk"))!.tokenVersion;
    await auth.requestOtp({ identifier: "desk@example.com", channel: "email", purpose: "reset" }, IP);
    const code = await codeSentTo("desk@example.com");
    expect(await auth.resetPassword({ identifier: "desk@example.com", code, password: "password123" }, IP)).toMatchObject({ ok: false, error: { field: "password" } });
    expect(await auth.resetPassword({ identifier: "desk@example.com", code: "000000", password: "New-Desk-Pass-9" }, IP)).toMatchObject({ ok: false });
    // The wrong code above counted as a try but did not use the code up.
    expect(await auth.resetPassword({ identifier: "desk@example.com", code, password: "New-Desk-Pass-9" }, IP)).toEqual({ ok: true, data: true });
    expect((await findUserById("u_desk"))!.tokenVersion).toBe(before + 1);
    expect(await passwordSignIn({ identifier: "desk@example.com", password: "New-Desk-Pass-9" }, IP)).toMatchObject({ ok: true });
  });

  test("change needs the current password; this session keeps working, others end", async () => {
    const claims = claimsForUser((await findUserById("u_stu"))!);
    const user: SessionUser = { userId: "u_stu", role: "student", status: "active", studentId: "stu_1", sessionId: claims.sessionId, claims };
    const other = claimsForUser((await findUserById("u_stu"))!);
    expect(await auth.changePassword(user, { current: "Wrong-pass-1", password: "Another-Pass-77" }, IP)).toMatchObject({ ok: false, error: { field: "current" } });
    expect(await auth.changePassword(user, { current: PASSWORD, password: "Another-Pass-77" }, IP)).toEqual({ ok: true, data: true });

    expect(await refreshClaims(claims, { trigger: "update" })).toMatchObject({ userId: "u_stu" });
    expect(await refreshClaims(other, { trigger: "update" })).toBeNull();
    expect(await verifyClaims(other, { fresh: true })).toBeNull();
    // Put it back for the other tests.
    await col("users").updateOne({ _id: "u_stu" }, { $set: { passwordHash: await hashPassword(PASSWORD) } });
  });
});

describe("Google sign-in (decision B)", () => {
  test("an unverified Google email is refused", async () => {
    expect(await googleSignIn({ sub: "g1", email: "zoya@example.com", email_verified: false }, IP)).toEqual({ ok: false, code: "GoogleEmailNotVerified" });
  });

  test("a verified email links once; afterwards the Google id is enough", async () => {
    expect(await googleSignIn({ sub: "g-zoya", email: "ZOYA@example.com", email_verified: true }, IP)).toMatchObject({ ok: true, user: { _id: "u_stu" } });
    expect(await googleSignIn({ sub: "g-zoya", email: "changed@example.com", email_verified: true }, IP)).toMatchObject({ ok: true, user: { _id: "u_stu" } });
    // A second Google account can't take over a linked email.
    expect(await googleSignIn({ sub: "g-other", email: "zoya@example.com", email_verified: true }, IP)).toEqual({ ok: false, code: "GoogleAccountMismatch" });
  });

  test("a blocked account can't sign in with Google", async () => {
    expect(await googleSignIn({ sub: "g-ravi", email: "ravi@example.com", email_verified: true }, IP)).toEqual({ ok: false, code: "AccountBlocked" });
  });

  test("a new person becomes a student waiting for the profile, never staff", async () => {
    const res = await googleSignIn({ sub: "g-new", email: "new.person@example.com", email_verified: true, name: "New Person" }, IP);
    expect(res).toMatchObject({ ok: true, user: { role: "student", status: "pending_profile", emailVerified: true } });
    // Two callbacks at once don't make two accounts.
    await Promise.all([1, 2, 3].map(() => googleSignIn({ sub: "g-race", email: "race@example.com", email_verified: true }, IP)));
    expect(await col("users").countDocuments({ googleSub: "g-race" })).toBe(1);
  });
});

describe("session claims", () => {
  test("the cookie carries ids, role and status only", async () => {
    const claims = claimsForUser((await findUserById("u_stu"))!);
    expect(Object.keys(claims).sort()).toEqual(["checkedAt", "role", "sessionId", "status", "studentId", "tokenVersion", "userId"]);
  });

  test("staff sessions end after a day; admins start with the second step pending", async () => {
    const t = Date.now();
    const admin = claimsForUser((await findUserById("u_admin"))!, t);
    expect(admin.secondStepPending).toBe(true);
    expect(await refreshClaims(admin, { now: t + 25 * 60 * 60_000 })).toBeNull();
    expect(await verifyClaims(admin, { now: t + 25 * 60 * 60_000 })).toBeNull();
    expect(claimsForUser((await findUserById("u_stu"))!).staffExpiresAt).toBeUndefined();
  });

  test("a fresh token costs no database read; a stale one is re-checked", async () => {
    const claims = claimsForUser((await findUserById("u_desk"))!);
    await col("users").updateOne({ _id: "u_desk" }, { $set: { status: "disabled" } });
    expect(await refreshClaims(claims)).toEqual(claims);
    expect(await refreshClaims(claims, { now: claims.checkedAt + RECHECK_MS + 1 })).toBeNull();
    expect(await verifyClaims(claims, { fresh: true })).toBeNull();
    await col("users").updateOne({ _id: "u_desk" }, { $set: { status: "active" } });
  });

  test("a role change on the server reaches the session at the next check", async () => {
    const claims = claimsForUser((await findUserById("u_desk"))!);
    await col("users").updateOne({ _id: "u_desk" }, { $set: { role: "trainer" } });
    expect(await verifyClaims(claims, { fresh: true })).toMatchObject({ role: "trainer" });
    await col("users").updateOne({ _id: "u_desk" }, { $set: { role: "front_desk" } });
  });

  test("sign out everywhere ends every session", async () => {
    const claims = claimsForUser((await findUserById("u_desk"))!);
    await auth.signOutEverywhere({ userId: "u_desk", role: "front_desk", status: "active" }, IP);
    expect(await verifyClaims(claims, { fresh: true })).toBeNull();
  });
});

describe("admin second step (decision H)", () => {
  test("only a pending admin can ask; the code clears the step for this session only", async () => {
    const claims = claimsForUser((await findUserById("u_admin"))!);
    const other = claimsForUser((await findUserById("u_admin"))!);
    const user: SessionUser = { userId: "u_admin", role: "admin", status: "active", secondStepPending: true, sessionId: claims.sessionId, claims };

    expect(await auth.requestSecondStep({ userId: "u_stu", role: "student", status: "active" }, IP)).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await auth.requestSecondStep(user, IP)).toMatchObject({ ok: true, data: { sentTo: "a•••@example.com" } });
    const code = await codeSentTo("admin@example.com");

    expect(await auth.verifySecondStep(user, { code: code === "000000" ? "111111" : "000000" }, IP)).toMatchObject({ ok: false, error: { field: "code" } });
    expect(await auth.verifySecondStep(user, { code }, IP)).toEqual({ ok: true, data: true });

    expect(await verifyClaims(claims)).toMatchObject({ secondStepPending: false });
    expect((await refreshClaims(claims, { trigger: "update" }))?.secondStepPending).toBe(false);
    // The other browser session still has to enter its own code.
    expect((await verifyClaims(other))?.secondStepPending).toBe(true);
  });

  test("a browser `update()` can't clear the step without the server's grant", async () => {
    const claims = claimsForUser((await findUserById("u_admin"))!);
    expect((await refreshClaims(claims, { trigger: "update" }))?.secondStepPending).toBe(true);
    await grantSecondStep({ ...claims, userId: "u_stu" });
    expect((await refreshClaims(claims, { trigger: "update" }))?.secondStepPending).toBe(true);
  });
});

describe("sign-in switched off (Production until M10)", () => {
  test("no channels, no codes, no reset", async () => {
    delete process.env.NEXT_PUBLIC_API_AUTH;
    resetEnvCache();
    try {
      expect(auth.channels()).toEqual({ otp: [], google: false });
      expect(await auth.requestOtp({ identifier: "zoya@example.com", channel: "email", purpose: "login" }, IP)).toMatchObject({ ok: false, error: { code: "unavailable" } });
      expect(await auth.resetPassword({ identifier: "zoya@example.com", code: "123456", password: "New-Pass-123" }, IP)).toMatchObject({ ok: false, error: { code: "unavailable" } });
    } finally {
      process.env.NEXT_PUBLIC_API_AUTH = "true";
      resetEnvCache();
    }
    expect(auth.channels().otp).toEqual(["email"]);
  });
});

describe("email", () => {
  test("above the daily limit only priority mail (codes, receipts) goes out", async () => {
    process.env.EMAIL_DAILY_LIMIT = "1";
    resetEnvCache();
    try {
      await col("counters").deleteMany({ _id: /^email:/ });
      expect(await sendEmail({ to: "a@example.com", subject: "s", text: "t", priority: 2 })).toEqual({ sent: true });
      expect(await sendEmail({ to: "a@example.com", subject: "s", text: "t", priority: 2 })).toEqual({ sent: false, reason: "daily_limit" });
      expect(await sendEmail({ to: "a@example.com", subject: "s", text: "t", priority: 1 })).toEqual({ sent: true });
    } finally {
      delete process.env.EMAIL_DAILY_LIMIT;
      resetEnvCache();
    }
  });

  test("a failing mail server is reported, not thrown", async () => {
    setMailSenderForTests(async () => {
      throw new Error("smtp down");
    });
    expect(await sendEmail({ to: "a@example.com", subject: "s", text: "t", priority: 2 })).toEqual({ sent: false, reason: "failed" });
    setMailSenderForTests(async (mail) => void outbox.push(mail));
  });
});
