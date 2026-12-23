import type { AccountRole } from "@/data/types";

/**
 * What each role may do. The UI hides what a role can't use, and the service layer refuses it.
 * The server will run the same checks on every request (see plan.md section 6).
 */
export type Permission =
  | "courses.manage"
  | "website.manage"
  | "settings.manage"
  | "staff.manage"
  | "coupons.manage"
  | "students.view"
  | "students.edit"
  | "students.delete"
  | "students.register"
  | "batches.view"
  | "batches.manage"
  | "attendance.mark"
  | "fees.view"
  | "fees.collect"
  | "fees.edit"
  | "fees.refund"
  | "enquiries.manage"
  | "practicals.review"
  | "assessments.manage"
  | "certificates.manage"
  | "support.manage"
  | "faculty.view"
  | "faculty.manage"
  | "reports.view"
  | "reports.finance"
  | "activity.view"
  | "privacy.manage";

const ALL: Permission[] = [
  "courses.manage",
  "website.manage",
  "settings.manage",
  "staff.manage",
  "coupons.manage",
  "students.view",
  "students.edit",
  "students.delete",
  "students.register",
  "batches.view",
  "batches.manage",
  "attendance.mark",
  "fees.view",
  "fees.collect",
  "fees.edit",
  "fees.refund",
  "enquiries.manage",
  "practicals.review",
  "assessments.manage",
  "certificates.manage",
  "support.manage",
  "faculty.view",
  "faculty.manage",
  "reports.view",
  "reports.finance",
  "activity.view",
  "privacy.manage",
];

const ROLE_PERMISSIONS: Record<AccountRole, Permission[]> = {
  admin: ALL,
  front_desk: [
    "students.view",
    "students.edit",
    "students.register",
    "batches.view",
    "fees.view",
    "fees.collect",
    "enquiries.manage",
    "support.manage",
    "reports.view",
    "reports.finance",
  ],
  trainer: [
    "students.view",
    "batches.view",
    "attendance.mark",
    "practicals.review",
    "assessments.manage",
    "support.manage",
    "reports.view",
  ],
  student: [],
};

export function can(role: AccountRole | undefined | null, permission: Permission): boolean {
  return Boolean(role && ROLE_PERMISSIONS[role].includes(permission));
}

/** Admin panel pages and the permission each needs. The first match wins, so list longer paths first. */
const ADMIN_PAGES: { prefix: string; needs: Permission | "staff" }[] = [
  { prefix: "/admin/settings", needs: "settings.manage" },
  { prefix: "/admin/website", needs: "website.manage" },
  { prefix: "/admin/courses", needs: "courses.manage" },
  { prefix: "/admin/faculty", needs: "faculty.view" },
  { prefix: "/admin/activity", needs: "activity.view" },
  { prefix: "/admin/enquiries", needs: "enquiries.manage" },
  { prefix: "/admin/fees", needs: "fees.view" },
  { prefix: "/admin/attendance", needs: "attendance.mark" },
  { prefix: "/admin/practicals", needs: "practicals.review" },
  { prefix: "/admin/assessments", needs: "assessments.manage" },
  { prefix: "/admin/guest-lectures", needs: "support.manage" },
  { prefix: "/admin/reports", needs: "reports.view" },
  { prefix: "/admin/students", needs: "students.view" },
  { prefix: "/admin/batches", needs: "batches.view" },
  { prefix: "/admin", needs: "staff" },
];

/** Can this role open an admin panel path? */
export function canOpenAdminPath(role: AccountRole | undefined | null, pathname: string): boolean {
  if (!role || role === "student") return false;
  const page = ADMIN_PAGES.find((p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`));
  if (!page || page.needs === "staff") return true;
  return can(role, page.needs);
}

export const ROLE_LABEL: Record<AccountRole, string> = {
  admin: "Admin",
  front_desk: "Front desk",
  trainer: "Trainer",
  student: "Student",
};

/** Where to go after signing in: the `next` page they asked for, if it is inside the app and their role may open it. */
export function homeAfterSignIn(role: AccountRole, next: string | null | undefined): string {
  const path = next ?? "";
  const safe = path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
  if (role === "student") return safe && path.startsWith("/student") ? path : "/student";
  return safe && path.startsWith("/admin") && canOpenAdminPath(role, path) ? path : "/admin";
}
