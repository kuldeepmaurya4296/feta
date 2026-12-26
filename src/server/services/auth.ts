import "server-only";
import { z } from "zod";
import type { OtpChannel } from "@/data/types";
import { changePasswordSchema, otpChannelSchema, otpCodeSchema, passwordSchema, identifierSchema } from "@/lib/schemas/auth";
import { fail, ok, type Result } from "@/lib/result";
import { apiAuthOn, demoCodesAllowed, env, googleConfigured } from "../env";
import { runAfter } from "../http/after";
import { col } from "../db/collections";
import { grantSecondStep, grantTokenVersion } from "../auth/claims";
import { isCommonPassword } from "../auth/common-passwords";
import { codeChannels, deliverCode } from "../auth/deliver";
import { recordAuthEvent, maskIdentifier } from "../auth/events";
import { parseIdentifier } from "../auth/identifiers";
import { checkCode, issueCode } from "../auth/otp";
import { hashPassword, isBreachedPassword, verifyPassword } from "../auth/password";
import type { SessionUser } from "../auth/session";
import { accountCodeKey } from "../auth/sign-in";
import { bumpTokenVersion, findUserById, findUserByIdentifier, signInBlockedReason } from "../auth/users";
import { hitRateLimit } from "../http/rate-limit";
import { maskEmail, maskPhone } from "../log";

/**
 * Sign-in support used by the /api/v1/auth routes (04-rest-api.md "Auth"). Rules follow the browser demo
 * (src/context/slices/auth.ts) except where the server must be stricter: no account enumeration, codes
 * keyed by HMAC, sessions ended by `tokenVersion`.
 */

/** From .env (OTP_RESEND_SECONDS, OTP_DAILY_LIMIT), so they can be tuned without a release. */
export const otpRules = () => ({
  resend: { name: "otp-resend", limit: 1, windowSec: env().OTP_RESEND_SECONDS },
  daily: { name: "otp-daily", limit: env().OTP_DAILY_LIMIT, windowSec: 24 * 60 * 60 },
  perIp: { name: "otp-ip", limit: 30, windowSec: 60 * 60 },
});

export const otpRequestInput = z.object({
  identifier: identifierSchema,
  channel: otpChannelSchema,
  purpose: z.enum(["login", "reset", "registration"]).default("login"),
});

export const resetPasswordInput = z.object({ identifier: identifierSchema, code: otpCodeSchema, password: passwordSchema });
export const secondStepVerifyInput = z.object({ code: otpCodeSchema });
export { changePasswordSchema as changePasswordInput };

const masked = (channel: OtpChannel, address: string) => (channel === "email" ? maskEmail(address) : maskPhone(address));

export function channels(): { otp: OtpChannel[]; google: boolean } {
  if (!apiAuthOn()) return { otp: [], google: false };
  return { otp: codeChannels(), google: googleConfigured() };
}

const signInClosed = () => fail("unavailable", "Sign-in isn't open on this site yet.");

/** Limits keyed by what was typed, so unknown and known accounts are limited (and answered) the same way. */
async function codeLimits(key: string, ip: string): Promise<Result<true>> {
  const rules = otpRules();
  const resend = await hitRateLimit(rules.resend, key);
  if (!resend.allowed) return fail("rate_limited", `Please wait ${resend.retryAfter} seconds before asking for a new code.`);
  if (!(await hitRateLimit(rules.daily, key)).allowed) return fail("rate_limited", "Too many codes today. Try again tomorrow.");
  if (!(await hitRateLimit(rules.perIp, ip)).allowed) return fail("rate_limited", "Too many codes from this network. Try again later.");
  return ok(true);
}

/**
 * Sends a sign-in or reset code. The answer is the same whether or not the account exists: "a code was
 * sent to <what you typed, masked>". In the demo (never on Production) the code comes back too, but only for
 * real accounts, as the browser demo does.
 */
