"use client";

import Link from "next/link";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";

export default function PrivacyPolicyPage() {
  const { academy } = useLMS();
  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Privacy Policy
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {academy.name} ({academy.shortName}) · {academy.city}
          </p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Information We Collect</h2>
              <p>
                When you register for a {academy.shortName} classroom or online program, we collect your name, phone number, email address, city, educational background, and payment receipt details strictly for student admission, batch allocation, attendance tracking, and certificate issuance.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">2. How We Use Your Data</h2>
              <p>
                Your details are used to provide LMS access, track practical project reviews and quiz progress, issue verifiable {academy.shortName} completion certificates, and send important batch schedules or fee reminders.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Data Security &amp; Contact</h2>
              <p>
                We never sell or rent student data to third parties. For privacy or data-deletion requests, contact our admissions desk at{" "}
                <span className="font-mono font-semibold">{academy.helpline || academy.email}</span>.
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
