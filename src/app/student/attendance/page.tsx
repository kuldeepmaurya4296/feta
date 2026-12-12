"use client";

import { Suspense } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarX, CheckCircle2, Clock, PlayCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatCard } from "@/components/shared/StatCard";
import { LiveClassCard } from "@/components/student/LiveClassCard";
import { TabStrip } from "@/components/student/CourseSections";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { getCourseFormat, requiresAttendance } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { formatDate } from "@/lib/utils";

/** Attendance exists only for classroom (offline) and live courses; recorded courses have none. */
function AttendanceContent() {
  const { academy, activeStudent, attendance, batches, courses, getStudentCourseIds, getStudentAttendanceRate } = useLMS();
  const attNeed = academy.certificateAttendancePercent;
  const { values, setValues } = useQueryState(["course", "month", "status"] as const);

  const tracked = courses.filter(
    (c) => getStudentCourseIds(activeStudent._id).includes(c._id) && requiresAttendance(c)
  );

  if (tracked.length === 0) {
    return (
      <EmptyState
        icon={PlayCircle}
        title="No attendance for your courses"
        description="Your courses are recorded and self-paced, so there is no attendance. Attendance is only kept for classroom and live classes."
        action={
          <Link href="/student/courses" className={buttonVariants()}>
            Go to My Courses
          </Link>
        }
      />
    );
  }

  const course = tracked.find((c) => c._id === values.course) ?? tracked[0];
  const batch = batches.find((b) => b._id === activeStudent.batchId);
  const all = attendance
    .filter(
      (a) =>
        a.studentId === activeStudent._id &&
        (a.courseId === course._id || (!a.courseId && a.batchId === batch?._id && tracked[0]._id === course._id))
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const months = [...new Set(all.map((a) => a.date.slice(0, 7)))];
  const records = all
    .filter((a) => !values.month || a.date.startsWith(values.month))
    .filter((a) => !values.status || a.status === values.status);
  const rate = getStudentAttendanceRate(activeStudent._id, course._id);
  const countOf = (s: string) => all.filter((a) => a.status === s).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">My Attendance</h1>
          <p className="text-sm text-slate-500">{attNeed}%+ attendance is needed for the certificate.</p>
        </div>
        <Badge variant={rate === null ? "secondary" : rate >= attNeed ? "success" : "warning"} className="px-4 py-1.5 text-sm">
          {rate === null ? "No classes marked yet" : `${rate}% attendance`}
        </Badge>
      </div>

      {tracked.length > 1 && (
        <TabStrip
          label="Course"
          value={course._id}
          onChange={(id) => setValues({ course: id, month: "", status: "" })}
          tabs={tracked.map((c) => ({ value: c._id, label: c.title }))}
        />
      )}

      {getCourseFormat(course) === "live" && <LiveClassCard courseId={course._id} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard index={0} title="Attendance" value={rate === null ? "—" : `${rate}%`} subtitle={course.title} icon={CalendarCheck} accent={rate !== null && rate < attNeed ? "amber" : "teal"} />
        <StatCard index={1} title="Present" value={countOf("present")} subtitle="classes" icon={CheckCircle2} accent="emerald" />
        <StatCard index={2} title="Late" value={countOf("late")} subtitle="counted as present" icon={Clock} accent="amber" />
        <StatCard index={3} title="Absent" value={countOf("absent")} subtitle="classes" icon={CalendarX} accent="navy" />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Class log</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Select value={values.month} onChange={(e) => setValues({ month: e.target.value })} aria-label="Month" className="w-auto text-xs">
              <option value="">All months</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {new Date(`${m}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                </option>
              ))}
            </Select>
            <Select value={values.status} onChange={(e) => setValues({ status: e.target.value })} aria-label="Status" className="w-auto text-xs">
              <option value="">All statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {records.length === 0 ? (
            <p className="text-xs text-slate-500">{all.length ? "No classes match these filters." : "No attendance marked yet."}</p>
          ) : (
            records.map((r) => (
              <div
                key={r._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800"
              >
                <div className="min-w-0">
                  <span className="font-semibold">{formatDate(r.date)}</span>
                  {(r.dayNumber || r.topicTitle) && (
                    <p className="truncate text-xs text-slate-500">
                      {r.dayNumber ? `Day ${r.dayNumber}` : ""}
                      {r.dayNumber && r.topicTitle ? " · " : ""}
                      {r.topicTitle}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[11px] text-slate-500">
                    {r.source === "auto_live" ? `Live · watched ${r.watchedPercent ?? 0}%` : "Marked in class"}
                  </span>
                  <Badge variant={r.status === "present" ? "success" : r.status === "late" ? "warning" : "destructive"} className="uppercase">
                    {r.status}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function StudentAttendancePage() {
  return (
    <AppShell portal="student">
      <Suspense fallback={null}>
        <AttendanceContent />
      </Suspense>
    </AppShell>
  );
}
