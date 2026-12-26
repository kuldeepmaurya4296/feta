import "server-only";
import { otpCodeSchema, passwordSignInSchema } from "@/lib/schemas/auth";
import { col } from "../db/collections";
import type { UserDoc } from "../db/types";
import { hitRateLimit, peekRateLimit } from "../http/rate-limit";
import { newId } from "../ids";
import { maskEmail } from "../log";
import { recordAuthEvent, maskIdentifier } from "./events";
import { parseIdentifier, type Identifier } from "./identifiers";
import { checkCode } from "./otp";
import { hashPassword, needsRehash, verifyPassword } from "./password";
import { findUserById, findUserByIdentifier, signInBlockedReason, type SignInUser } from "./users";

/**
 * The sign-in decisions, kept apart from NextAuth so they can be tested directly (09-testing.md §5).
 * NextAuth's providers in ./auth.ts call these and turn a failure into a CredentialsSignin `code`.
 */

/** Codes that travel in the sign-in URL: deliberately vague (no hint whether the account exists). */
export type SignInFailure = "invalid_credentials" | "use_otp" | "blocked" | "rate_limited" | "code_invalid" | "code_expired";

export type SignInResult = { ok: true; user: SignInUser } | { ok: false; code: SignInFailure; message: string };

const SAME_MESSAGE = "Wrong email, phone, roll number or password.";

export const RULES = {
  passwordTries: { name: "signin-password", limit: 10, windowSec: 15 * 60 },
  passwordFailures: { name: "signin-password-failed", limit: 10, windowSec: 60 * 60 },
  otpTries: { name: "signin-otp", limit: 20, windowSec: 15 * 60 },
} as const;

/** Codes for sign-in and reset are keyed by the account, so email, phone and roll number reach the same code. */
export const accountCodeKey = (userId: string) => `user:${userId}`;

const normalised = (id: Identifier) => `${id.kind}:${id.value}`;

export async function passwordSignIn(input: unknown, ip: string): Promise<SignInResult> {
  const parsed = passwordSignInSchema.safeParse(input);
  const id = parsed.success ? parseIdentifier(parsed.data.identifier) : null;
  if (!parsed.success || !id) return { ok: false, code: "invalid_credentials", message: SAME_MESSAGE };

  const key = `${ip}:${normalised(id)}`;
  if (!(await hitRateLimit(RULES.passwordTries, key)).allowed) {
    return { ok: false, code: "rate_limited", message: "Too many tries. Please wait 15 minutes, or sign in with a one-time code." };
  }
  // After 10 failures in an hour this account signs in by code only, for the rest of the hour. No hard
  // lockout, so a stranger can't lock a student out by guessing.
  if ((await peekRateLimit(RULES.passwordFailures, normalised(id))) >= RULES.passwordFailures.limit) {
    return { ok: false, code: "use_otp", message: "Too many wrong passwords. Sign in with a one-time code for now." };
  }

  const user = await findUserByIdentifier(id);
  // verifyPassword spends the same time when there is no user or no hash, so timing doesn't tell them apart.
  const good = await verifyPassword(parsed.data.password, user?.passwordHash);
  if (!user || !good) {
    await hitRateLimit(RULES.passwordFailures, normalised(id));
    recordAuthEvent("sign_in_failed", { userId: user?._id, identifier: maskIdentifier(parsed.data.identifier), ip, code: "password" });
    return { ok: false, code: "invalid_credentials", message: SAME_MESSAGE };
  }
  const blocked = await signInBlockedReason(user);
  if (blocked) return { ok: false, code: "blocked", message: blocked };

  const set: Partial<UserDoc> = { lastSignInAt: new Date() };
  if (user.passwordHash && needsRehash(user.passwordHash)) set.passwordHash = await hashPassword(parsed.data.password);
  await col("users").updateOne({ _id: user._id }, { $set: set });
  recordAuthEvent("sign_in", { userId: user._id, ip, code: "password" });
  return { ok: true, user };
}

export async function otpSignIn(input: unknown, ip: string): Promise<SignInResult> {
  const raw = (input ?? {}) as { identifier?: unknown; code?: unknown };
  const id = typeof raw.identifier === "string" ? parseIdentifier(raw.identifier) : null;
  const code = otpCodeSchema.safeParse(raw.code);
  if (!id || !code.success) return { ok: false, code: "code_invalid", message: "Enter the 6-digit code." };
  if (!(await hitRateLimit(RULES.otpTries, `${ip}:${normalised(id)}`)).allowed) {
    return { ok: false, code: "rate_limited", message: "Too many tries. Please wait and try again." };
  }

  const user = await findUserByIdentifier(id);
  // An unknown account gets the same answer as an expired code.
  if (!user) return { ok: false, code: "code_expired", message: "This code has expired. Ask for a new one." };
  const check = await checkCode({ identifier: accountCodeKey(user._id), purpose: "login", code: code.data });
  if (!check.ok) {
    recordAuthEvent("otp_failed", { userId: user._id, identifier: maskIdentifier(String(raw.identifier)), ip });
    return { ok: false, code: check.message.includes("expired") ? "code_expired" : "code_invalid", message: check.message };
  }
  const blocked = await signInBlockedReason(user);
  if (blocked) return { ok: false, code: "blocked", message: blocked };

  // A code that reached the inbox or phone proves the address (this also allows Google linking later).
  const verified: Partial<UserDoc> = id.kind === "phone" ? { phoneVerified: true } : { emailVerified: true };
  await col("users").updateOne({ _id: user._id }, { $set: { ...verified, lastSignInAt: new Date() } });
  recordAuthEvent("sign_in", { userId: user._id, ip, code: "otp" });
  return { ok: true, user: { ...user, ...verified } };
}