export async function requestOtp(input: z.infer<typeof otpRequestInput>, ip: string): Promise<Result<{ sentTo: string; demoCode?: string }>> {
  if (!apiAuthOn()) return signInClosed();
  if (input.purpose === "registration") return requestRegistrationCode(input, ip);
  const id = parseIdentifier(input.identifier);
  if (!id) return fail("invalid", "Enter your email, 10-digit mobile number or roll number.", "identifier");
  if (!codeChannels().includes(input.channel)) return fail("unavailable", "Codes can't be sent that way right now. Choose another option.", "channel");

  const limited = await codeLimits(`${id.kind}:${id.value}`, ip);
  if (!limited.ok) return limited;

  const sentTo = id.kind === "roll" ? `the ${input.channel === "email" ? "email" : "phone"} on your account` : masked(input.channel, id.value);
  const user = await findUserByIdentifier(id);
  const address = user ? (input.channel === "email" ? user.email : user.phone) : undefined;
  recordAuthEvent("otp_requested", { userId: user?._id, identifier: maskIdentifier(input.identifier), ip, code: input.purpose });
  if (!user || !address || (await signInBlockedReason(user))) return ok({ sentTo });

  const code = await issueCode({ identifier: accountCodeKey(user._id), purpose: input.purpose, userId: user._id });
  // Sent after the response, so a real account doesn't answer slower than an unknown one (no timing hint).
  runAfter(() => deliverCode({ channel: input.channel, to: address, code, purpose: input.purpose }));
  return ok({ sentTo, ...(demoCodesAllowed() ? { demoCode: code } : {}) });
}

/** Registration codes belong to the contact typed on the form, not to an account (there is none yet). */
export const registrationCodeKey = (kind: "email" | "phone", value: string) => `contact:${kind}:${value}`;

/**
 * Decision G: a website registration first proves the email (the phone once SMS or WhatsApp is built). The code
 * goes to the address typed, so it can't reach anyone else, and the answer doesn't say whether it is
 * registered already (the registration itself says so, after the code is checked).
 */
async function requestRegistrationCode(input: z.infer<typeof otpRequestInput>, ip: string): Promise<Result<{ sentTo: string; demoCode?: string }>> {
  const id = parseIdentifier(input.identifier);
  if (!id || id.kind === "roll") return fail("invalid", "Enter your email address.", "identifier");
  if ((id.kind === "email") !== (input.channel === "email")) return fail("invalid", "Enter the address this code should go to.", "identifier");
  if (!codeChannels().includes(input.channel)) return fail("unavailable", "Codes can't be sent that way right now. Choose another option.", "channel");
  const limited = await codeLimits(`registration:${id.kind}:${id.value}`, ip);
  if (!limited.ok) return limited;
  const code = await issueCode({ identifier: registrationCodeKey(id.kind, id.value), purpose: "registration" });
  recordAuthEvent("otp_requested", { identifier: maskIdentifier(input.identifier), ip, code: "registration" });
  const sent = await deliverCode({ channel: input.channel, to: id.value, code, purpose: "registration" });
  return ok({ sentTo: masked(input.channel, id.value), ...(sent.demoCode ? { demoCode: sent.demoCode } : {}) });
}

const commonPassword = () => fail("invalid", "This password is too common. Choose one that is harder to guess.", "password");

/** Forgot password: the code from requestOtp(purpose "reset"), then a new password. Ends every other session. */
export async function resetPassword(input: z.infer<typeof resetPasswordInput>, ip: string): Promise<Result<true>> {
  if (!apiAuthOn()) return signInClosed();
  if (isCommonPassword(input.password) || (await isBreachedPassword(input.password))) return commonPassword();
  const id = parseIdentifier(input.identifier);
  const user = id ? await findUserByIdentifier(id) : null;
  if (!user) return fail("invalid", "This code has expired. Ask for a new one.", "code");
  const check = await checkCode({ identifier: accountCodeKey(user._id), purpose: "reset", code: input.code });
  if (!check.ok) return fail(check.code, check.message, "code");
  const blocked = await signInBlockedReason(user);
  if (blocked) return fail("forbidden", blocked);
  await bumpTokenVersion(user._id, { passwordHash: await hashPassword(input.password), ...(id?.kind === "phone" ? { phoneVerified: true } : { emailVerified: true }) });
  recordAuthEvent("password_changed", { userId: user._id, ip, code: "reset" });
  return ok(true);
}

