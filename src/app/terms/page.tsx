"use client";

import Link from "next/link";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";

export default function TermsPage() {
  const { academy } = useLMS();
  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Terms &amp; Conditions
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {academy.name} ({academy.shortName}) · {academy.city}
          </p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Enrollment &amp; LMS Access</h2>
              <p>
                Course materials, workbooks, recorded videos, and templates provided inside {academy.shortName} LMS are licensed solely for the enrolled student&apos;s personal learning and may not be redistributed or resold.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Attendance &amp; Certification</h2>
              <p>
                Official certification requires meeting the academy&apos;s minimum attendance threshold ({academy.certificateAttendancePercent}%+ for classroom/live cohorts), passing all module quizzes, completing practical tasks, and clearing course fees.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Code of Conduct</h2>
              <p>
                Students are expected to maintain respectful classroom and online session conduct. {academy.shortName} reserves the right to suspend access in cases of policy violations.
              </p>
            </section>
          </CardContent>
        </Card>

        <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ← Back to Home
        </Link>
      </main>
    </div>
  );
}
