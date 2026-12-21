"use client";

import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Gauge,
  PlayCircle,
  SearchX,
  Timer,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CourseCard } from "@/components/shared/CourseCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { StatCard } from "@/components/shared/StatCard";
import { buttonVariants } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { requiresAttendance } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { FORMAT_OPTIONS, categoriesWithCounts, levelNames, matchesCourseFilters } from "@/lib/courseFilters";
import { recommendCourses } from "@/lib/studentSelectors";
import { cn } from "@/lib/utils";

type CourseStatus = "not_started" | "in_progress" | "completed";

const STATUS_TABS: { value: "" | CourseStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "in_progress", label: "In progress" },
  { value: "not_started", label: "Not started" },
  { value: "completed", label: "Completed" },
];

const STATUS_BADGE: Record<CourseStatus, { label: string; variant: "secondary" | "warning" | "success" }> = {
  not_started: { label: "Not started", variant: "secondary" },
  in_progress: { label: "In progress", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
};

const FILTER_KEYS = ["q", "cat", "format", "level", "status", "sort"] as const;

function MyCoursesContent() {
  const {
    activeStudent,
    courses,
    categories,
    levels,
    lessons,
    enrollments,
    getStudentCourseIds,
    getCourseProgress,
    getStudentAttendanceRate,
    getStudentCertificates,
    studentHasAttendance,
    isModuleUnlockedForStudent,
    academy,
  } = useLMS();
  const attNeed = academy.certificateAttendancePercent;
  const { values, setValues, clear } = useQueryState(FILTER_KEYS);

  const myCourseIds = getStudentCourseIds(activeStudent._id);
  const certificates = getStudentCertificates(activeStudent._id);

  // One row per owned course with everything the cards and analytics need.
  const rows = courses
        .filter((c) => myCourseIds.includes(c._id))
        .map((course) => {
          const progress = getCourseProgress(activeStudent._id, course._id);
          const certified = certificates.some((c) => c.courseId === course._id);
          const status: CourseStatus =
            certified || (progress.totalLessons > 0 && progress.percentage === 100)
              ? "completed"
              : progress.completedLessons > 0
              ? "in_progress"
              : "not_started";
          const nextLesson = lessons
            .filter(
              (l) =>
                l.courseId === course._id &&
                !activeStudent.completedLessonIds.includes(l._id) &&
                isModuleUnlockedForStudent(l.moduleId, activeStudent._id).unlocked
            )
            .sort((a, b) => a.dayNumber - b.dayNumber || a.order - b.order)[0];
          const enrolledAt =
            enrollments.find((e) => e.studentId === activeStudent._id && e.courseId === course._id)?.enrolledAt ??
            activeStudent.joinedAt;
          const attendance = requiresAttendance(course)
            ? getStudentAttendanceRate(activeStudent._id, course._id)
            : undefined;
          return { course, progress, status, nextLesson, enrolledAt, attendance };
        });

  const filtered = rows
    .filter((r) => matchesCourseFilters(r.course, categories, values))
    .filter((r) => !values.status || r.status === values.status)
    .sort((a, b) => {
      if (values.sort === "progress") return b.progress.percentage - a.progress.percentage;
      if (values.sort === "title") return a.course.title.localeCompare(b.course.title);
      return b.enrolledAt.localeCompare(a.enrolledAt); // recently enrolled first
    });

  // Analytics strip
  const totalLessons = rows.reduce((s, r) => s + r.progress.totalLessons, 0);
  const doneLessons = rows.reduce((s, r) => s + r.progress.completedLessons, 0);
  const avgProgress = rows.length
    ? Math.round(rows.reduce((s, r) => s + r.progress.percentage, 0) / rows.length)
    : 0;
  const count = (s: CourseStatus) => rows.filter((r) => r.status === s).length;
  const showAttendance = studentHasAttendance(activeStudent._id);
  const overallAttendance = getStudentAttendanceRate(activeStudent._id);

  const recommendations = recommendCourses({
    courses,
    categories,
    levels,
    ownedCourseIds: myCourseIds,
    completedCourseIds: rows.filter((r) => r.status === "completed").map((r) => r.course._id),
    limit: 3,
  });

  const ownedCourses = rows.map((r) => r.course);
  const categoryOptions = categoriesWithCounts(categories, ownedCourses).map(({ category }) => ({
    value: category._id,
    label: category.name,
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">My Courses</h1>
          <p className="text-sm text-slate-500">Your learning at a glance. Open a course for its full learning path.</p>
        </div>
        <Link href="/student/explore" className={buttonVariants({ variant: "outline" })}>
          <Compass className="h-4 w-4" /> Explore Courses
        </Link>
      </div>

      {/* Analytics */}
      <div className={cn("grid gap-4 sm:grid-cols-2", showAttendance ? "lg:grid-cols-5" : "lg:grid-cols-4")}>
        <StatCard
          index={0}
          title="Enrolled"
          value={rows.length}
          subtitle={`${count("in_progress")} in progress · ${count("not_started")} not started`}
          icon={BookOpen}
          accent="teal"
        />
        <StatCard
          index={1}
          title="Completed"
          value={count("completed")}
          subtitle={`${certificates.length} certificate${certificates.length === 1 ? "" : "s"} earned`}
          icon={Award}
          accent="emerald"
        />
        <StatCard
          index={2}
          title="Lessons Done"
          value={`${doneLessons}/${totalLessons}`}
          subtitle="Across all courses"
          icon={CheckCircle2}
          accent="navy"
        />
        <StatCard
          index={3}
          title="Average Progress"
          value={`${avgProgress}%`}
          subtitle="Mean of your courses"
          icon={Gauge}
          accent="amber"
        />
        {showAttendance && (
          <StatCard
            index={4}
            title="Attendance"
            value={overallAttendance === null ? "—" : `${overallAttendance}%`}
            subtitle={`Classroom & live classes (${attNeed}%+ needed)`}
            icon={CalendarCheck}
            accent={overallAttendance !== null && overallAttendance < attNeed ? "amber" : "teal"}
          />
        )}
      </div>

      {/* Status tabs + filters */}
      <section className="space-y-4" aria-label="My enrolled courses">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Course status">
          {STATUS_TABS.map((t) => {
            const selected = values.status === t.value;
            const n = t.value ? count(t.value) : rows.length;
            return (
              <button
                key={t.label}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setValues({ status: t.value })}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer",
                  selected
                    ? "bg-teal-600 text-white"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                )}
              >
                {t.label} ({n})
              </button>
            );
          })}
        </div>

        <FilterBar
          search={values.q}
          onSearch={(q) => setValues({ q })}
          placeholder="Search my courses"
          values={values}
          onChange={(key, value) => setValues({ [key]: value })}
          onClear={clear}
          resultLabel={`${filtered.length} of ${rows.length} courses`}
          selects={[
            { key: "cat", label: "Category", options: categoryOptions },
            { key: "format", label: "Format", options: FORMAT_OPTIONS },
            { key: "level", label: "Level", options: levelNames(levels).map((l) => ({ value: l, label: l })) },
            {
              key: "sort",
              label: "Sort",
              options: [
                { value: "progress", label: "Most progress" },
                { value: "title", label: "Title A–Z" },
              ],
            },
          ]}
        />

        {rows.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="You haven't enrolled in a course yet"
            description="Pick a course below or browse the full catalogue."
            action={
              <Link href="/student/explore" className={buttonVariants()}>
                Explore Courses
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No courses match these filters"
            action={
              <button type="button" onClick={clear} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map(({ course, progress, status, nextLesson, attendance }) => (
              <CourseCard
                key={course._id}
                course={course}
                categories={categories}
                href={`/student/courses/${course._id}`}
                progress={progress.percentage}
                statusLabel={STATUS_BADGE[status].label}
                statusVariant={STATUS_BADGE[status].variant}
                meta={
                  <div className="space-y-0.5">
                    <p>
                      {progress.completedLessons}/{progress.totalLessons} lessons
                      {attendance !== undefined && ` · Attendance ${attendance === null ? "—" : `${attendance}%`}`}
                    </p>
                    {nextLesson && status !== "completed" && (
                      <p className="truncate">
                        Next: Day {nextLesson.dayNumber} · {nextLesson.title}
                      </p>
                    )}
                  </div>
                }
                actions={
                  <>
                    <Link
                      href={`/student/courses/${course._id}`}
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
                    >
                      Details
                    </Link>
                    <Link
                      href={
                        nextLesson
                          ? `/student/learn/${course._id}?lesson=${nextLesson._id}`
                          : `/student/learn/${course._id}`
                      }
                      className={cn(buttonVariants({ size: "sm" }), "flex-1")}
                    >
                      {status === "completed" ? (
                        "Revise"
                      ) : status === "not_started" ? (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" /> Start
                        </>
                      ) : (
                        <>
                          <Timer className="h-3.5 w-3.5" /> Continue
                        </>
                      )}
                    </Link>
                  </>
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* Recommended */}
      <section className="space-y-4 border-t border-slate-200 pt-8 dark:border-slate-800" aria-label="Recommended courses">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">Recommended for you</h2>
            <p className="text-xs text-slate-500">Based on the courses you are taking.</p>
          </div>
          <Link href="/student/explore" className={buttonVariants({ variant: "mint", size: "sm" })}>
            View all courses <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {recommendations.length === 0 ? (
          <EmptyState
            icon={Award}
            title="You own every course we offer"
            description="New FETA courses will show up here."
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recommendations.map(({ course, reason }) => (
              <CourseCard
                key={course._id}
                course={course}
                categories={categories}
                href={`/student/explore/${course._id}`}
                reason={reason}
                showPrice
                actions={
                  <Link
                    href={`/student/explore/${course._id}`}
                    className={cn(buttonVariants({ size: "sm" }), "flex-1")}
                  >
                    View course <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function StudentMyCoursesPage() {
  return (
    <AppShell portal="student">
      <Suspense fallback={null}>
        <MyCoursesContent />
      </Suspense>
    </AppShell>
  );
}