/**
 * A signed-in user changes (or first sets) their password. Other devices are signed out; this session is
 * granted the new token version, which it picks up on its next refresh (`update()`).
 */
export async function changePassword(user: SessionUser, input: z.infer<typeof changePasswordSchema>, ip: string): Promise<Result<true>> {
  const account = await findUserById(user.userId);
  if (!account) return fail("unauthenticated", "Please sign in again.");
  if (account.passwordHash && !(await verifyPassword(input.current, account.passwordHash))) {
    return fail("invalid", "Your current password is not right.", "current");
  }
  if (isCommonPassword(input.password) || (await isBreachedPassword(input.password))) return commonPassword();
  const version = await bumpTokenVersion(account._id, { passwordHash: await hashPassword(input.password) });
  if (version !== null && user.claims) await grantTokenVersion(user.claims, version);
  recordAuthEvent("password_changed", { userId: account._id, ip, code: "change" });
  return ok(true);
}

/** Ends every session of this user, this one included (a JWT can't be cancelled; its version can). */
export async function signOutEverywhere(user: SessionUser, ip: string): Promise<Result<true>> {
  await bumpTokenVersion(user.userId);
  recordAuthEvent("sessions_revoked", { userId: user.userId, ip });
  return ok(true);
}

export const SECOND_STEP_RULES = {
  resend: { name: "second-step-resend", limit: 1, windowSec: 60 },
  daily: { name: "second-step-daily", limit: 10, windowSec: 24 * 60 * 60 },
} as const;

/** Decision H: emails the admin a code for this session. */
export async function requestSecondStep(user: SessionUser, ip: string): Promise<Result<{ sentTo: string; demoCode?: string }>> {
  if (user.role !== "admin" || !user.secondStepPending) return fail("conflict", "This account doesn't need a sign-in code.");
  const account = await findUserById(user.userId);
  if (!account?.email) return fail("unavailable", "No email is saved for this account. Ask another admin to add one.");
  const resend = await hitRateLimit(SECOND_STEP_RULES.resend, user.userId);
  if (!resend.allowed) return fail("rate_limited", `Please wait ${resend.retryAfter} seconds before asking for a new code.`);
  if (!(await hitRateLimit(SECOND_STEP_RULES.daily, user.userId)).allowed) return fail("rate_limited", "Too many codes today. Try again tomorrow.");
  const code = await issueCode({ identifier: accountCodeKey(user.userId), purpose: "second_step", userId: user.userId });
  const sent = await deliverCode({ channel: "email", to: account.email, code, purpose: "second_step" });
  recordAuthEvent("otp_requested", { userId: user.userId, ip, code: "second_step" });
  return ok({ sentTo: maskEmail(account.email), ...(sent.demoCode ? { demoCode: sent.demoCode } : {}) });
}

export async function verifySecondStep(user: SessionUser, input: z.infer<typeof secondStepVerifyInput>, ip: string): Promise<Result<true>> {
  if (user.role !== "admin" || !user.claims) return fail("conflict", "This account doesn't need a sign-in code.");
  if (!user.secondStepPending) return ok(true);
  const check = await checkCode({ identifier: accountCodeKey(user.userId), purpose: "second_step", code: input.code });
  if (!check.ok) {
    recordAuthEvent("otp_failed", { userId: user.userId, ip, code: "second_step" });
    return fail(check.code, check.message, "code");
  }
  await grantSecondStep(user.claims);
  await col("users").updateOne({ _id: user.userId }, { $set: { emailVerified: true } });
  recordAuthEvent("sign_in", { userId: user.userId, ip, code: "second_step" });
  return ok(true);
}

export async function me(user: SessionUser) {
  const account = await findUserById(user.userId);
  return ok({
    userId: user.userId,
    role: user.role,
    status: user.status,
    name: account?.name ?? "",
    hasPassword: Boolean(account?.passwordHash),
    ...(user.studentId ? { studentId: user.studentId } : {}),
    ...(user.facultyId ? { facultyId: user.facultyId } : {}),
    secondStepPending: user.secondStepPending === true,
  });
}
