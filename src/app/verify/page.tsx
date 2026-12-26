"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Award, CheckCircle2, Search, ShieldCheck, XCircle } from "lucide-react";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServiceData } from "@/hooks/useServiceData";
import { useServices } from "@/services";
import type { VerifiedCertificate } from "@/types/certificates";
import { formatDate } from "@/lib/utils";

/** A new ?code= link starts a fresh check. */
function VerifyFromUrl() {
  const code = useSearchParams().get("code") ?? "";
  return <VerifyCertificateContent key={code} initialCode={code} />;
}

function VerifyCertificateContent({ initialCode }: { initialCode: string }) {
  const { academy, hydrated } = useLMS();
  const { certificates } = useServices();
  const [query, setQuery] = useState(initialCode);
  const [submittedQuery, setSubmittedQuery] = useState(initialCode);

  const normalized = submittedQuery.trim();
  // Browser data has to load first; the API answers straight away.
  const check = useServiceData<VerifiedCertificate | null>(
    async () => (normalized && hydrated ? certificates.verifyCertificate(normalized) : { ok: true as const, data: null }),
    `${hydrated}:${normalized}`
  );
  const checking = Boolean(normalized) && (!hydrated || check.loading);
  const match = checking ? null : check.data;
  const notFound = !checking && check.error?.code === "not_found";
  const failed = !checking && check.error && !notFound;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Official Credential Registry
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Verify {academy.shortName} Certificate
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Enter the verify code printed on the certificate (like <span className="font-mono font-semibold">7KQ-29D</span>).
          </p>
        </div>

        <Card>
          <CardContent className="p-5">
            <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter the verify code..."
                  aria-label="Verify code"
                  className="pl-9"
                />
              </div>
              <Button type="submit">Verify Credential</Button>
            </form>
          </CardContent>
        </Card>

        {checking && (
          <Card aria-busy="true">
            <CardContent className="p-6 text-center text-xs text-slate-500">
              Checking credential registry...
            </CardContent>
          </Card>
        )}

        {match && (
          <Card className="border-emerald-200 dark:border-emerald-900/60">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <CardTitle className="text-base text-emerald-700 dark:text-emerald-300">
                    Valid {academy.shortName} Certificate
                  </CardTitle>
                </div>
                <Badge variant="success">Verified</Badge>
              </div>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <FetaLogo size="sm" />
                <span className="font-mono text-xs font-bold text-slate-500">
                  {match.certificateNo}
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                  <dt className="text-slate-500">Graduate Name</dt>
                  <dd className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                    {match.studentName}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                  <dt className="text-slate-500">Grade</dt>
                  <dd className="mt-0.5 font-bold text-slate-900 dark:text-white">{match.grade || "—"}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2 dark:bg-slate-800/50">
                  <dt className="text-slate-500">Program Completed</dt>
                  <dd className="mt-0.5 font-bold text-teal-700 dark:text-teal-300">
                    {match.courseTitle || "—"}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                  <dt className="text-slate-500">Issued Date</dt>
                  <dd className="mt-0.5 font-semibold">{formatDate(match.issuedAt)}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                  <dt className="text-slate-500">Verification Code</dt>
                  <dd className="mt-0.5 font-mono font-bold">{match.verifyCode}</dd>
                </div>
              </dl>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                <span>Signed by {academy.signatoryName}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-teal-600">
                  <Award className="h-3.5 w-3.5" /> {academy.name}
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        {failed && (
          <Card role="alert">
            <CardContent className="space-y-3 p-6 text-center text-xs text-slate-500">
              <p>{check.error?.message}</p>
              <Button size="sm" variant="outline" onClick={check.reload}>
                Try again
              </Button>
            </CardContent>
          </Card>
        )}

        {notFound && (
          <Card className="border-rose-200 dark:border-rose-900/60">
            <CardContent className="p-6 text-center space-y-2">
              <XCircle className="mx-auto h-8 w-8 text-rose-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                No Matching Certificate Found
              </h2>
              <p className="text-xs text-slate-500">
                Double-check the verify code and try again, or contact {academy.shortName} admissions ({academy.helpline}).
              </p>
            </CardContent>
          </Card>
        )}

        <div className="text-center">
          <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            ← Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function VerifyCertificatePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <VerifyFromUrl />
    </Suspense>
  );
}
