"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Compass,
  CreditCard,
  Download,
  Globe,
  GraduationCap,
  Home,
  Layers,
  Library,
  LineChart,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Medal,
  Mic2,
  Moon,
  MoreHorizontal,
  RotateCcw,
  Search,
  Shield,
  Sun,
  Upload,
  User,
  Users,
  UserCog,
  Wrench,
} from "lucide-react";
import { Command } from "cmdk";
import { useLMS } from "@/context/LMSContext";
import { toISODate } from "@/data";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { Avatar } from "@/components/shared/Avatar";
import { BrandLoader } from "@/components/shared/BrandLoader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { NotificationBell } from "@/components/student/NotificationBell";
import { buildStudentNav, StudentNavItem } from "@/lib/studentSelectors";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// `short` is the label used in the phone bottom bar; `primary` items show there, the rest under "More".
const adminNav: StudentNavItem[] = [
  { href: "/admin", label: "Dashboard", short: "Home", icon: LayoutDashboard, primary: true },
  { href: "/admin/batches", label: "Batches", short: "Batches", icon: Layers },
  { href: "/admin/students", label: "Students", short: "Students", icon: Users, primary: true },
  { href: "/admin/faculty", label: "Faculty", short: "Faculty", icon: UserCog },
  { href: "/admin/attendance", label: "Attendance", short: "Attend.", icon: CalendarCheck, primary: true },
  { href: "/admin/fees", label: "Fees & Receipts", short: "Fees", icon: CreditCard, primary: true },
  { href: "/admin/courses", label: "Courses", short: "Courses", icon: BookOpen },
  { href: "/admin/practicals", label: "Practicals", short: "Practicals", icon: Wrench },
  { href: "/admin/assessments", label: "Assessments", short: "Assess.", icon: ClipboardCheck },
  { href: "/admin/guest-lectures", label: "Guests & Support", short: "Support", icon: Mic2 },
  { href: "/admin/website", label: "Website Content", short: "Website", icon: Globe },
];

/** Admin pages a faculty member (teacher view) does not get. */
const FACULTY_HIDDEN = ["/admin/fees", "/admin/website", "/admin/faculty"];

const STUDENT_ICONS = {
  home: Home,
  courses: BookOpen,
  explore: Compass,
  attendance: CalendarCheck,
  fees: CreditCard,
  certificates: Medal,
  library: Library,
  progress: LineChart,
  support: LifeBuoy,
  profile: User,
};

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== "/admin" && href !== "/student" && pathname.startsWith(href));
}

