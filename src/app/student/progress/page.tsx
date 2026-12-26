"use client";

import { Suspense } from "react";
import Link from "next/link";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookOpen, CalendarCheck, CheckCircle2, Flame, Target, Trophy, Wrench } from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatCard } from "@/components/shared/StatCard";
import { TabStrip } from "@/components/student/CourseSections";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { learningStreak, requiresAttendance, toISODate } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { useServiceData } from "@/hooks/useServiceData";
import { API_GRAPHQL } from "@/lib/demo";
import { fetchMyCourse } from "@/services/graphql";
import { cn } from "@/lib/utils";

/** Rank score: 60% quiz average (best attempt per quiz) + 40% lessons completed. */
const rankScore = (quizAvg: number, progress: number) => Math.round(quizAvg * 0.6 + progress * 0.4);

function shortName(name: string) {
  const [first, ...rest] = name.split(" ");
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
}

function ProgressContent() {
  const {
    activeStudent,
    students,
    courses,
    modules,
    quizzes,
    quizAttempts,
    submissions,
    getStudentCourseIds,
    getCourseProgress,
    getStudentAttendanceRate,
    getQuizAccess,
    academy,
    activeProgress,
  } = useLMS();
  const attNeed = academy.certificateAttendancePercent;
  const { values, setValues } = useQueryState(["course"] as const);

  const myCourses = courses.filter((c) => getStudentCourseIds(activeStudent._id).includes(c._id));
  const shownId = (myCourses.find((c) => c._id === values.course) ?? myCourses[0])?._id ?? "";
  // With GraphQL on, this student's own numbers (lessons, quiz state) come from the server (`myCourse`); the
  // store's copy shows meanwhile. The leaderboard still uses the store.
  const myAttempts = quizAttempts.filter((a) => a.studentId === activeStudent._id).length;
  const serverCourse = useServiceData(
    () => (API_GRAPHQL && shownId ? fetchMyCourse(shownId) : Promise.resolve({ ok: true as const, data: null })),
    `${shownId}:${myAttempts}:${activeProgress.completedLessonIds.length}`
  ).data;
  if (myCourses.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No progress to show yet"
        description="Enrol in a course to see your scores and ranking."
        action={<Link href="/student/explore" className={buttonVariants()}>Explore Courses</Link>}
      />
    );
  }
  const course = myCourses.find((c) => c._id === values.course) ?? myCourses[0];
  const courseMods = modules.filter((m) => m.courseId === course._id).sort((a, b) => a.order - b.order);
  const courseQuizzes = quizzes.filter((q) => q.courseId === course._id && q.questions.length > 0);

  const bestOf = (studentId: string, quizId: string) =>
    quizAttempts
      .filter((a) => a.studentId === studentId && a.quizId === quizId)
      .reduce<number | null>((m, a) => Math.max(m ?? 0, a.percentage), null);
  const quizAvg = (studentId: string) => {
    const scores = courseQuizzes.map((q) => bestOf(studentId, q._id)).filter((x): x is number => x !== null);
    return scores.length ? Math.round(scores.reduce((s, x) => s + x, 0) / scores.length) : 0;
  };

  // Module-wise best score (chart + strengths)
  const moduleRows = courseMods
    .map((m) => {
      const quiz = courseQuizzes.find((q) => q.moduleId === m._id);
      if (!quiz) return null;
      const fromServer = serverCourse?.courseId === course._id ? serverCourse.modules.find((s) => s.module._id === m._id)?.quiz : undefined;
      const best = fromServer ? fromServer.best : bestOf(activeStudent._id, quiz._id);
      const attempts = fromServer ? fromServer.attemptsUsed : quizAttempts.filter((a) => a.studentId === activeStudent._id && a.quizId === quiz._id).length;
      return {
        name: `M${m.order}`,
        title: m.title,
        moduleId: m._id,
        best,
        score: best ?? 0,
        pass: fromServer?.passingScore ?? quiz.passingScore,
        attempts,
        access: fromServer
          ? { allowed: fromServer.allowed, reason: fromServer.reason, blockedBy: fromServer.blockedBy ?? undefined, passed: fromServer.passed }
          : getQuizAccess(activeStudent._id, m._id),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  // Modules can have different pass marks; one line is only right when they all match.
  const samePassMark = moduleRows.every((r) => r.pass === moduleRows[0].pass);
  const strong = moduleRows.filter((r) => r.best !== null && r.best >= 85);
  const practise = moduleRows.filter((r) => r.access.blockedBy !== "module" && !r.access.passed);

  const progress =
    serverCourse?.courseId === course._id
      ? { completedLessons: serverCourse.completedLessons, totalLessons: serverCourse.totalLessons, percentage: serverCourse.progressPercent }
      : getCourseProgress(activeStudent._id, course._id);
  const myAvg = quizAvg(activeStudent._id);
  const passed = moduleRows.filter((r) => r.access.passed).length;
  const subs = submissions.filter((s) => s.studentId === activeStudent._id && courseMods.some((m) => m._id === s.moduleId));
  const approved = subs.filter((s) => s.status === "approved").length;
  const attRate = requiresAttendance(course) ? getStudentAttendanceRate(activeStudent._id, course._id) : undefined;
  const streak = learningStreak(activeProgress.activityDates);

  // Leaderboard among everyone studying (or finished with) this course
  const board = students
    .filter(
      (s) =>
        (s.status === "active" || s.status === "completed" || s._id === activeStudent._id) &&
        getStudentCourseIds(s._id).includes(course._id)
    )
    .map((s) => {
      const avg = quizAvg(s._id);
      const pct = getCourseProgress(s._id, course._id).percentage;
      return { student: s, avg, pct, score: rankScore(avg, pct) };
    })
    .sort((a, b) => b.score - a.score || a.student.name.localeCompare(b.student.name));
  const myRank = board.findIndex((r) => r.student._id === activeStudent._id) + 1;

  // Last 28 days of activity
  const activity = new Set(activeProgress.activityDates ?? []);
  const days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (27 - i));
    return toISODate(d);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">My Progress</h1>
          <p className="text-sm text-slate-500">Scores, strengths, what to practise next, and where you stand in your course.</p>
        </div>
        {myRank > 0 && (
          <Badge variant="navy" className="px-4 py-1.5 text-sm">
            <Trophy className="h-4 w-4 text-amber-400" /> Rank #{myRank} of {board.length}
          </Badge>
        )}
      </div>

      {myCourses.length > 1 && (
        <TabStrip
          label="Course"
          value={course._id}
          onChange={(id) => setValues({ course: id })}
          tabs={myCourses.map((c) => ({ value: c._id, label: c.title }))}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard index={0} title="Lessons" value={`${progress.percentage}%`} subtitle={`${progress.completedLessons}/${progress.totalLessons} completed`} icon={CheckCircle2} accent="teal" />
        <StatCard index={1} title="Quiz average" value={`${myAvg}%`} subtitle={`${passed}/${moduleRows.length} module quizzes passed`} icon={Target} accent="emerald" />
        <StatCard index={2} title="Practicals" value={`${approved}/${subs.length}`} subtitle="approved / submitted" icon={Wrench} accent="amber" />
        {attRate !== undefined ? (
          <StatCard index={3} title="Attendance" value={attRate === null ? "—" : `${attRate}%`} subtitle={`${attNeed}%+ needed`} icon={CalendarCheck} accent="navy" />
        ) : (
          <StatCard index={3} title="Streak" value={`${streak} day${streak === 1 ? "" : "s"}`} subtitle="Days in a row with learning" icon={Flame} accent="navy" />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Module quiz scores</CardTitle>
            <p className="text-xs text-slate-500">Best attempt per module. Green is passed, amber is below the pass mark{samePassMark ? " (dashed line)" : ""}.</p>
          </CardHeader>
          <CardContent>
            {moduleRows.length === 0 ? (
              <p className="text-xs text-slate-500">This course has no module quizzes.</p>
            ) : (
              <div className="h-64" role="img" aria-label={`Quiz scores: ${moduleRows.map((r) => `${r.title} ${r.best ?? "not attempted"}`).join(", ")}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={moduleRows}>
                    <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      formatter={(v) => [`${v}%`, "Best score"]}
                      labelFormatter={(_, p) => p?.[0]?.payload?.title ?? ""}
                    />
                    {samePassMark && <ReferenceLine y={moduleRows[0].pass} stroke="#94a3b8" strokeDasharray="4 4" />}
                    <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                      {moduleRows.map((r) => (
                        <Cell key={r.moduleId} fill={r.best === null ? "#e2e8f0" : r.access.passed ? "#0d9488" : "#f59e0b"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Strengths &amp; practice</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div>
              <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Practise next</p>
              {practise.length === 0 ? (
                <p className="text-slate-500">Nothing pending — every open module quiz is passed.</p>
              ) : (
                <ul className="space-y-1.5">
                  {practise.map((r) => (
                    <li key={r.moduleId} className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 dark:border-amber-900/60 dark:bg-amber-950/20">
                      <span className="min-w-0 truncate">
                        {r.title} · {r.best === null ? "not attempted" : `best ${r.best}% (pass ${r.pass}%)`}
                      </span>
                      {r.access.allowed ? (
                        <Link href={`/student/quiz/${r.moduleId}`} className={buttonVariants({ size: "sm", variant: "mint" })}>
                          {r.attempts ? "Retry" : "Start"}
                        </Link>
                      ) : (
                        <Link
                          href={r.access.blockedBy === "attempts" ? "/student/support" : `/student/learn/${course._id}`}
                          title={r.access.reason}
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          {r.access.blockedBy === "attempts" ? "Ask trainer" : "Finish lessons"}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Strong modules (85%+)</p>
              {strong.length === 0 ? (
                <p className="text-slate-500">Score 85% or more in a module quiz to see it here.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {strong.map((r) => (
                    <Badge key={r.moduleId} variant="success">
                      {r.title} · {r.best}%
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Last 4 weeks</p>
              <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
                {days.map((d) => (
                  <span
                    key={d}
                    title={`${d}${activity.has(d) ? " · studied" : ""}`}
                    className={cn("aspect-square rounded", activity.has(d) ? "bg-teal-500" : "bg-slate-200 dark:bg-slate-800")}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-slate-500">
                {days.filter((d) => activity.has(d)).length} study days · current streak {streak}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" aria-hidden /> Leaderboard · {course.title}
          </CardTitle>
          <p className="text-xs text-slate-500">Score = 60% quiz average + 40% lessons completed. Names are shortened for privacy.</p>
        </CardHeader>
        <CardContent>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {board.slice(0, 10).map((r, i) => {
              const me = r.student._id === activeStudent._id;
              return (
                <li
                  key={r.student._id}
                  className={cn("flex items-center gap-3 px-2 py-2.5 text-sm", me && "rounded-xl bg-teal-50 dark:bg-teal-950/40")}
                >
                  <span className={cn("w-7 text-center font-extrabold", i < 3 ? "text-amber-500" : "text-slate-400")}>#{i + 1}</span>
                  <Avatar name={r.student.name} photoUrl={r.student.photoUrl} color={r.student.avatarColor} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {me ? `${shortName(r.student.name)} (you)` : shortName(r.student.name)}
                  </span>
                  <span className="hidden text-xs text-slate-500 sm:inline">Quiz {r.avg}% · Lessons {r.pct}%</span>
                  <span className="w-12 text-right font-extrabold">{r.score}</span>
                </li>
              );
            })}
          </ol>
          {myRank > 10 && (
            <p className="mt-2 text-xs text-slate-500">You are #{myRank}. Pass your next quiz to move up.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function StudentProgressPage() {
  return (
    <>
      <Suspense fallback={null}>
        <ProgressContent />
      </Suspense>
    </>
  );
}
