import "server-only";
import { z } from "zod";
import { col } from "../db/collections";
import { randomToken } from "../ids";
import { findUserById, type SignInUser } from "./users";

/**
 * What the session cookie (an encrypted JWT) carries: ids, role and status only, no personal data
 * (06-auth-security.md §1). Times are epoch milliseconds.
 */
export const claimsSchema = z.object({
  userId: z.string(),
  role: z.enum(["admin", "front_desk", "trainer", "student"]),
  status: z.enum(["active", "disabled", "pending_profile"]),
  studentId: z.string().optional(),
  facultyId: z.string().optional(),
  tokenVersion: z.number().int(),
  sessionId: z.string(),
  checkedAt: z.number(),
  /** Staff sessions end after a day, even though Auth.js has one global maxAge. */
  staffExpiresAt: z.number().optional(),
  /** Admin hasn't entered the emailed code yet (decision H). */
  secondStepPending: z.boolean().optional(),
});

export type Claims = z.infer<typeof claimsSchema>;

/** Re-read the user from the database when the token is older than this. */
export const RECHECK_MS = 5 * 60_000;
const STAFF_SESSION_MS = 24 * 60 * 60_000;

export function claimsForUser(user: SignInUser, now = Date.now()): Claims {
  return {
    userId: user._id,
    role: user.role,
    status: user.status,
    ...(user.studentId ? { studentId: user.studentId } : {}),
    ...(user.facultyId ? { facultyId: user.facultyId } : {}),
    tokenVersion: user.tokenVersion,
    sessionId: randomToken(18),
    checkedAt: now,
    ...(user.role !== "student" ? { staffExpiresAt: now + STAFF_SESSION_MS } : {}),
    // Admins must also enter an emailed code, whichever way they signed in (decision H).
    ...(user.role === "admin" ? { secondStepPending: true } : {}),
  };
}

/** Grants a session can pick up on its next refresh. They expire on their own (TTL index). */
export async function grantSecondStep(claims: Claims) {
  await col("sessionGrants").updateOne(
    { _id: `second_step:${claims.sessionId}` },
    {
      $set: { kind: "second_step", userId: claims.userId, createdAt: new Date(), expiresAt: new Date(Date.now() + STAFF_SESSION_MS) },
    },
    { upsert: true }
  );
}

export async function grantTokenVersion(claims: Claims, tokenVersion: number) {
  await col("sessionGrants").updateOne(
    { _id: `token_version:${claims.sessionId}` },
    {
      $set: { kind: "token_version", userId: claims.userId, tokenVersion, createdAt: new Date(), expiresAt: new Date(Date.now() + 10 * 60_000) },
    },
    { upsert: true }
  );
}

export const hasSecondStepGrant = async (claims: Claims) =>
  Boolean(await col("sessionGrants").findOne({ _id: `second_step:${claims.sessionId}`, userId: claims.userId }, { projection: { _id: 1 } }));

/**
 * Sign-out ends the session on the server too (ASVS 5.0 V7.4): a copied cookie is refused at its next
 * check, which is every write and at most 5 minutes for reads. The record lasts as long as the cookie could.
 */
export async function revokeSession(claims: Pick<Claims, "sessionId" | "userId">, maxAgeSeconds: number) {
  const now = new Date();
  await col("sessionGrants").updateOne(
    { _id: `revoked:${claims.sessionId}` },
    { $set: { kind: "revoked", userId: claims.userId, createdAt: now, expiresAt: new Date(now.getTime() + maxAgeSeconds * 1000) } },
    { upsert: true }
  );
}

async function checkUser(claims: Claims, now: number): Promise<Claims | null> {
  const [user, revoked] = await Promise.all([
    findUserById(claims.userId),
    col("sessionGrants").findOne({ _id: `revoked:${claims.sessionId}` }, { projection: { _id: 1 } }),
  ]);
  if (!user || revoked || user.status === "disabled" || user.tokenVersion !== claims.tokenVersion) return null;
  return {
    ...claims,
    role: user.role,
    status: user.status,
    ...(user.studentId ? { studentId: user.studentId } : {}),
    ...(user.facultyId ? { facultyId: user.facultyId } : {}),
    checkedAt: now,
  };
}

/**
 * For the NextAuth jwt callback: brings the cookie up to date, or returns null to end the session (staff
 * day over, user disabled or deleted, `tokenVersion` changed). Grants are read only on `update()`, and only
 * the server writes them, so a forged `update()` from the browser can't clear the admin step or adopt a new
 * token version. Costs no database read unless the token is stale or an update was asked for.
 */
export async function refreshClaims(claims: Claims, opts: { trigger?: string; now?: number } = {}): Promise<Claims | null> {
  const now = opts.now ?? Date.now();
  if (claims.staffExpiresAt && claims.staffExpiresAt < now) return null;
  let next = claims;
  if (opts.trigger === "update") {
    const tvGrant = await col("sessionGrants").findOneAndDelete({ _id: `token_version:${claims.sessionId}`, userId: claims.userId });
    if (tvGrant?.tokenVersion !== undefined) next = { ...next, tokenVersion: tvGrant.tokenVersion };
    if (next.secondStepPending && (await hasSecondStepGrant(next))) next = { ...next, secondStepPending: false };
    return checkUser(next, now);
  }
  return now - next.checkedAt < RECHECK_MS ? next : checkUser(next, now);
}

/**
 * For API requests, which can't rewrite the cookie: the same checks without changing anything. `fresh`
 * (every write) always re-reads the user; reads trust a token checked in the last 5 minutes.
 */
export async function verifyClaims(claims: Claims, opts: { fresh?: boolean; now?: number } = {}): Promise<Claims | null> {
  const now = opts.now ?? Date.now();
  if (claims.staffExpiresAt && claims.staffExpiresAt < now) return null;
  let next = claims;
  // The code was accepted on the server but this cookie hasn't refreshed yet: honour the grant.
  if (next.secondStepPending && (await hasSecondStepGrant(next))) next = { ...next, secondStepPending: false };
  return opts.fresh || now - next.checkedAt >= RECHECK_MS ? checkUser(next, now) : next;
}
