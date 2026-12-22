"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Circle, Clock, Medal, SearchX, Sparkles } from "lucide-react";
import { CertificateModal } from "@/components/shared/CertificateModal";
import { CategoryChip, FormatBadge } from "@/components/shared/CourseCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { StatCard } from "@/components/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import type { CertificateCheck, CertificateStatus } from "@/context/LMSContext";
import { Course, FORMAT_LABEL, getCourseFormat, requiresAttendance } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { FORMAT_OPTIONS, findCategory } from "@/lib/courseFilters";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type CertState = "issued" | "ready" | "in_progress";

const STATE_BADGE: Record<CertState, { label: string; variant: "success" | "default" | "secondary" }> = {
  issued: { label: "Issued", variant: "success" },
  ready: { label: "Ready", variant: "default" },
  in_progress: { label: "In progress", variant: "secondary" },
};

function fixHref(check: CertificateCheck, courseId: string) {
  return check.key === "fees" ? `/student/fees?course=${courseId}` : `/student/courses/${courseId}?tab=${check.key}`;
}

function CertificatesContent() {
  const { activeStudent, courses, categories, getStudentCourseIds, getCertificateStatus } = useLMS();
  const { certificates } = useServices();
  const { values, setValues, clear } = useQueryState(["q", "state", "format"] as const);
  const [open, setOpen] = useState<{ course: Course; status: CertificateStatus } | null>(null);

  const rows = courses
    .filter((c) => getStudentCourseIds(activeStudent._id).includes(c._id))
    .map((course) => {
      const status = getCertificateStatus(activeStudent._id, course._id);
      const state: CertState = status.certificate ? "issued" : status.eligible ? "ready" : "in_progress";
      return { course, status, state };
    })
    // Courses set to give no certificate would otherwise sit "in progress" forever.
    .filter((r) => r.status.offered || r.status.certificate);
  const count = (s: CertState) => rows.filter((r) => r.state === s).length;

  const q = values.q.trim().toLowerCase();
  const visible = rows
    .filter((r) => !values.state || r.state === values.state)
    .filter((r) => !values.format || getCourseFormat(r.course) === values.format)
    .filter(
      (r) =>
        !q ||
        `${r.course.title} ${r.status.certificate?.certificateNo ?? ""}`.toLowerCase().includes(q)
    )
    .sort((a, b) => ["issued", "ready", "in_progress"].indexOf(a.state) - ["issued", "ready", "in_progress"].indexOf(b.state));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">My Certificates</h1>
        <p className="text-sm text-slate-500">Every certificate you have earned, and what is left for the rest.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard index={0} title="Issued" value={count("issued")} subtitle="Ready to print & share" icon={Medal} accent="emerald" />
        <StatCard index={1} title="Ready" value={count("ready")} subtitle="All conditions met" icon={Sparkles} accent="teal" />
        <StatCard index={2} title="In progress" value={count("in_progress")} subtitle="Keep going" icon={Clock} accent="amber" />
      </div>

      <FilterBar
        search={values.q}
        onSearch={(v) => setValues({ q: v })}
        placeholder="Search course or certificate number"
        values={values}
        onChange={(key, value) => setValues({ [key]: value })}
        onClear={clear}
        resultLabel={`${visible.length} of ${rows.length}`}
        selects={[
          {
            key: "state",
            label: "Status",
            options: (Object.keys(STATE_BADGE) as CertState[]).map((s) => ({ value: s, label: STATE_BADGE[s].label })),
          },
          { key: "format", label: "Format", options: FORMAT_OPTIONS },
        ]}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No courses yet"
          description="Enrol in a course to start working towards a certificate."
          action={
            <Link href="/student/explore" className={buttonVariants()}>
              Explore Courses
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState icon={SearchX} title="No certificates match these filters" />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {visible.map(({ course, status, state }) => {
            const tracked = requiresAttendance(course);
            const cert = status.certificate;
            return (
              <div
                key={course._id}
                className={cn(
                  "flex flex-col rounded-2xl border bg-white p-5 dark:bg-slate-900",
                  state === "issued" ? "border-emerald-200 dark:border-emerald-900/60" : "border-slate-200 dark:border-slate-800"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CategoryChip category={findCategory(course, categories)} />
                      <FormatBadge format={getCourseFormat(course)} />
                    </div>
                    <p className="mt-2 font-bold text-slate-900 dark:text-white">{course.title}</p>
                  </div>
                  <Badge variant={STATE_BADGE[state].variant}>{STATE_BADGE[state].label}</Badge>
                </div>

                {cert ? (
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-slate-500">Certificate no.</dt>
                      <dd className="font-mono font-semibold">{cert.certificateNo}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Issued</dt>
                      <dd className="font-semibold">{cert.issuedAt}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Verify code</dt>
                      <dd className="font-mono font-semibold">{cert.verifyCode}</dd>
                    </div>
                    {cert.grade && (
                      <div>
                        <dt className="text-slate-500">Grade</dt>
                        <dd className="font-semibold">{cert.grade}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">
                      {status.metCount} of {status.checks.length} conditions met
                    </p>
                    <ul className="space-y-1">
                      {status.checks.map((c) => (
                        <li key={c.key} className="flex items-center gap-2 text-xs">
                          {c.met ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="Met" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-label="Not met" />
                          )}
                          <span className="flex-1">
                            {c.label} <span className="text-slate-500">· {c.detail}</span>
                          </span>
                          {!c.met && (
                            <Link href={fixHref(c, course._id)} className="font-semibold text-teal-700 hover:underline dark:text-teal-300">
                              What&apos;s left →
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                    {state === "ready" && tracked && (
                      <p className="rounded-lg bg-teal-50 p-2 text-[11px] text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                        All set. FETA issues {FORMAT_LABEL[getCourseFormat(course)].toLowerCase()} certificates at the next ceremony.
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-auto flex gap-2 pt-4">
                  {state === "ready" && !tracked && (
                    <Button
                      size="sm"
                      onClick={async () => {
                        const res = await certificates.claimMyCertificate(course._id);
                        if (!res.ok) return toast.error(res.error.message);
                        toast.success(`Certificate ${res.data} issued!`);
                      }}
                    >
                      <Award className="h-3.5 w-3.5" /> Get certificate
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setOpen({ course, status })}>
                    {cert ? "View & print" : "Preview"}
                  </Button>
                  <Link href={`/student/courses/${course._id}?tab=certificate`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                    Course
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {open && (
        <CertificateModal
          open
          onOpenChange={(v) => !v && setOpen(null)}
          student={activeStudent}
          course={open.course}
          checks={getCertificateStatus(activeStudent._id, open.course._id).checks}
          eligible={getCertificateStatus(activeStudent._id, open.course._id).eligible}
          certificate={getCertificateStatus(activeStudent._id, open.course._id).certificate}
        />
      )}
    </div>
  );
}

export default function StudentCertificatesPage() {
  return (
    <>
      <Suspense fallback={null}>
        <CertificatesContent />
      </Suspense>
    </>
  );
}