/** "<userId>.<random>": made by the registration service, good once, for two minutes. */
export const POST_REGISTRATION_TTL_SECONDS = 120;
const REGISTRATION_TOKEN = /^([a-f0-9]{24})\.([A-Za-z0-9_-]{32,64})$/;

/**
 * Signs in a student who has just registered on the website (POST /registrations returns the token). The code
 * they typed already proved the email, so they don't have to ask for another one.
 */
export async function registrationSignIn(input: unknown, ip: string): Promise<SignInResult> {
  const token = (input as { token?: unknown } | null)?.token;
  const m = typeof token === "string" ? REGISTRATION_TOKEN.exec(token) : null;
  if (!m) return { ok: false, code: "code_invalid", message: "This sign-in link has expired. Sign in with a one-time code." };
  if (!(await hitRateLimit(RULES.otpTries, `${ip}:registration`)).allowed) {
    return { ok: false, code: "rate_limited", message: "Too many tries. Please wait and try again." };
  }
  const check = await checkCode({ identifier: accountCodeKey(m[1]), purpose: "post_registration", code: m[2] });
  if (!check.ok) return { ok: false, code: "code_expired", message: "This sign-in link has expired. Sign in with a one-time code." };
  const user = await findUserById(m[1]);
  if (!user) return { ok: false, code: "code_expired", message: "This sign-in link has expired. Sign in with a one-time code." };
  const blocked = await signInBlockedReason(user);
  if (blocked) return { ok: false, code: "blocked", message: blocked };
  await col("users").updateOne({ _id: user._id }, { $set: { lastSignInAt: new Date() } });
  recordAuthEvent("sign_in", { userId: user._id, ip, code: "registration" });
  return { ok: true, user };
}

export interface GoogleProfile {
  sub: string;
  email?: string | null;
  email_verified?: boolean | null;
  name?: string | null;
}

/**
 * Google for everyone (decision B). Returns the user to sign in, or an error code for the sign-in page.
 * Linking is our own rule, not `allowDangerousEmailAccountLinking`: an email we never verified (typed by front
 * desk, maybe wrongly) is linked only after the owner signs in once with a code sent to it.
 */
export async function googleSignIn(profile: GoogleProfile, ip: string): Promise<{ ok: true; user: SignInUser } | { ok: false; code: string }> {
  const email = profile.email?.trim().toLowerCase();
  if (!profile.sub || !email || profile.email_verified !== true) return { ok: false, code: "GoogleEmailNotVerified" };
  const users = col("users");

  const linked = await users.findOne({ googleSub: profile.sub });
  if (linked) {
    if (await signInBlockedReason(linked)) return { ok: false, code: "AccountBlocked" };
    await users.updateOne({ _id: linked._id }, { $set: { lastSignInAt: new Date() } });
    recordAuthEvent("sign_in", { userId: linked._id, ip, code: "google" });
    return { ok: true, user: linked };
  }

  const byEmail = await users.findOne({ email });
  if (byEmail) {
    if (await signInBlockedReason(byEmail)) return { ok: false, code: "AccountBlocked" };
    if (!byEmail.emailVerified) {
      recordAuthEvent("sign_in_failed", { userId: byEmail._id, identifier: maskEmail(email), ip, code: "google_link_needs_code" });
      return { ok: false, code: "GoogleLinkNeedsCode" };
    }
    if (byEmail.googleSub && byEmail.googleSub !== profile.sub) return { ok: false, code: "GoogleAccountMismatch" };
    await users.updateOne({ _id: byEmail._id }, { $set: { googleSub: profile.sub, lastSignInAt: new Date(), updatedAt: new Date() } });
    await col("activityLog").insertOne({
      _id: newId(),
      at: new Date(),
      actorId: byEmail._id,
      actorRole: byEmail.role,
      entity: "account",
      entityId: byEmail._id,
      action: "google_linked",
      summary: "Linked a Google account",
    });
    recordAuthEvent("google_linked", { userId: byEmail._id, ip });
    return { ok: true, user: { ...byEmail, googleSub: profile.sub } };
  }

  // A new person: a student account that becomes active after the registration profile (/register/complete).
  // Staff are never created this way.
  const now = new Date();
  const user: UserDoc = {
    _id: newId(),
    role: "student",
    status: "pending_profile",
    name: (profile.name ?? email.split("@")[0]).slice(0, 80),
    email,
    emailVerified: true,
    phoneVerified: false,
    googleSub: profile.sub,
    tokenVersion: 0,
    createdAt: now,
    updatedAt: now,
    lastSignInAt: now,
  };
  try {
    await users.insertOne(user);
  } catch {
    // Two Google callbacks raced: the other one created the user.
    const again = await users.findOne({ googleSub: profile.sub });
    if (again) return { ok: true, user: again };
    return { ok: false, code: "GoogleSignInFailed" };
  }
  recordAuthEvent("sign_in", { userId: user._id, ip, code: "google_new" });
  return { ok: true, user };
}
