"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  FileText,
  HelpCircle,
  Lock,
  PlayCircle,
  SearchX,
  Unlock,
  Wrench,
} from "lucide-react";
import { CertificateModal } from "@/components/shared/CertificateModal";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { CourseHero, CourseOverview, DayPlan, TabStrip } from "@/components/student/CourseSections";
import { LiveClassCard } from "@/components/student/LiveClassCard";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import type { CertificateCheck } from "@/context/LMSContext";
import { Course, getBatchDayNumber, getCourseFormat, LessonResource, requiresAttendance } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { cn, formatDate, formatINR, safeUrl, plural } from "@/lib/utils";
import { toast } from "sonner";


type Tab = "overview" | "path" | "resources" | "quizzes" | "practicals" | "attendance" | "certificate";

/** Where to go to fix each unmet certificate condition. */
function whatsLeftHref(check: CertificateCheck, courseId: string) {
  switch (check.key) {
    case "attendance":
      return `/student/courses/${courseId}?tab=attendance`;
    case "quizzes":
      return `/student/courses/${courseId}?tab=quizzes`;
    case "practicals":
      return `/student/courses/${courseId}?tab=practicals`;
    case "fees":
      return `/student/fees?course=${courseId}`;
  }
}

function CourseDetailContent({ course }: { course: Course }) {
  useDocumentTitle(course.title);
  const {
    activeStudent,
    categories,
    modules,
    lessons,
    quizzes,
    assessments,
    assessmentResults,
    submissions,
    attendance,
    syllabi,
    getCourseProgress,
    getCourseFeeSummary,
    getStudentAttendanceRate,
    getCertificateStatus,
    isModuleUnlockedForStudent,
    getQuizAccess,
    academy,
    activeProgress,
    getStudentBatch,
  } = useLMS();
  const { certificates } = useServices();
  const attNeed = academy.certificateAttendancePercent;
  const { values, setValues } = useQueryState(["tab", "rq", "rtype"] as const);
  const [certOpen, setCertOpen] = useState(false);

  const format = getCourseFormat(course);
  const tracked = requiresAttendance(course);
  const syllabus = syllabi.find((s) => s.courseId === course._id);
  const courseMods = modules.filter((m) => m.courseId === course._id).sort((a, b) => a.order - b.order);
  const courseLessons = lessons
    .filter((l) => l.courseId === course._id)
    .sort((a, b) => a.dayNumber - b.dayNumber || a.order - b.order);
  const lockOf = new Map(courseMods.map((m) => [m._id, isModuleUnlockedForStudent(m._id, activeStudent._id)]));
  const done = new Set(activeProgress.completedLessonIds);
  const progress = getCourseProgress(activeStudent._id, course._id);
  const nextLesson = courseLessons.find((l) => !done.has(l._id) && lockOf.get(l.moduleId)?.unlocked);
  const fee = getCourseFeeSummary(activeStudent._id, course._id);
  const cert = getCertificateStatus(activeStudent._id, course._id);

  const batch = tracked
    ? getStudentBatch(activeStudent._id, course._id)
    : undefined;
  const classDay = batch && syllabus ? getBatchDayNumber(batch, syllabus.totalDays) : null;
  const attRate = tracked ? getStudentAttendanceRate(activeStudent._id, course._id) : null;
  const attRecords = tracked
    ? attendance
        .filter(
          (a) =>
            a.studentId === activeStudent._id &&
            (a.courseId === course._id || (!a.courseId && a.batchId === batch?._id))
        )
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  const courseQuizzes = quizzes
    .filter((q) => q.courseId === course._id && q.questions.length > 0)
    .sort(
      (a, b) =>
        (courseMods.find((m) => m._id === a.moduleId)?.order ?? 0) -
        (courseMods.find((m) => m._id === b.moduleId)?.order ?? 0)
    );
  const courseAssessments = assessments.filter((a) => a.courseId === course._id);
  const practicalLessons = courseLessons.filter((l) => l.practicalPrompt);
  const mySubs = submissions.filter(
    (s) => s.studentId === activeStudent._id && courseMods.some((m) => m._id === s.moduleId)
  );

  // Every downloadable file in the course, locked when its module is locked.
  const resources = courseLessons.flatMap((l) => {
    const locked = !lockOf.get(l.moduleId)?.unlocked;
    const list: (LessonResource & { lessonId: string; day: number; lessonTitle: string; locked: boolean })[] = [];
    if (l.pdfUrl) list.push({ label: l.pdfTitle || `${l.title} notes`, url: l.pdfUrl, type: "pdf", lessonId: l._id, day: l.dayNumber, lessonTitle: l.title, locked });
    l.resources.forEach((r) => list.push({ ...r, lessonId: l._id, day: l.dayNumber, lessonTitle: l.title, locked }));
    return list;
  });
  const rq = values.rq.trim().toLowerCase();
  const visibleResources = resources.filter(
    (r) =>
      (!values.rtype || r.type === values.rtype) &&
      (!rq || `${r.label} ${r.lessonTitle}`.toLowerCase().includes(rq))
  );

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "overview", label: "Overview" },
    { value: "path", label: "Learning Path", count: courseMods.length },
    { value: "resources", label: "Resources", count: resources.length },
    { value: "quizzes", label: "Quizzes & Assessments", count: courseQuizzes.length + courseAssessments.length },
    { value: "practicals", label: "Practicals", count: practicalLessons.length },
    ...(tracked ? [{ value: "attendance" as Tab, label: "Attendance" }] : []),
    ...(cert.offered || cert.certificate ? [{ value: "certificate" as Tab, label: "Certificate" }] : []),
  ];
  const tab: Tab = tabs.some((t) => t.value === values.tab) ? (values.tab as Tab) : "overview";
  const lessonHref = (lessonId: string) => `/student/learn/${course._id}?lesson=${lessonId}`;

  return (
    <div className="space-y-6">
      <CourseHero course={course} categories={categories} backHref="/student/courses" backLabel="My Courses">
        <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm sm:w-72">
          <div className="flex justify-between text-xs font-semibold">
            <span>{progress.completedLessons}/{progress.totalLessons} lessons</span>
            <span>{progress.percentage}%</span>
          </div>
          <Progress value={progress.percentage} className="mt-1.5 bg-slate-700" />
          <Link
            href={nextLesson ? lessonHref(nextLesson._id) : `/student/learn/${course._id}`}
            className={cn(buttonVariants({ size: "sm" }), "mt-3 w-full")}
          >
            <PlayCircle className="h-4 w-4" />
            {progress.completedLessons === 0 ? "Start learning" : nextLesson ? "Continue learning" : "Revise course"}
          </Link>
          {nextLesson && (
            <p className="mt-2 truncate text-[11px] text-slate-200">
              Next: Day {nextLesson.dayNumber} · {nextLesson.title}
            </p>
          )}
        </div>
      </CourseHero>

      <TabStrip tabs={tabs} value={tab} onChange={(v) => setValues({ tab: v === "overview" ? "" : v })} label="Course sections" />

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryTile icon={CheckCircle2} label="Progress" value={`${progress.percentage}%`} detail={`${progress.completedLessons} of ${progress.totalLessons} lessons`} />
            {tracked ? (
              <SummaryTile
                icon={CalendarCheck}
                label="Attendance"
                value={attRate === null ? "—" : `${attRate}%`}
                detail={batch ? `${batch.name}${classDay ? ` · Day ${classDay}` : ""}` : "Batch not assigned yet"}
                href={`/student/courses/${course._id}?tab=attendance`}
              />
            ) : (
              <SummaryTile icon={PlayCircle} label="Format" value="Self-paced" detail="No attendance — learn any time" />
            )}
            <SummaryTile
              icon={CreditCard}
              label="Fees"
              value={fee.due === 0 ? "Cleared" : formatINR(fee.due)}
              detail={fee.due === 0 ? `${formatINR(fee.paid)} paid` : "Due — pay in full online"}
              href={`/student/fees?course=${course._id}`}
              warn={fee.due > 0}
            />
            <SummaryTile
              icon={Award}
              label="Certificate"
              value={cert.certificate ? "Issued" : cert.offered ? `${cert.metCount}/${cert.checks.length}` : "Not offered"}
              detail={
                cert.certificate
                  ? cert.certificate.certificateNo
                  : cert.offered
                  ? "conditions met"
                  : "This course gives no certificate"
              }
              href={cert.offered || cert.certificate ? `/student/courses/${course._id}?tab=certificate` : undefined}
            />
          </div>
          {format === "live" && <LiveClassCard courseId={course._id} />}
          <CourseOverview course={course} syllabus={syllabus} />
        </div>
      )}

      {tab === "path" && (
        <div className="space-y-4">
          {courseMods.map((mod) => {
            const lock = lockOf.get(mod._id) ?? { unlocked: false, reason: "" };
            const modLessons = courseLessons.filter((l) => l.moduleId === mod._id);
            const modDone = modLessons.filter((l) => done.has(l._id)).length;
            const pct = modLessons.length ? Math.round((modDone / modLessons.length) * 100) : 0;
            const quiz = getQuizAccess(activeStudent._id, mod._id);
            return (
              <Card key={mod._id} className={cn(!lock.unlocked && "opacity-80")}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-teal-600">
                        Module {mod.order} · {mod.dayRange}
                      </span>
                      <h3 className="font-bold text-slate-900 dark:text-white">{mod.title}</h3>
                      <p className="text-xs text-slate-500">{mod.description}</p>
                    </div>
                    {lock.unlocked ? (
                      <Badge variant={pct === 100 ? "success" : "default"}>
                        {pct === 100 ? <CheckCircle2 className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                        {pct === 100 ? "Completed" : "Unlocked"}
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <Lock className="h-3 w-3" /> Locked
                      </Badge>
                    )}
                  </div>

                  {lock.unlocked ? (
                    <>
                      <div>
                        <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>{modDone}/{modLessons.length} lessons</span>
                          <span>{pct}%</span>
                        </div>
                        <Progress value={pct} />
                      </div>
                      <ul className="grid gap-1.5 sm:grid-cols-2">
                        {modLessons.map((l) => (
                          <li key={l._id}>
                            <Link
                              href={lessonHref(l._id)}
                              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {done.has(l._id) ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="Done" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-label="Not done" />
                              )}
                              <span className="w-12 shrink-0 font-mono text-[11px] text-slate-500">Day {l.dayNumber}</span>
                              <span className="truncate text-slate-800 dark:text-slate-200">{l.title}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                      {quiz.quiz &&
                        (quiz.allowed ? (
                          <Link
                            href={`/student/quiz/${mod._id}`}
                            className={buttonVariants({ size: "sm", variant: quiz.passed ? "outline" : "mint" })}
                          >
                            <HelpCircle className="h-3.5 w-3.5" />{" "}
                            {quiz.passed ? "Quiz passed · Retake" : quiz.attemptsUsed ? "Retry module quiz" : "Take module quiz"}
                          </Link>
                        ) : (
                          <p className="flex items-center gap-1.5 text-xs text-slate-500">
                            {quiz.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                            )}
                            Module quiz: {quiz.reason}
                          </p>
                        ))}
                    </>
                  ) : (
                    <p className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                      🔒 {lock.reason}
                    </p>
                  )}
                  <DayPlan syllabus={syllabus} moduleId={mod._id} currentDay={classDay} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {tab === "resources" && (
        <div className="space-y-4">
          <FilterBar
            search={values.rq}
            onSearch={(q) => setValues({ rq: q })}
            placeholder="Search resources"
            values={values}
            onChange={(key, value) => setValues({ [key]: value })}
            onClear={() => setValues({ rq: "", rtype: "" })}
            resultLabel={`${visibleResources.length} of ${resources.length} files`}
            selects={[
              {
                key: "rtype",
                label: "Type",
                options: [
                  { value: "pdf", label: "PDF notes" },
                  { value: "template", label: "Templates" },
                  { value: "sheet", label: "Sheets" },
                  { value: "link", label: "Links" },
                ],
              },
            ]}
          />
          {visibleResources.length === 0 ? (
            <EmptyState icon={SearchX} title={resources.length ? "No files match" : "No resources in this course yet"} />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {visibleResources.map((r, i) => (
                <li key={`${r.lessonId}-${i}`} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <FileText className="h-4 w-4 shrink-0 text-teal-600" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{r.label}</p>
                    <p className="truncate text-xs text-slate-500">
                      Day {r.day} · {r.lessonTitle}
                    </p>
                  </div>
                  <Badge variant="secondary" className="text-[10px] uppercase">
                    {r.type}
                  </Badge>
                  {r.locked || !safeUrl(r.url, { allowBlob: true, allowRelative: true }) ? (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <Lock className="h-3.5 w-3.5" aria-hidden /> Locked
                    </span>
                  ) : (
                    <a
                      href={safeUrl(r.url, { allowBlob: true, allowRelative: true })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ size: "sm", variant: "outline" })}
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "quizzes" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Module quizzes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {courseQuizzes.length === 0 && <p className="text-xs text-slate-500">No quizzes in this course.</p>}
              {courseQuizzes.map((q) => {
                const access = getQuizAccess(activeStudent._id, q.moduleId);
                return (
                  <div key={q._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{q.title}</p>
                      <p className="text-xs text-slate-500">
                        {plural(q.questions.length, "question")} · pass {q.passingScore}% ·{" "}
                        {access.attemptsUsed
                          ? `best ${access.best}% in ${access.attemptsUsed} attempt${access.attemptsUsed > 1 ? "s" : ""}`
                          : "not attempted"}
                      </p>
                      {!access.allowed && !access.passed && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">{access.reason}</p>
                      )}
                    </div>
                    {access.passed ? (
                      <Badge variant="success">Passed</Badge>
                    ) : !access.allowed ? (
                      <Badge variant="secondary">
                        <Lock className="h-3 w-3" /> Locked
                      </Badge>
                    ) : (
                      <Link href={`/student/quiz/${q.moduleId}`} className={buttonVariants({ size: "sm" })}>
                        {access.attemptsUsed ? "Retry" : "Start"}
                      </Link>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Assessments</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {courseAssessments.length === 0 && (
                <p className="text-xs text-slate-500">This course has no graded assessments.</p>
              )}
              {courseAssessments.map((a) => {
                const result = assessmentResults.find((r) => r.assessmentId === a._id && r.studentId === activeStudent._id);
                return (
                  <div key={a._id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</p>
                      {result ? (
                        <Badge variant={result.passed ? "success" : "destructive"}>
                          {result.score}% · {result.passed ? "Passed" : "Not passed"}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Day {a.dayNumber}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Graded by faculty · pass {a.passingScore}%{result?.remarks ? ` · “${result.remarks}”` : ""}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "practicals" && (
        <div className="space-y-2">
          {practicalLessons.length === 0 && <EmptyState icon={Wrench} title="No practical tasks in this course" />}
          {practicalLessons.map((l) => {
            const sub = mySubs.find((s) => s.lessonId === l._id);
            const locked = !lockOf.get(l.moduleId)?.unlocked;
            return (
              <div key={l._id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-mono text-slate-500">Day {l.dayNumber}</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{l.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{l.practicalPrompt}</p>
                  </div>
                  {sub ? (
                    <Badge
                      variant={sub.status === "approved" ? "success" : sub.status === "needs_revision" ? "destructive" : "warning"}
                    >
                      {sub.status === "approved" ? "Approved" : sub.status === "needs_revision" ? "Needs changes" : "In review"}
                    </Badge>
                  ) : (
                    <Badge variant="secondary">{locked ? "Locked" : "Not submitted"}</Badge>
                  )}
                </div>
                {sub?.adminFeedback && (
                  <p className="mt-2 rounded-xl bg-slate-100 p-2.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <span className="font-semibold">Faculty feedback:</span> {sub.adminFeedback}
                  </p>
                )}
                {!locked && (!sub || sub.status === "needs_revision") && (
                  <Link href={lessonHref(l._id)} className={cn(buttonVariants({ size: "sm", variant: "mint" }), "mt-3")}>
                    {sub ? "Resubmit" : "Open task"}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "attendance" && tracked && (
        <div className="space-y-4">
          {format === "live" && <LiveClassCard courseId={course._id} />}
          <div className="grid gap-4 sm:grid-cols-4">
            <SummaryTile icon={CalendarCheck} label="Attendance" value={attRate === null ? "—" : `${attRate}%`} detail={`${attNeed}%+ needed for certificate`} warn={attRate !== null && attRate < attNeed} />
            <SummaryTile icon={CheckCircle2} label="Present" value={String(attRecords.filter((a) => a.status === "present").length)} detail="classes" />
            <SummaryTile icon={ClipboardCheck} label="Late" value={String(attRecords.filter((a) => a.status === "late").length)} detail="counted as present" />
            <SummaryTile icon={Circle} label="Absent" value={String(attRecords.filter((a) => a.status === "absent").length)} detail="classes" />
          </div>
          <Link href={`/student/attendance?course=${course._id}`} className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300">
            Open full attendance history →
          </Link>
          {attRecords.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No classes marked yet" description="Attendance appears here after your first class." />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {attRecords.slice(0, 10).map((a) => (
                <li key={a._id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-24 shrink-0 text-xs text-slate-500">{formatDate(a.date)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs">
                    {a.dayNumber ? `Day ${a.dayNumber}` : ""} {a.topicTitle ? `· ${a.topicTitle}` : ""}
                  </span>
                  {a.source === "auto_live" && (
                    <span className="text-[10px] text-slate-500">Live · watched {a.watchedPercent ?? 0}%</span>
                  )}
                  <Badge variant={a.status === "present" ? "success" : a.status === "late" ? "warning" : "destructive"} className="capitalize">
                    {a.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "certificate" && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {cert.certificate ? "Certificate issued" : cert.eligible ? "Ready for your certificate" : "Certificate in progress"}
                </p>
                <p className="text-xs text-slate-500">
                  {cert.certificate
                    ? `${cert.certificate.certificateNo} · issued ${cert.certificate.issuedAt}`
                    : tracked
                    ? "FETA issues classroom and live certificates at the ceremony once every condition is met."
                    : "Recorded courses: get your certificate yourself once every condition is met."}
                </p>
              </div>
              <div className="flex gap-2">
                {!cert.certificate && cert.eligible && !tracked && (
                  <Button
                    onClick={async () => {
                      const res = await certificates.claimMyCertificate(course._id);
                      if (!res.ok) return toast.error(res.error.message);
                      toast.success(`Certificate ${res.data} issued!`);
                      setCertOpen(true);
                    }}
                  >
                    <Award className="h-4 w-4" /> Get certificate
                  </Button>
                )}
                <Button variant="outline" onClick={() => setCertOpen(true)}>
                  {cert.certificate ? "View certificate" : "Preview"}
                </Button>
              </div>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {cert.checks.map((c) => (
                <li key={c.key} className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  {c.met ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  )}
                  <span className="flex-1">
                    <span className="block font-semibold text-slate-900 dark:text-white">{c.label}</span>
                    <span className="text-slate-500">{c.detail}</span>
                  </span>
                  {!c.met && !cert.certificate && (
                    <Link href={whatsLeftHref(c, course._id)} className="font-semibold text-teal-700 hover:underline dark:text-teal-300">
                      Fix →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <CertificateModal
        open={certOpen}
        onOpenChange={setCertOpen}
        student={activeStudent}
        course={course}
        checks={cert.checks}
        eligible={cert.eligible}
        certificate={cert.certificate}
      />
    </div>
  );
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  detail,
  href,
  warn,
}: {
  icon: typeof Award;
  label: string;
  value: string;
  detail: string;
  href?: string;
  warn?: boolean;
}) {
  const body = (
    <>
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        <Icon className={cn("h-4 w-4", warn ? "text-amber-500" : "text-teal-600")} aria-hidden /> {label}
      </div>
      <p className={cn("mt-1 text-xl font-extrabold", warn ? "text-amber-600" : "text-slate-900 dark:text-white")}>{value}</p>
      <p className="truncate text-[11px] text-slate-500">{detail}</p>
    </>
  );
  const cls = "block rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900";
  return href ? (
    <Link href={href} className={cn(cls, "hover:border-teal-300")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function CourseDetailGuard() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const { courses, activeStudent, isStudentEnrolledInCourse, hydrated } = useLMS();
  const course = courses.find((c) => c._id === params.courseId);
  const enrolled = course ? isStudentEnrolledInCourse(activeStudent._id, course._id) : false;

  // The page is mounted (hidden) while saved data loads: decide only once the student is known.
  useEffect(() => {
    if (hydrated && course && !enrolled) router.replace(`/student/explore/${course._id}`);
  }, [hydrated, course, enrolled, router]);

  if (!hydrated) return null;

  if (!course) {
    return (
      <EmptyState
        title="Course not found"
        description="This course doesn't exist or was removed."
        action={
          <Link href="/student/courses" className={buttonVariants({ size: "sm" })}>
            Back to My Courses
          </Link>
        }
      />
    );
  }
  if (!enrolled) return <p className="p-8 text-sm text-slate-500">Opening course preview…</p>;
  return <CourseDetailContent course={course} />;
}

export default function StudentCourseDetailPage() {
  return (
    <>
      <Suspense fallback={null}>
        <CourseDetailGuard />
      </Suspense>
    </>
  );
}
