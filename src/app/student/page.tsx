"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Megaphone,
  PlayCircle,
  Video,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CertificateModal } from "@/components/shared/CertificateModal";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { formatINR } from "@/lib/utils";
import { getBatchDayNumber, getCurriculumDay, getSyllabus } from "@/data/lookup";

export default function StudentDashboardPage() {
  const {
    activeStudent,
    batches,
    courses,
    announcements,
    assessments,
    guestLectures,
    getStudentCourseIds,
    getCourseProgress,
    getStudentAttendanceRate,
    getStudentFeeSummary,
    getCertificateStatus,
  } = useLMS();

  const batch = batches.find((b) => b._id === activeStudent.batchId);
  const attRate = getStudentAttendanceRate(activeStudent._id);
  const { paidFee: paid, pendingDue: pending } = getStudentFeeSummary(activeStudent._id);

  const myCourseIds = getStudentCourseIds(activeStudent._id);
  const myCourses = courses.filter((c) => myCourseIds.includes(c._id));

  const primaryCourseId = myCourses[0]?._id || "course_03_expert";
  const {
    completedLessons: completedCount,
    totalLessons,
    percentage: progressPct,
  } = getCourseProgress(activeStudent._id, primaryCourseId);

  const batchNotices = announcements.filter(
    (a) => a.batchId === "all" || a.batchId === activeStudent.batchId
  );
  const [certOpen, setCertOpen] = useState(false);
  const certificate = getCertificateStatus(activeStudent._id);
  // Today's topic from the official day-by-day syllabus, based on the batch start date.
  const syllabus = getSyllabus(primaryCourseId);
  const classDay = batch && syllabus ? getBatchDayNumber(batch, syllabus.totalDays) : null;
  const todayTopic = classDay ? getCurriculumDay(primaryCourseId, classDay) : undefined;

  return (
    <AppShell portal="student">
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-teal-900 p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <span className="rounded-full bg-teal-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-300">
                {batch?.name || "FETA Classroom Batch"}
              </span>
              <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">
                Welcome back, {activeStudent.name}!
              </h1>
              <p className="mt-1 text-xs font-mono text-slate-300">
                Roll No: {activeStudent.rollNo} · {batch?.timing}
              </p>
              {syllabus && batch && (
                <p className="mt-2 text-sm text-teal-100">
                  {classDay === null
                    ? `Batch starts on ${batch.startDate} · Day 1: ${getCurriculumDay(primaryCourseId, 1)?.title ?? ""}`
                    : `Today in class · Day ${classDay} of ${syllabus.totalDays}${todayTopic ? `: ${todayTopic.title}` : ""}`}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/student/support"
                className={`${buttonVariants({ variant: "outline" })} border-teal-400/40 bg-white/10 text-white hover:bg-white/20`}
              >
                Support &amp; Doubts
              </Link>
              <Button variant="outline" className="border-teal-400/40 bg-white/10 text-white hover:bg-white/20" onClick={() => setCertOpen(true)}>
                <Award className="h-4 w-4 text-teal-300" />
                {certificate.eligible ? "View Certificate" : `Certificate (${certificate.metCount}/4)`}
              </Button>
              <Link
                href={`/student/learn/${primaryCourseId}`}
                className={buttonVariants({ size: "lg" })}
              >
                <PlayCircle className="h-4 w-4" /> Continue Learning
              </Link>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
              <span className="text-teal-200">{myCourses[0]?.title || "Program"} Progress</span>
              <span>{progressPct}% Completed</span>
            </div>
            <Progress value={progressPct} className="bg-slate-800" />
          </div>
        </div>

        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            index={0}
            title="My Attendance"
            value={attRate === null ? "—" : `${attRate}%`}
            subtitle={
              attRate === null ? "Starts on day one" : attRate >= 75 ? "On track (75%+ needed)" : "Need 75%+"
            }
            icon={CalendarCheck}
            accent="teal"
          />
          <StatCard
            index={1}
            title="Enrolled Courses"
            value={myCourses.length}
            subtitle="Active learning tracks"
            icon={BookOpen}
            accent="emerald"
          />
          <StatCard
            index={2}
            title="Fee Balance"
            value={pending === 0 ? "Cleared" : formatINR(pending)}
            subtitle={`Paid: ${formatINR(paid)}`}
            icon={CreditCard}
            accent={pending === 0 ? "emerald" : "amber"}
          />
          <StatCard
            index={3}
            title="Lessons Done"
            value={`${completedCount}/${totalLessons}`}
            subtitle="Keep unlocking modules"
            icon={Award}
            accent="navy"
          />
        </div>

        {syllabus && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>This Week&apos;s Schedule</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {syllabus.days
                  .filter((d) => {
                    const start = classDay ?? 1;
                    return (d.dayEnd ?? d.day) >= start && d.day <= start + 6;
                  })
                  .slice(0, 5)
                  .map((d) => (
                    <div
                      key={d.day}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          Day {d.day}{d.dayEnd && d.dayEnd !== d.day ? `–${d.dayEnd}` : ""}: {d.title}
                        </p>
                        <p className="text-slate-500 truncate">{d.summary}</p>
                      </div>
                      <Badge variant="secondary" className="shrink-0 uppercase text-[10px]">
                        {d.label || d.kind}
                      </Badge>
                    </div>
                  ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Upcoming Assessments &amp; Guest Sessions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {assessments
                  .filter((a) => a.courseId === primaryCourseId)
                  .map((a) => (
                    <div key={a._id} className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/20">
                      <p className="font-bold text-slate-900 dark:text-white">{a.title}</p>
                      <p className="text-slate-500">Day {a.dayNumber} · Passing: {a.passingScore}%</p>
                    </div>
                  ))}
                {guestLectures
                  .filter((g) => g.courseId === primaryCourseId)
                  .slice(0, 2)
                  .map((g) => (
                    <div key={g._id} className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3 text-xs dark:border-teal-900/50 dark:bg-teal-950/20">
                      <p className="font-bold text-slate-900 dark:text-white">Guest Lecture: {g.title}</p>
                      <p className="text-slate-500">Day {g.dayNumber} · {g.speakerName} ({g.scheduledDate})</p>
                    </div>
                  ))}
                {assessments.filter((a) => a.courseId === primaryCourseId).length === 0 &&
                  guestLectures.filter((g) => g.courseId === primaryCourseId).length === 0 && (
                    <p className="text-xs text-slate-500">No upcoming special sessions.</p>
                  )}
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Enrolled Courses Quick List */}
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>My Enrolled Courses</CardTitle>
              <Link
                href="/student/explore"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Explore More <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {myCourses.map((course) => (
                <div
                  key={course._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div>
                    <Badge>{course.category}</Badge>
                    <h3 className="mt-1.5 font-bold text-slate-900 dark:text-white">
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-500">{course.duration}</p>
                  </div>
                  <Link
                    href={`/student/learn/${course._id}`}
                    className={buttonVariants({ size: "sm" })}
                  >
                    Open Player <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Announcements & Live Class */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-teal-600" /> Batch Notices & Live Class
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {batchNotices.map((n) => (
                <div
                  key={n._id}
                  className="rounded-2xl border border-teal-200/70 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/30"
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {n.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>
                  {n.liveLink && (
                    <a
                      href={n.liveLink}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Video className="h-3.5 w-3.5" /> Join Live Class
                    </a>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
      <CertificateModal
        open={certOpen}
        onOpenChange={setCertOpen}
        student={activeStudent}
        course={myCourses.find((c) => c.deliveryMode === "offline") || myCourses[0]}
        checks={certificate.checks}
        eligible={certificate.eligible}
      />
    </AppShell>
  );
}
