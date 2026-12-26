import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { portalDecision, type PortalCaller } from "@/lib/portalAccess";

/**
 * First gate for portal pages with API sign-in (NEXT_PUBLIC_API_AUTH=true): reads the session cookie, never the
 * database, and sends people to sign in, to the admin code page, or to their own portal. It is not the
 * security boundary: every API route checks the session and permission again (02-architecture.md §4).
 * With API sign-in off it does nothing, and the browser demo guards pages as before.
 */
const ROLES = new Set(["admin", "front_desk", "trainer", "student"]);
const STATUSES = new Set(["active", "disabled", "pending_profile"]);

function callerFrom(token: Record<string, unknown> | null): PortalCaller | null {
  if (!token || !ROLES.has(String(token.role)) || !STATUSES.has(String(token.status))) return null;
  // Staff sessions last a day (src/server/auth/claims.ts).
  if (typeof token.staffExpiresAt === "number" && token.staffExpiresAt < Date.now()) return null;
  return {
    role: token.role as PortalCaller["role"],
    status: token.status as PortalCaller["status"],
    secondStepPending: token.secondStepPending === true,
  };
}

export async function proxy(request: NextRequest) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (process.env.NEXT_PUBLIC_API_AUTH !== "true" || !secret) return NextResponse.next();

  const secureCookie = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const token = await getToken({ req: request, secret, secureCookie }).catch(() => null);
  const decision = portalDecision(request.nextUrl.pathname, request.nextUrl.search, callerFrom(token));
  return decision.next ? NextResponse.next() : NextResponse.redirect(new URL(decision.redirect, request.url));
}

export const config = {
  // Portal pages only. Prefetches are skipped; the real navigation is checked.
  matcher: [
    {
      source: "/(admin|student)/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
