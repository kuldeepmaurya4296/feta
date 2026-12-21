"use client";

import Link from "next/link";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";

export default function RefundPolicyPage() {
  const { academy } = useLMS();
  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {academy.name} ({academy.shortName}) · {academy.city}
          </p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Offline Classroom Programs (₹0 Registration)</h2>
              <p>
                Offline programs support ₹0 seat reservation so students can attend orientation before paying tuition at the {academy.city} centre.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Online &amp; Paid Tuitions</h2>
              <p>
                Refund requests for online recorded or live cohorts may be submitted within 7 days of enrollment provided fewer than 20% of course lessons have been accessed. Approved refunds are processed back to the original payment method within 5–7 business days.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Batch Transfers</h2>
              <p>
                Students needing a schedule change can request a one-time batch transfer at no extra cost by contacting{" "}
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