export function AppShell({
  portal,
  children,
}: {
  portal: "admin" | "student";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const {
    students,
    courses,
    activeStudent,
    setActiveStudentId,
    setRole,
    exportStateJson,
    importStateJson,
    resetDemoData,
    hydrated,
    studentHasAttendance,
    getStudentCertificates,
    getStudentFeeSummary,
    isStudentEnrolledInCourse,
    faculty,
    adminViewerId,
    activeFaculty,
    setAdminViewerId,
  } = useLMS();
  const showDemoSwitcher = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";
  const [cmdOpen, setCmdOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);
  const [switchingTo, setSwitchingTo] = useState<"admin" | "student" | null>(null);

  const switchPortal = (target: "admin" | "student") => {
    if (target === portal) return;
    setSwitchingTo(target);
    setTimeout(() => {
      router.push(target === "admin" ? "/admin" : "/student");
    }, 420);
  };

  useEffect(() => {
    setRole(portal);
  }, [portal, setRole]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  // The student menu adapts per student (Attendance only for offline/live, certificate count, fee-due dot).
  const studentNav = useMemo(
    () =>
      buildStudentNav(STUDENT_ICONS, {
        hasAttendance: studentHasAttendance(activeStudent._id),
        issuedCertificates: getStudentCertificates(activeStudent._id).length,
        feeDue: getStudentFeeSummary(activeStudent._id).pendingDue > 0,
      }),
    [activeStudent._id, studentHasAttendance, getStudentCertificates, getStudentFeeSummary]
  );
  const navItems =
    portal === "admin"
      ? adminNav.filter((i) => !activeFaculty || !FACULTY_HIDDEN.some((h) => i.href.startsWith(h)))
      : studentNav;
  const blockedForFaculty =
    portal === "admin" && Boolean(activeFaculty) && FACULTY_HIDDEN.some((h) => pathname.startsWith(h));
  // Students search what they own plus the published catalogue; drafts stay in the admin panel.
  const searchCourses =
    portal === "admin"
      ? courses
      : courses.filter((c) => c.published || isStudentEnrolledInCourse(activeStudent._id, c._id));
  const primaryItems = navItems.filter((i) => i.primary);
  const moreItems = navItems.filter((i) => !i.primary);
  const moreActive = moreItems.some((i) => isActive(pathname, i.href));

  const signOut = () => {
    setRole("student");
    setAdminViewerId("admin");
    toast.info("Signed out");
    router.push("/login");
  };

  // Demo only: look at the panel as another trainer or student. Shown in the sidebar and the phone menu.
  const viewingAs =
    !showDemoSwitcher || !hydrated ? null : portal === "admin" ? (
      <div className="rounded-xl bg-teal-50/80 p-3 dark:bg-teal-950/50">
        <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
          Viewing as (demo)
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          {activeFaculty && (
            <Avatar name={activeFaculty.name} photoUrl={activeFaculty.photoUrl} color={activeFaculty.avatarColor} size="xs" />
          )}
          <select
            value={adminViewerId}
            onChange={(e) => {
              setAdminViewerId(e.target.value);
              const f = faculty.find((x) => x._id === e.target.value);
              toast.success(f ? `Viewing as ${f.name} (trainer)` : "Viewing as FETA Admin");
            }}
            aria-label="Viewing as"
            className="w-full rounded-lg border border-teal-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 dark:border-teal-800 dark:bg-slate-900 dark:text-white"
          >
            <option value="admin">FETA Admin (full access)</option>
            {faculty
              .filter((f) => f.status !== "inactive")
              .map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name} (trainer)
                </option>
              ))}
          </select>
        </div>
      </div>
    ) : (
      <div className="rounded-xl bg-teal-50/80 p-3 dark:bg-teal-950/50">
        <div className="flex items-center gap-2">
          {hydrated && (
            <Avatar name={activeStudent.name} photoUrl={activeStudent.photoUrl} color={activeStudent.avatarColor} size="xs" />
          )}
          <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
            Viewing as (demo)
          </p>
        </div>
        <select
          aria-label="Viewing as"
          value={activeStudent._id}
          onChange={(e) => setActiveStudentId(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-teal-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 dark:border-teal-800 dark:bg-slate-900 dark:text-white"
        >
          {students.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} ({s.rollNo})
            </option>
          ))}
        </select>
      </div>
    );

  return (
    <div className="min-h-screen flex bg-slate-50/70 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex h-16 items-center border-b border-slate-200 px-5 dark:border-slate-800">
          <Link href="/" className="hover:opacity-90 transition-opacity">
            <FetaLogo size="sm" />
          </Link>
        </div>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-4">
          <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {portal === "admin" ? "Admin Workspace" : "Student Portal"}
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all",
                  active
                    ? "bg-teal-600 text-white shadow-sm shadow-teal-600/20"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="flex-1">{item.label}</span>
                {item.badge && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[10px] font-bold",
                      active ? "bg-white/25 text-white" : "bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
                {item.dot && (
                  <span className="h-2 w-2 rounded-full bg-amber-500" aria-label="Payment due" />
                )}
              </Link>
            );
          })}
        </div>

        <div className="border-t border-slate-200 p-4 space-y-2.5 dark:border-slate-800">
          {viewingAs}

          {portal === "admin" && (
            <div className="mb-3 flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 h-8 text-[11px]"
                onClick={() => {
                  const json = exportStateJson();
                  const blob = new Blob([json], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `feta-lms-backup-${toISODate(new Date())}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success("LMS backup JSON exported!");
                }}
              >
                <Download className="h-3 w-3" /> Backup
              </Button>
              <label className="flex-1 rounded-xl focus-within:ring-2 focus-within:ring-teal-500/60">
                <input
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setPendingImportJson(reader.result);
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = "";
                  }}
                />
                <span className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <Upload className="h-3 w-3" /> Restore
                </span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-teal-600">
              ← Landing Page
            </Link>
            <div className="flex items-center gap-1">
              {showDemoSwitcher && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setResetConfirmOpen(true)}
                  title="Reset Demo Data"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </Button>
              )}
              <Button variant="ghost" size="sm" aria-label="Sign out" onClick={signOut} title="Sign Out">
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <Link href="/" className="lg:hidden">
              {/* Phones have room for the icon only. */}
              <FetaLogo size="sm" showSubtitle={false} className="max-sm:[&>div:last-child]:hidden" />
            </Link>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{portal === "admin" ? "Search students, courses, pages..." : "Search courses or pages..."}</span>
              <kbd className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono shadow-sm dark:bg-slate-900">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Instant Role Switcher Pill (Demo Mode) */}
            {showDemoSwitcher && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => switchPortal("admin")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                    portal === "admin"
                      ? "bg-slate-900 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                  )}
                >
                  <Shield className="h-3.5 w-3.5" /> Admin
                </button>
                <button
                  type="button"
                  onClick={() => switchPortal("student")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                    portal === "student"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                  )}
                >
                  <GraduationCap className="h-3.5 w-3.5" /> Student
                </button>
              </div>
            )}

            {portal === "student" && hydrated && <NotificationBell />}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label="Toggle theme"
            >
              <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {switchingTo ? (
            <BrandLoader variant={switchingTo} />
          ) : hydrated ? (
            blockedForFaculty ? (
              <div className="mx-auto max-w-md rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                <p className="font-bold">This page is for FETA Admin only</p>
                <p className="mt-1 text-sm text-slate-500">
                  You are viewing as {activeFaculty?.name}. Fees, website content and faculty records are managed by FETA Admin.
                </p>
                <Button className="mt-4" size="sm" onClick={() => router.push("/admin")}>
                  Go to dashboard
                </Button>
              </div>
            ) : portal === "student" && !activeStudent._id ? (
              <div className="mx-auto max-w-md rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                <p className="font-bold">No student account to show</p>
                <p className="mt-1 text-sm text-slate-500">Register a student to open the student portal.</p>
                <Button className="mt-4" size="sm" onClick={() => router.push("/register")}>
                  Register now
                </Button>
              </div>
            ) : (
              <motion.div
                key={pathname}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            )
          ) : (
            <div aria-busy="true" aria-label="Loading">
              <BrandLoader variant={portal} />
              <div className="hidden" aria-hidden="true">
                {children}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-1 text-[10px] font-semibold",
                active ? "text-teal-600 dark:text-teal-400" : "text-slate-500"
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.short}</span>
              {item.dot && <span className="absolute right-1/3 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />}
            </Link>
          );
        })}
        {moreItems.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-1 text-[10px] font-semibold cursor-pointer",
              moreActive ? "text-teal-600 dark:text-teal-400" : "text-slate-500"
            )}
          >
            <MoreHorizontal className="h-4 w-4" />
            <span className="whitespace-nowrap">More</span>
          </button>
        )}
      </nav>

      {/* Mobile "More" menu */}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-h-[85vh] max-w-sm overflow-y-auto p-4">
          <DialogTitle className="text-sm">More</DialogTitle>
          <div className="mt-2 grid gap-1">
            {moreItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold",
                    active
                      ? "bg-teal-600 text-white"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && <span className="text-xs font-bold">{item.badge}</span>}
                </Link>
              );
            })}
          </div>
          <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            {viewingAs}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => {
                  setMoreOpen(false);
                  setCmdOpen(true);
                }}
              >
                <Search className="h-3.5 w-3.5" /> Search
              </Button>
              <Button variant="outline" size="sm" className="flex-1" onClick={signOut}>
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Command Palette Dialog */}
      <Dialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <DialogContent className="p-0 overflow-hidden max-w-lg">
          <DialogTitle className="sr-only">Quick Search</DialogTitle>
          <Command className="w-full">
            <div className="flex items-center border-b border-slate-200 px-3 dark:border-slate-800">
              <Search className="mr-2 h-4 w-4 text-slate-400" />
              <Command.Input
                placeholder={portal === "admin" ? "Search students, courses, or pages..." : "Search courses or pages..."}
                className="flex h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
            <Command.List className="max-h-72 overflow-y-auto p-2">
              <Command.Empty className="py-6 text-center text-xs text-slate-500">
                No results found.
              </Command.Empty>
              <Command.Group heading="Pages" className="text-[11px] font-bold text-slate-500 px-2 py-1">
                {navItems.map((item) => (
                  <Command.Item
                    key={item.href}
                    onSelect={() => {
                      setCmdOpen(false);
                      router.push(item.href);
                    }}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/50"
                  >
                    <span>{item.label}</span>
                    <span className="text-xs text-slate-400 font-mono">{item.href}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Courses" className="text-[11px] font-bold text-slate-500 px-2 py-1 mt-1">
                {searchCourses.map((c) => {
                  const target =
                    portal === "admin"
                      ? `/admin/courses/${c._id}`
                      : isStudentEnrolledInCourse(activeStudent._id, c._id)
                      ? `/student/courses/${c._id}`
                      : `/student/explore/${c._id}`;
                  return (
                    <Command.Item
                      key={c._id}
                      onSelect={() => {
                        setCmdOpen(false);
                        router.push(target);
                      }}
                      className="flex items-center justify-between rounded-lg px-3 py-2 text-sm cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/50"
                    >
                      <span>{c.title}</span>
                      <span className="text-xs text-teal-600">{c.duration}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
              {portal === "admin" && (
                <Command.Group heading="Students" className="text-[11px] font-bold text-slate-500 px-2 py-1 mt-1">
                  {students.map((s) => (
                    <Command.Item
                      key={s._id}
                      onSelect={() => {
                        setCmdOpen(false);
                        router.push(`/admin/students/${s._id}`);
                      }}
                      className="flex items-center justify-between rounded-lg px-3 py-2 text-sm cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/50"
                    >
                      <span>{s.name}</span>
                      <span className="text-xs font-mono text-slate-500">{s.rollNo}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Restore demo data?"
        description="This puts every student, fee, attendance mark, course and quiz result back to the original demo data. Your changes will be lost."
        confirmLabel="Restore demo data"
        onConfirm={() => {
          resetDemoData();
          toast.success("Demo data restored");
        }}
      />

      <ConfirmDialog
        open={!!pendingImportJson}
        onOpenChange={(v) => !v && setPendingImportJson(null)}
        title="Restore LMS Backup?"
        description="This will replace your current browser LMS state with the selected JSON backup file."
        confirmLabel="Restore Backup"
        onConfirm={() => {
          if (!pendingImportJson) return;
          const res = importStateJson(pendingImportJson);
          setPendingImportJson(null);
          if (res.ok) {
            toast.success("LMS backup restored successfully!");
          } else {
            toast.error(res.error || "Failed to restore backup.");
          }
        }}
      />
    </div>
  );
}
