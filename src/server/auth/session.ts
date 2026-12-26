import "server-only";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import type { AccountRole } from "@/data/types";
import type { UserStatus } from "../db/types";
import { env } from "../env";
import { claimsSchema, verifyClaims, type Claims } from "./claims";

/** What every request knows about the caller, read from the session cookie. */
export interface SessionUser {
  userId: string;
  role: AccountRole;
  status: UserStatus;
  studentId?: string;
  facultyId?: string;
  /** Admin signed in but hasn't entered the emailed code yet (decision H). */
  secondStepPending?: boolean;
  /** This browser session (from the cookie); grants are tied to it. */
  sessionId?: string;
  /** The verified claims, for routes that change the session (password change, second step). */
  claims?: Claims;
}

/** Auth.js uses the `__Secure-` cookie on HTTPS. Vercel requests arrive as https URLs. */
const isHttps = (req: NextRequest) =>
  new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";

/** Decodes the session cookie without a database call. A bad, expired or tampered cookie is just "signed out". */
export async function readClaims(req: NextRequest): Promise<Claims | null> {
  const secret = env().authSecret;
  if (!secret || !env().NEXT_PUBLIC_API_AUTH) return null;
  try {
    const token = await getToken({ req, secret, secureCookie: isHttps(req) });
    const parsed = claimsSchema.safeParse(token);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The caller of this request, or null. `fresh` (every write, and admin or money routes) re-reads the user,
 * so a disabled account or a changed password stops working at once; reads trust a token checked in the last
 * 5 minutes (06-auth-security.md §1). Until API sign-in is switched on (NEXT_PUBLIC_API_AUTH), everyone is
 * signed out and only public routes answer.
 */
export async function getSessionUser(req: NextRequest, opts: { fresh?: boolean } = {}): Promise<SessionUser | null> {
  const claims = await readClaims(req);
  if (!claims) return null;
  const checked = await verifyClaims(claims, { fresh: opts.fresh });
  if (!checked) return null;
  return {
    userId: checked.userId,
    role: checked.role,
    status: checked.status,
    ...(checked.studentId ? { studentId: checked.studentId } : {}),
    ...(checked.facultyId ? { facultyId: checked.facultyId } : {}),
    ...(checked.secondStepPending ? { secondStepPending: true } : {}),
    sessionId: checked.sessionId,
    claims: checked,
  };
}
