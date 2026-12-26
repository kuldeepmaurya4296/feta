"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Circle, ExternalLink, Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { triggerCelebrationConfetti } from "@/components/shared/CelebrationModal";
import { Certificate, Course, Student } from "@/data";
import { useLMS, type CertificateCheck } from "@/context/LMSContext";
import { SITE_HOST } from "@/lib/site";

export function CertificateModal({
  open,
  onOpenChange,
  student,
  course,
  checks = [],
  eligible = false,
  certificate,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student: Student;
  course?: Course;
  /** Eligibility checklist, shown under the title. */
  checks?: CertificateCheck[];
  eligible?: boolean;
  /** The issued certificate record (number, verify code, dates, grade). Without it only a watermarked preview shows. */
  certificate?: Certificate;
}) {
  const { academy } = useLMS();
  const issued = Boolean(certificate);
  const courseTitle = course?.title ?? `${academy.shortName} Program`;
  useEffect(() => {
    if (open && issued) {
      triggerCelebrationConfetti();
    }
  }, [open, issued]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{issued ? `Official ${academy.shortName} Certificate` : "Certificate Preview"}</DialogTitle>
        </DialogHeader>

        {checks.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {checks.map((c) => (
              <li
                key={c.key}
                className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                {c.met ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                )}
                <span>
                  <span className="block font-semibold text-slate-900 dark:text-white">{c.label}</span>
                  <span className="text-slate-500">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="print-target relative overflow-hidden rounded-2xl border-4 border-teal-600/30 bg-gradient-to-br from-white via-teal-50/40 to-white p-4 sm:p-8 text-center shadow-inner dark:from-slate-900 dark:via-teal-950/30 dark:to-slate-900">
          {!issued && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-extrabold uppercase tracking-widest text-slate-900/[0.06] -rotate-12 dark:text-white/[0.07]"
            >
              Preview
            </span>
          )}
          <div className="flex justify-center">
            <FetaLogo size="md" />
          </div>

          <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.26em] text-teal-600">
            Certificate of Completion
          </p>
          <p className="mt-3 text-xs text-slate-500">This is proudly presented to</p>

          <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {student.name}
          </h2>
          <p className="mt-1 font-mono text-xs font-semibold text-slate-500">
            Roll No: {student.rollNo}
          </p>

          <p className="mx-auto mt-4 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            for successfully completing the{" "}
            <span className="font-bold text-slate-900 dark:text-white">
              {courseTitle}
            </span>
            {course && parseInt(course.duration)
              ? `, a ${parseInt(course.duration)}-day ${
                  course.format === "recorded" ? "self-paced recorded" : course.format === "live" ? "live online" : "classroom"
                } program at ${academy.shortName}, ${academy.city}.`
              : "."}
            {certificate?.grade && (
              <span className="mt-1 block font-semibold text-teal-700 dark:text-teal-300">
                Grade: {certificate.grade}
              </span>
            )}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 text-xs dark:border-slate-800">
            <div className="text-left">
              <p className="font-bold text-slate-900 dark:text-white">
                {academy.signatoryName}
              </p>
              <p className="text-[11px] text-slate-500">
                {academy.signatoryTitle}
              </p>
            </div>
            <div className="text-center font-mono text-[10px] text-slate-500">
              <p className="font-bold text-slate-700 dark:text-slate-300">
                {certificate?.certificateNo ?? "Number given when issued"}
              </p>
              <p>Issued: {certificate?.issuedAt.slice(0, 10) ?? "Upon completion"}</p>
              {certificate?.ceremonyDate && <p>Ceremony: {certificate.ceremonyDate}</p>}
              {certificate && (
                <p className="flex items-center justify-center gap-1.5">
                  <span>Verify code: {certificate.verifyCode}</span>
                  <Link
                    href={`/verify?code=${encodeURIComponent(certificate.verifyCode)}`}
                    className="inline-flex items-center gap-0.5 font-sans font-semibold text-teal-600 hover:underline print:hidden"
                  >
                    Verify <ExternalLink className="h-2.5 w-2.5" />
                  </Link>
                </p>
              )}
              {/* Paper can't be clicked: print where to check the code instead. */}
              {certificate && <p className="hidden print:block">Verify at {SITE_HOST}/verify</p>}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3.5 py-1.5 text-[11px] font-bold text-white">
              <Award className="h-3.5 w-3.5" /> {issued ? `Verified ${academy.shortName} Graduate` : "Not issued yet"}
            </div>
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          {issued ? (
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / Save PDF
            </Button>
          ) : (
            <p className="mr-auto self-center text-xs text-slate-500">
              {eligible
                ? "Every condition is met. Printing opens once the certificate is issued."
                : "Printing opens once every condition above is met and the certificate is issued."}
            </p>
          )}
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
