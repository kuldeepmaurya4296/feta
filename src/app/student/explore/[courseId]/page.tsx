"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Eye, Lock, PlayCircle } from "lucide-react";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { EmptyState } from "@/components/shared/EmptyState";
import { UniversalVideoPlayer } from "@/components/shared/UniversalVideoPlayer";
import { CourseHero, CourseOverview, DayPlan, TabStrip } from "@/components/student/CourseSections";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { Course, Lesson, requiresAttendance } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { cn, formatINR, plural } from "@/lib/utils";

type Tab = "overview" | "curriculum" | "preview";

/** In-panel preview of a course the student hasn't bought: details, plan and free lessons. */
function PreviewContent({ course }: { course: Course }) {
  useDocumentTitle(course.title);
  const router = useRouter();
  const { activeStudent, categories, modules, lessons, syllabi, isStudentEnrolledInCourse } = useLMS();
  const { values, setValues } = useQueryState(["tab"] as const);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receiptNo, setReceiptNo] = useState<string | null>(null);
  const owned = isStudentEnrolledInCourse(activeStudent._id, course._id);

  const syllabus = syllabi.find((s) => s.courseId === course._id);
  const courseMods = modules.filter((m) => m.courseId === course._id).sort((a, b) => a.order - b.order);
  const courseLessons = lessons
    .filter((l) => l.courseId === course._id)
    .sort((a, b) => a.dayNumber - b.dayNumber || a.order - b.order);
  // Only lessons the admin marked as free preview; everything else is paid content.
  const previews: Lesson[] = courseLessons.filter((l) => l.isFreePreview);
  const [playing, setPlaying] = useState<string>(previews[0]?._id ?? "");
  const current = previews.find((l) => l._id === playing);

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "overview", label: "Overview" },
    { value: "curriculum", label: "Curriculum", count: courseMods.length },
    { value: "preview", label: "Free preview", count: previews.length },
  ];
  const tab: Tab = tabs.some((t) => t.value === values.tab) ? (values.tab as Tab) : "overview";
  const discount = course.price > course.offerPrice ? Math.round((1 - course.offerPrice / course.price) * 100) : 0;

  return (
    <div className="space-y-6">
      <CourseHero course={course} categories={categories} backHref="/student/explore" backLabel="Explore Courses">
        <div className="rounded-2xl bg-white p-4 text-slate-900 shadow-lg sm:w-72 dark:bg-slate-900 dark:text-white">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-teal-600">{formatINR(course.offerPrice)}</span>
            {discount > 0 && (
              <>
                <span className="text-xs text-slate-400 line-through">{formatINR(course.price)}</span>
                <Badge variant="success" className="text-[10px]">
                  {discount}% OFF
                </Badge>
              </>
            )}
          </div>
          {owned ? (
            <Link href={`/student/courses/${course._id}`} className={cn(buttonVariants(), "mt-3 w-full")}>
              Open course
            </Link>
          ) : (
            <Button className="mt-3 w-full" onClick={() => setCheckoutOpen(true)}>
              {course.offerPrice === 0 ? "Enroll for free" : "Enroll & pay full fee"}
            </Button>
          )}
          <p className="mt-2 text-[11px] text-slate-500">
            {requiresAttendance(course)
              ? "Classroom/live batch. Want to pay in parts? Enrol at the FETA centre."
              : "Self-paced. Starts right after payment."}
          </p>
        </div>
      </CourseHero>

      <TabStrip tabs={tabs} value={tab} onChange={(v) => setValues({ tab: v === "overview" ? "" : v })} label="Course preview sections" />

      {tab === "overview" && <CourseOverview course={course} syllabus={syllabus} />}

      {tab === "curriculum" && (
        <div className="space-y-3">
          {courseMods.map((mod) => {
            const modLessons = courseLessons.filter((l) => l.moduleId === mod._id);
            return (
              <Card key={mod._id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-teal-600">
                        Module {mod.order} · {mod.dayRange}
                      </span>
                      <h3 className="font-bold text-slate-900 dark:text-white">{mod.title}</h3>
                      <p className="text-xs text-slate-500">{mod.description}</p>
                    </div>
                    <Badge variant="secondary">{plural(modLessons.length, "lesson")}</Badge>
                  </div>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {modLessons.map((l) => {
                      const free = previews.some((p) => p._id === l._id);
                      return (
                        <li key={l._id} className="flex items-center gap-2 px-2 py-1 text-xs">
                          {free ? (
                            <Eye className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-label="Free preview" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Locked" />
                          )}
                          <span className="w-12 shrink-0 font-mono text-[11px] text-slate-500">Day {l.dayNumber}</span>
                          {free ? (
                            <button
                              type="button"
                              className="truncate text-left font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                              onClick={() => {
                                setPlaying(l._id);
                                setValues({ tab: "preview" });
                              }}
                            >
                              {l.title}
                            </button>
                          ) : (
                            <span className="truncate text-slate-600 dark:text-slate-300">{l.title}</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <DayPlan syllabus={syllabus} moduleId={mod._id} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {tab === "preview" &&
        (current ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-8">
              <UniversalVideoPlayer url={current.videoUrl} title={current.title} thumbnailUrl={current.thumbnailUrl} />
              <div>
                <p className="text-xs font-mono text-slate-500">Day {current.dayNumber}</p>
                <h2 className="text-lg font-bold">{current.title}</h2>
                <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
                  {current.content.replace(/[#*_>`]/g, "").slice(0, 400)}
                </p>
              </div>
            </div>
            <div className="space-y-2 lg:col-span-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Free lessons</p>
              {previews.map((l) => (
                <button
                  key={l._id}
                  type="button"
                  onClick={() => setPlaying(l._id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs cursor-pointer",
                    l._id === playing
                      ? "border-teal-600 bg-teal-50 dark:bg-teal-950/40"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                  )}
                >
                  <PlayCircle className="h-4 w-4 shrink-0 text-teal-600" aria-hidden />
                  <span className="truncate font-semibold">
                    Day {l.dayNumber} · {l.title}
                  </span>
                </button>
              ))}
              <p className="pt-2 text-xs text-slate-500">
                The other {Math.max(0, courseLessons.length - previews.length)} lessons, quizzes and practicals open after you enrol.
              </p>
            </div>
          </div>
        ) : (
          <EmptyState icon={Eye} title="No free preview for this course" description="See the curriculum tab for every topic." />
        ))}

      <CheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        course={course}
        onSuccess={(rcp) => setReceiptNo(rcp)}
      />
      <CelebrationModal
        open={!!receiptNo}
        onOpenChange={(v) => !v && setReceiptNo(null)}
        title={requiresAttendance(course) ? "You're Enrolled!" : "New Course Unlocked!"}
        subtitle={
          requiresAttendance(course)
            ? "Your seat is booked. The FETA centre will call you to confirm your batch and timing."
            : "You can start the first lesson now. The rest opens as you learn."
        }
        badgeText="Purchase Complete"
        variant="unlock"
        details={[{ label: "Receipt No", value: receiptNo || "" }]}
        ctaLabel="Open the course"
        onCtaClick={() => router.push(`/student/courses/${course._id}`)}
      />
    </div>
  );
}

function PreviewGuard() {
  const params = useParams<{ courseId: string }>();
  const { courses } = useLMS();
  const course = courses.find((c) => c._id === params.courseId && c.published);
  if (!course) {
    return (
      <EmptyState
        title="Course not found"
        description="This course isn't available right now."
        action={
          <Link href="/student/explore" className={buttonVariants({ size: "sm" })}>
            Back to Explore Courses
          </Link>
        }
      />
    );
  }
  return <PreviewContent key={course._id} course={course} />;
}

export default function StudentCoursePreviewPage() {
  return (
    <>
      <Suspense fallback={null}>
        <PreviewGuard />
      </Suspense>
    </>
  );
}
