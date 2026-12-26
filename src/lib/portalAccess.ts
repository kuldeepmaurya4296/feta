import type { AccountRole } from "@/data/types";
import { canOpenAdminPath } from "./permissions";

/**
 * Where a request for a portal page should go, from the session cookie alone (no database). Used by
 * src/proxy.ts with API sign-in; the app shell makes the same checks in the browser, and every API route
 * checks again on the server, so this is only the fast first gate.
 */
export interface PortalCaller {
  role: AccountRole;
  status: "active" | "disabled" | "pending_profile";
  secondStepPending?: boolean;
}

export type PortalDecision = { next: true } | { next: false; redirect: string };

const inside = (pathname: string, area: string) => pathname === area || pathname.startsWith(`${area}/`);

export function portalDecision(pathname: string, search: string, caller: PortalCaller | null): PortalDecision {
  const portal = inside(pathname, "/admin") ? "admin" : inside(pathname, "/student") ? "student" : null;
  if (!portal) return { next: true };
  const here = encodeURIComponent(`${pathname}${search}`);
  if (!caller || caller.status === "disabled") return { next: false, redirect: `/login?next=${here}` };
  // Google sign-up that hasn't finished its registration profile yet (M3 builds that page).
  if (caller.status === "pending_profile") return { next: false, redirect: "/login?error=profile_incomplete" };
  if (caller.role === "admin" && caller.secondStepPending) return { next: false, redirect: `/login/verify?next=${here}` };
  if (caller.role === "student") return portal === "student" ? { next: true } : { next: false, redirect: "/student" };
  if (portal === "student") return { next: false, redirect: "/admin" };
  return canOpenAdminPath(caller.role, pathname) ? { next: true } : { next: false, redirect: "/admin" };
}
