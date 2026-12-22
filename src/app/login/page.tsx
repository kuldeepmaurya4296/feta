"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { GraduationCap, Lock, Shield, Sparkles } from "lucide-react";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { FetaLogo } from "@/components/shared/FetaLogo";
const Hero3DCanvas = dynamic(
  () => import("@/components/shared/Hero3DCanvas").then((m) => m.Hero3DCanvas),
  { ssr: false, loading: () => <div className="h-64 w-full rounded-2xl bg-teal-50/40 animate-pulse" /> }
);
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const { students, hydrated, setActiveStudentId, setRole, setAdminViewerId } = useLMS();
  const [identifier, setIdentifier] = useState(students[0]?.rollNo || "");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"student" | "admin">("student");
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // Students who registered in this browser are only known once saved data has loaded.
    if (!hydrated) return;
    if (!password.trim()) {
      setError("Enter your password to sign in.");
      return;
    }
    if (mode === "admin") {
      if (!identifier.trim()) {
        setError("Enter your admin ID or email.");
        return;
      }
      setError("");
      setRole("admin");
      // A fresh admin sign-in starts as FETA Admin, not a trainer left in "Viewing as".
      setAdminViewerId("admin");
      toast.success("Signed in as FETA Admin");
      router.push("/admin");
      return;
    }
    const q = identifier.trim().toLowerCase();
    const found = students.find(
      (s) => s.email.toLowerCase() === q || s.rollNo.toLowerCase() === q
    );
    if (!found) {
      setError("No student found with that roll number or email. Check your fee receipt and try again.");
      return;
    }
    if (found.status === "dropped") {
      setError("This enrollment is closed. Please contact the FETA front desk.");
      return;
    }
    setError("");
    setActiveStudentId(found._id);
    setRole("student");
    toast.success(`Welcome back, ${found.name}!`);
    router.push("/student");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2">
        <div className="hidden lg:flex flex-col items-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <Hero3DCanvas className="h-64 w-full" />
          <FetaLogo size="md" className="mt-2" />
          <p className="mt-3 text-xs text-slate-500 max-w-xs">
            Sign in to access your FETA eCommerce Certification modules, live
            classes, attendance, and official fee receipts.
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <Sparkles className="h-3.5 w-3.5" /> FETA Portal Access
          </div>
          <h1 className="mt-3 text-2xl font-extrabold">Sign In to FETA LMS</h1>
          <p className="mt-1 text-xs text-slate-500">
            Choose Student or Admin role, or use one-click demo fill below.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode("student");
                setError("");
                setIdentifier(students[0]?.rollNo || "FETA-2026-001");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                mode === "student"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <GraduationCap className="h-4 w-4" /> Student
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("admin");
                setError("");
                setIdentifier("admin@feta.academy");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                mode === "admin"
                  ? "bg-slate-900 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Shield className="h-4 w-4" /> Admin
            </button>
          </div>

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-id" className="text-xs font-semibold">
                {mode === "student" ? "Student Roll No or Email" : "Admin Email"}
              </label>
              <Input
                id="login-id"
                required
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setError("");
                }}
                placeholder={mode === "student" ? "FETA-2026-001" : "admin@feta.academy"}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "login-error" : undefined}
              />
              {error && (
                <p id="login-error" role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                  {error}
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs font-semibold">Password</label>
                {mode === "student" && (
                  <button
                    type="button"
                    onClick={() => setLookupOpen(true)}
                    className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer"
                  >
                    Forgot Roll No?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  id="login-password"
                  type="password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  className="pl-9"
                />
              </div>
            </div>
            <Button type="submit" size="lg" disabled={!hydrated} className="w-full">
              Continue to {mode === "admin" ? "Admin Panel" : "Student Portal"}
            </Button>
          </form>
        </div>
      </main>

      <Dialog open={lookupOpen} onOpenChange={setLookupOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Find Your Roll Number</DialogTitle>
            <DialogDescription>
              Enter your registered email address or 10-digit phone number.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = lookupQuery.trim().toLowerCase();
              if (!q) {
                toast.error("Please enter your email or phone number.");
                return;
              }
              const digits = q.replace(/\D/g, "").slice(-10);
              const found = students.find(
                (s) =>
                  s.email.toLowerCase() === q ||
                  (digits.length === 10 && s.phone.replace(/\D/g, "").slice(-10) === digits)
              );
              if (!found) {
                toast.error("No student found matching that email or phone.");
                return;
              }
              setMode("student");
              setIdentifier(found.rollNo);
              setLookupOpen(false);
              toast.success(`Found ${found.name} — Roll No: ${found.rollNo}`);
            }}
            className="space-y-3"
          >
            <Input
              aria-label="Registered email or phone number"
              required
              placeholder="e.g. aarav.sharma@example.com or 9826011234"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
            />
            <Button type="submit" className="w-full">
              Lookup &amp; Fill Roll No
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
