"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Compass,
  CreditCard,
  Download,
  Globe,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Mic2,
  Moon,
  RotateCcw,
  Search,
  Shield,
  Sun,
  Upload,
  User,
  Users,
} from "lucide-react";
import { Command } from "cmdk";
import { useLMS } from "@/context/LMSContext";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// `short` is the label used in the phone bottom bar (no truncation).
const adminNav = [
  { href: "/admin", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/admin/batches", label: "Batches", short: "Batches", icon: Layers },
  { href: "/admin/students", label: "Students", short: "Students", icon: Users },
  { href: "/admin/attendance", label: "Attendance", short: "Attend.", icon: CalendarCheck },
  { href: "/admin/fees", label: "Fees & Receipts", short: "Fees", icon: CreditCard },
  { href: "/admin/courses", label: "Courses", short: "Courses", icon: BookOpen },
  { href: "/admin/assessments", label: "Assessments", short: "Assess.", icon: ClipboardCheck },
  { href: "/admin/guest-lectures", label: "Guest Lectures", short: "Guests", icon: Mic2 },
  { href: "/admin/website", label: "Website Content", short: "Website", icon: Globe },
];

const studentNav = [
  { href: "/student", label: "My Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/student/courses", label: "My Courses", short: "Courses", icon: BookOpen },
  { href: "/student/explore", label: "Explore Courses", short: "Explore", icon: Compass },
  { href: "/student/attendance", label: "Attendance", short: "Attend.", icon: CalendarCheck },
  { href: "/student/fees", label: "Fees & Receipts", short: "Fees", icon: CreditCard },
  { href: "/student/support", label: "Support & Doubts", short: "Support", icon: LifeBuoy },
  { href: "/student/profile", label: "My Profile", short: "Profile", icon: User },
];

export function AppShell({
  portal,
  children,
}: {
  portal: "admin" | "student";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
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
  } = useLMS();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);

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

  const navItems = portal === "admin" ? adminNav : studentNav;

  return (
    <div className="min-h-screen flex bg-slate-50/70 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex h-16 items-center border-b border-slate-200 px-5 dark:border-slate-800">
          <Link href="/" className="hover:opacity-90 transition-opacity">
            <FetaLogo size="sm" />
          </Link>
        </div>

        <div className="p-4 flex-1 space-y-1.5">
          <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {portal === "admin" ? "Admin Workspace" : "Student Portal"}
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/admin" &&
                item.href !== "/student" &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all",
                  active
                    ? "bg-teal-600 text-white shadow-sm shadow-teal-600/20"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </div>

        <div className="border-t border-slate-200 p-4 space-y-2.5 dark:border-slate-800">
          {portal === "student" && (
            <div className="rounded-xl bg-teal-50/80 p-3 dark:bg-teal-950/50">
              <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                Viewing as (demo)
              </p>
              <select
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
          )}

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
                  a.download = `feta-lms-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success("LMS backup JSON exported!");
                }}
              >
                <Download className="h-3 w-3" /> Backup
              </Button>
              <label className="flex-1">
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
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
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setResetConfirmOpen(true)}
              title="Reset Demo Data"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <Link href="/" className="lg:hidden">
              <FetaLogo size="sm" showSubtitle={false} />
            </Link>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick search students, courses...</span>
              <kbd className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono shadow-sm dark:bg-slate-900">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Instant Role Switcher Pill */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => router.push("/admin")}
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
                onClick={() => router.push("/student")}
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
          {/* Wait for saved data so the demo seed doesn't flash before the user's own data. */}
          {hydrated ? (
            children
          ) : (
            <div aria-busy="true" aria-label="Loading" className="space-y-4">
              <div className="h-8 w-56 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-36 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
                ))}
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
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/admin" &&
              item.href !== "/student" &&
              pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-1 text-[10px] font-semibold",
                active ? "text-teal-600 dark:text-teal-400" : "text-slate-500"
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.short}</span>
            </Link>
          );
        })}
      </nav>

      {/* Command Palette Dialog */}
      <Dialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <DialogContent className="p-0 overflow-hidden max-w-lg">
          <DialogTitle className="sr-only">Quick Search</DialogTitle>
          <Command className="w-full">
            <div className="flex items-center border-b border-slate-200 px-3 dark:border-slate-800">
              <Search className="mr-2 h-4 w-4 text-slate-400" />
              <Command.Input
                placeholder="Search students, courses, or pages..."
                className="flex h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
            <Command.List className="max-h-72 overflow-y-auto p-2">
              <Command.Empty className="py-6 text-center text-xs text-slate-500">
                No results found.
              </Command.Empty>
              <Command.Group heading="Courses" className="text-[11px] font-bold text-slate-400 px-2 py-1">
                {courses.map((c) => (
                  <Command.Item
                    key={c._id}
                    onSelect={() => {
                      setCmdOpen(false);
                      router.push(`/courses/${c._id}`);
                    }}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/50"
                  >
                    <span>{c.title}</span>
                    <span className="text-xs text-teal-600">{c.duration}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Students" className="text-[11px] font-bold text-slate-400 px-2 py-1 mt-1">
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
