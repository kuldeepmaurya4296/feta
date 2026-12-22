"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Flame,
  Megaphone,
  PlayCircle,
  Video,
} from "lucide-react";
import { CourseCard, FormatBadge } from "@/components/shared/CourseCard";
import { StatCard } from "@/components/shared/StatCard";
import { LiveClassCard } from "@/components/student/LiveClassCard";
import { TodayPlan } from "@/components/student/TodayPlan";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { formatDate, formatINR, safeUrl } from "@/lib/utils";
import { recommendCourses } from "@/lib/studentSelectors";
import {
  getBatchDayNumber,
  getCourseFormat,
  isBatchClassDay,
  learningStreak,
  requiresAttendance,
  toISODate,
} from "@/data";

export default function StudentHomePage() {
  const {
    activeStudent,
    batches,
    courses,
    categories,
    levels,
    lessons,
    announcements,
    assessments,
    assessmentResults,
    guestLectures,
    syllabi,
    getStudentCourseIds,
    getCourseProgress,
    getStudentAttendanceRate,
    getStudentFeeSummary,
    getStudentCertificates,
    studentHasAttendance,
    getCurriculumDay,
    academy,
    activeProgress,
    getStudentBatch,
    getStudentBatchIds,
  } = useLMS();
  const attNeed = academy.certificateAttendancePercent;

  const myCourseIds = getStudentCourseIds(activeStudent._id);
  const myCourses = courses.filter((c) => myCourseIds.includes(c._id));
  const progressOf = (id: string) => getCourseProgress(activeStudent._id, id);
  const hasAttendance = studentHasAttendance(activeStudent._id);
  const attRate = getStudentAttendanceRate(activeStudent._id);
  const { paidFee: paid, pendingDue: pending } = getStudentFeeSummary(activeStudent._id);
  const certificates = getStudentCertificates(activeStudent._id);
  const streak = learningStreak(activeProgress.activityDates);

  // Focus course: the classroom/live course first (it has a timetable), else the unfinished one.
  const primary =
    myCourses.find((c) => requiresAttendance(c) && progressOf(c._id).percentage < 100) ??
    myCourses.find((c) => progressOf(c._id).percentage < 100) ??
    myCourses[0];
  const primaryProgress = primary ? progressOf(primary._id) : undefined;
  const totalDone = myCourses.reduce((s, c) => s + progressOf(c._id).completedLessons, 0);
  const totalLessons = myCourses.reduce((s, c) => s + progressOf(c._id).totalLessons, 0);

  const scheduled = primary && requiresAttendance(primary) ? primary : undefined;
  // The batch only sets the timetable when it teaches this course.
  const batch = batches.find(
    (b) => b._id === getStudentBatch(activeStudent._id, scheduled?._id)?._id
  );
  const syllabus = scheduled ? syllabi.find((s) => s.courseId === scheduled._id) : undefined;
  const classDay = batch && syllabus ? getBatchDayNumber(batch, syllabus.totalDays) : null;
  const classToday = Boolean(batch && isBatchClassDay(batch));
  const todayTopic = scheduled && classDay ? getCurriculumDay(scheduled._id, classDay) : undefined;

  // Recorded courses: resume the unfinished lesson touched most recently.
  const recordedIds = new Set(myCourses.filter((c) => getCourseFormat(c) === "recorded").map((c) => c._id));
  const lastWatched = Object.entries(activeProgress.lessonProgress ?? {})
    .map(([lessonId, p]) => ({ lesson: lessons.find((l) => l._id === lessonId), p }))
    .filter((x) => x.lesson && recordedIds.has(x.lesson.courseId) && !activeProgress.completedLessonIds.includes(x.lesson._id))
    .sort((a, b) => b.p.updatedAt.localeCompare(a.p.updatedAt))[0];
  const continueCourse = lastWatched?.lesson ? courses.find((c) => c._id === lastWatched.lesson!.courseId) : undefined;

  // Still ahead of this student: assessments not graded yet, and guest lectures of their own batch.
  const upcomingAssessments = scheduled
    ? assessments.filter(
        (a) =>
          a.courseId === scheduled._id &&
          a.dayNumber >= (classDay ?? 1) &&
          !assessmentResults.some((r) => r.assessmentId === a._id && r.studentId === activeStudent._id)
      )
    : [];
  const today = toISODate(new Date());
  const upcomingLectures = scheduled
    ? guestLectures
        .filter((g) => g.courseId === scheduled._id && getStudentBatchIds(activeStudent._id).includes(g.batchId) && g.scheduledDate >= today)
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
        .slice(0, 2)
    : [];

  const liveCourses = myCourses.filter((c) => getCourseFormat(c) === "live");
  const topPick = recommendCourses({
    courses,
    categories,
    levels,
    ownedCourseIds: myCourseIds,
    completedCourseIds: myCourses.filter((c) => progressOf(c._id).percentage === 100).map((c) => c._id),
    limit: 1,
  })[0];

  const batchNotices = announcements.filter((a) => a.batchId === "all" || getStudentBatchIds(activeStudent._id).includes(a.batchId));
  const noticeLink = (type: string) =>
    primary
      ? type === "assignment"
        ? `/student/courses/${primary._id}?tab=practicals`
        : type === "assessment"
        ? `/student/courses/${primary._id}?tab=quizzes`
        : undefined
      : undefined;

  return (
    <>
      <div className="space-y-6">
        {pending > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm dark:border-amber-900/60 dark:bg-amber-950/30">
            <span className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4" aria-hidden /> {formatINR(pending)} fee is due.
            </span>
            <Link href="/student/fees" className={buttonVariants({ size: "sm" })}>
              Pay now
            </Link>
          </div>
        )}

        {/* Welcome */}
        <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-teal-900 p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <span className="rounded-full bg-teal-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-300">
                {scheduled ? batch?.name ?? "Batch not assigned yet" : primary ? "Self-paced learner" : "Welcome to FETA"}
              </span>
              <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Welcome back, {activeStudent.name}!</h1>
              <p className="mt-1 text-xs font-mono text-slate-300">
                Roll No: {activeStudent.rollNo}
                {scheduled && batch?.timing ? ` · ${batch.timing}` : ""}
              </p>
              {scheduled && !batch && (
                <p className="mt-2 text-sm text-teal-100">
                  The FETA centre will call you to confirm your batch and timing for {scheduled.title}.
                </p>
              )}
              {scheduled && syllabus && batch && (
                <p className="mt-2 text-sm text-teal-100">
                  {classDay === null
                    ? `Batch starts on ${formatDate(batch.startDate)} · Day 1: ${getCurriculumDay(scheduled._id, 1)?.title ?? ""}`
                    : `${classToday ? "Today in class" : "No class today"} · Day ${classDay} of ${syllabus.totalDays}${todayTopic ? `: ${todayTopic.title}` : ""}`}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/student/certificates"
                className={`${buttonVariants({ variant: "outline" })} border-teal-400/40 bg-white/10 text-white hover:bg-white/20`}
              >
                <Award className="h-4 w-4 text-teal-300" />
                Certificates{certificates.length ? ` (${certificates.length})` : ""}
              </Link>
              {primary && (
                <Link href={`/student/courses/${primary._id}`} className={buttonVariants({ size: "lg" })}>
                  <PlayCircle className="h-4 w-4" /> Continue Learning
                </Link>
              )}
            </div>
          </div>

          {primary && primaryProgress && (
            <div className="mt-6">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                <span className="text-teal-200">{primary.title}</span>
                <span>{primaryProgress.percentage}% completed</span>
              </div>
              <Progress value={primaryProgress.percentage} className="bg-slate-800" />
            </div>
          )}
        </div>

        {/* KPIs — attendance only for classroom/live learners, streak for recorded-only */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {hasAttendance ? (
            <StatCard
              index={0}
              title="My Attendance"
              value={attRate === null ? "—" : `${attRate}%`}
              subtitle={attRate === null ? "Starts on day one" : attRate >= attNeed ? `On track (${attNeed}%+ needed)` : `Need ${attNeed}%+`}
              icon={CalendarCheck}
              accent="teal"
            />
          ) : (
            <StatCard
              index={0}
              title="Learning Streak"
              value={`${streak} day${streak === 1 ? "" : "s"}`}
              subtitle={streak > 0 ? "Keep it going today" : "Watch a lesson to start"}
              icon={Flame}
              accent="amber"
            />
          )}
          <StatCard index={1} title="My Courses" value={myCourses.length} subtitle={`${certificates.length} certificate${certificates.length === 1 ? "" : "s"} earned`} icon={BookOpen} accent="emerald" />
          <StatCard
            index={2}
            title="Fee Balance"
            value={pending === 0 ? "Cleared" : formatINR(pending)}
            subtitle={`Paid: ${formatINR(paid)}`}
            icon={CreditCard}
            accent={pending === 0 ? "emerald" : "amber"}
          />
          <StatCard index={3} title="Lessons Done" value={`${totalDone}/${totalLessons}`} subtitle="Across all courses" icon={Award} accent="navy" />
        </div>

        {liveCourses.map((c) => (
          <LiveClassCard key={c._id} courseId={c._id} />
        ))}

        <TodayPlan
          courses={myCourses.filter((c) => progressOf(c._id).percentage < 100)}
          classCourse={scheduled && getCourseFormat(scheduled) === "offline" ? scheduled : undefined}
          classDay={classToday ? classDay : null}
        />

        {lastWatched?.lesson && continueCourse && (
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                  <Video className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Continue watching</p>
                  <p className="truncate font-bold text-slate-900 dark:text-white">
                    Day {lastWatched.lesson.dayNumber} · {lastWatched.lesson.title}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {continueCourse.title}
                    {lastWatched.p.watchedPercent > 0 && ` · ${lastWatched.p.watchedPercent}% watched`}
                  </p>
                </div>
              </div>
              <Link
                href={`/student/learn/${continueCourse._id}?lesson=${lastWatched.lesson._id}`}
                className={buttonVariants()}
              >
                <PlayCircle className="h-4 w-4" /> Resume
              </Link>
            </CardContent>
          </Card>
        )}

        {scheduled && syllabus && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>This Week&apos;s Schedule</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {(() => {
                  const start = classDay ?? 1;
                  const weekDays = syllabus.days
                    .filter((d) => (d.dayEnd ?? d.day) >= start && d.day <= start + 6)
                    .slice(0, 5);
                  if (weekDays.length === 0) {
                    return <p className="text-xs text-slate-500">No sessions scheduled this week.</p>;
                  }
                  return weekDays.map((d) => (
                    <div
                      key={d.day}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900 dark:text-white">
                          Day {d.day}
                          {d.dayEnd && d.dayEnd !== d.day ? `–${d.dayEnd}` : ""}: {d.title}
                        </p>
                        <p className="truncate text-slate-500">{d.summary}</p>
                      </div>
                      <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                        {d.label || d.kind}
                      </Badge>
                    </div>
                  ));
                })()}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Upcoming Assessments &amp; Guest Sessions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {upcomingAssessments.map((a) => (
                    <Link
                      key={a._id}
                      href={`/student/courses/${scheduled._id}?tab=quizzes`}
                      className="block rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 text-xs hover:border-amber-300 dark:border-amber-900/50 dark:bg-amber-950/20"
                    >
                      <p className="font-bold text-slate-900 dark:text-white">{a.title}</p>
                      <p className="text-slate-500">
                        Day {a.dayNumber} · Passing: {a.passingScore}%
                      </p>
                    </Link>
                  ))}
                {upcomingLectures.map((g) => (
                    <div key={g._id} className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3 text-xs dark:border-teal-900/50 dark:bg-teal-950/20">
                      <p className="font-bold text-slate-900 dark:text-white">Guest Lecture: {g.title}</p>
                      <p className="text-slate-500">
                        Day {g.dayNumber} · {g.speakerName} ({formatDate(g.scheduledDate)})
                      </p>
                    </div>
                  ))}
                {upcomingAssessments.length === 0 && upcomingLectures.length === 0 && (
                    <p className="text-xs text-slate-500">No upcoming special sessions.</p>
                  )}
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>My Courses</CardTitle>
              <Link href="/student/courses" className={buttonVariants({ variant: "outline", size: "sm" })}>
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {myCourses.length === 0 && (
                <p className="text-xs text-slate-500">
                  No courses yet.{" "}
                  <Link href="/student/explore" className="font-semibold text-teal-700 hover:underline">
                    Explore Courses
                  </Link>
                </p>
              )}
              {myCourses.map((course) => {
                const p = progressOf(course._id);
                return (
                  <Link
                    key={course._id}
                    href={`/student/courses/${course._id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 hover:border-teal-300 dark:border-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <FormatBadge format={getCourseFormat(course)} />
                      <h3 className="mt-1.5 font-bold text-slate-900 dark:text-white">{course.title}</h3>
                      <div className="mt-2 flex items-center gap-2">
                        <Progress value={p.percentage} className="h-1.5 max-w-[200px]" />
                        <span className="text-xs text-slate-500">{p.percentage}%</span>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden />
                  </Link>
                );
              })}
            </CardContent>
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-teal-600" /> Notices
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {batchNotices.length === 0 && <p className="text-xs text-slate-500">No notices right now.</p>}
                {batchNotices.map((n) => {
                  const href = noticeLink(n.type);
                  return (
                    <div key={n._id} className="rounded-2xl border border-teal-200/70 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/30">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                      {n.liveLink && safeUrl(n.liveLink, { allowRelative: true }) && (
                        <a
                          href={safeUrl(n.liveLink, { allowRelative: true })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
                        >
                          <Video className="h-3.5 w-3.5" /> Join Live Class
                        </a>
                      )}
                      {href && (
                        <Link href={href} className="mt-2 inline-block text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300">
                          Open →
                        </Link>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {topPick && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Recommended next</p>
                <CourseCard
                  course={topPick.course}
                  categories={categories}
                  href={`/student/explore/${topPick.course._id}`}
                  reason={topPick.reason}
                  showPrice
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
