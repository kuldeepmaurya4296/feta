import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { col } from "../db/collections";
import type { OtpPurpose } from "../db/types";
import { env } from "../env";
import { HttpError } from "../http/errors";
import { newId, otpCode } from "../ids";

/**
 * One-time codes (06-auth-security.md §1). Only an HMAC of the code is stored, keyed with a secret derived
 * from AUTH_SECRET, and bound to the identifier and purpose: a reset code can't sign in, a code for one email
 * can't be used for another. A new code replaces the old one. Wrong tries are counted; after OTP_MAX_ATTEMPTS
 * of them the code is void; a right code is deleted in the same operation that checks it, so it works once.
 */

function key(label: string): Buffer {
  const secret = env().authSecret;
  if (!secret) throw new HttpError("unavailable", "Sign-in isn't set up yet.");
  return createHmac("sha256", secret).update(`feta-lms:${label}:v1`).digest();
}

/** Stable, non-reversible id for an email or phone, used in place of the address itself. */
export const identifierHash = (normalised: string) => createHmac("sha256", key("identifier")).update(normalised).digest("base64url");

const codeHash = (idHash: string, purpose: OtpPurpose, code: string) =>
  createHmac("sha256", key("otp")).update(`${purpose}:${idHash}:${code}`).digest("base64url");

/** `code` and `ttlSeconds` are for tokens the server makes itself (the post-registration sign-in token). */
export async function issueCode(opts: { identifier: string; purpose: OtpPurpose; userId?: string; ttlMinutes?: number; ttlSeconds?: number; code?: string }) {
  const idHash = identifierHash(opts.identifier);
  const code = opts.code ?? otpCode();
  const now = new Date();
  const otps = col("otpCodes");
  await otps.deleteMany({ identifier: idHash, purpose: opts.purpose });
  await otps.insertOne({
    _id: newId(),
    identifier: idHash,
    purpose: opts.purpose,
    codeHash: codeHash(idHash, opts.purpose, code),
    attempts: 0,
    sentAt: now,
    expiresAt: new Date(now.getTime() + (opts.ttlSeconds ?? (opts.ttlMinutes ?? env().OTP_EXPIRY_MINUTES) * 60) * 1000),
    ...(opts.userId ? { userId: opts.userId } : {}),
  });
  return code;
}

export type CodeCheck = { ok: true; userId?: string } | { ok: false; message: string; code: "invalid" | "rate_limited" };

/** Messages match the browser demo (src/context/slices/auth.ts), so pages show the same text. */
export async function checkCode(opts: { identifier: string; purpose: OtpPurpose; code: string }): Promise<CodeCheck> {
  const idHash = identifierHash(opts.identifier);
  const otps = col("otpCodes");
  const pending = await otps.findOne({ identifier: idHash, purpose: opts.purpose });
  if (!pending || pending.expiresAt.getTime() < Date.now()) {
    if (pending) await otps.deleteOne({ _id: pending._id });
    return { ok: false, code: "invalid", message: "This code has expired. Ask for a new one." };
  }
  const max = env().OTP_MAX_ATTEMPTS;
  const tooMany = async (): Promise<CodeCheck> => {
    await otps.deleteOne({ _id: pending._id });
    return { ok: false, code: "rate_limited", message: "Too many wrong codes. Ask for a new one." };
  };
  // OTP_MAX_ATTEMPTS wrong tries are allowed; the next try, even with the right code, voids it.
  if (pending.attempts >= max) return tooMany();

  const given = codeHash(idHash, opts.purpose, opts.code.trim());
  const match = given.length === pending.codeHash.length && timingSafeEqual(Buffer.from(given), Buffer.from(pending.codeHash));
  if (!match) {
    // Conditional, so parallel wrong guesses can't get more than OTP_MAX_ATTEMPTS tries between them.
    const counted = await otps.findOneAndUpdate({ _id: pending._id, attempts: { $lt: max } }, { $inc: { attempts: 1 } });
    if (!counted) return tooMany();
    return { ok: false, code: "invalid", message: "That code is not right. Check the latest message and try again." };
  }
  // Delete-if-still-valid: of two parallel uses of the same code, only one gets the document back.
  const used = await otps.findOneAndDelete({ _id: pending._id, attempts: { $lt: max } });
  if (used) return { ok: true, userId: used.userId };
  return { ok: false, code: "invalid", message: "This code has expired. Ask for a new one." };
}
