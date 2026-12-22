"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { notFound, useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, FileDown, Lock, PlayCircle } from "lucide-react";
import { useLMS } from "@/context/LMSContext";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { UniversalVideoPlayer } from "@/components/shared/UniversalVideoPlayer";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { TrainersRow } from "@/components/shared/TrainersRow";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatINR, safeUrl } from "@/lib/utils";
import { UnlockRule, formatDayRange, isOfflineCourse } from "@/data";
import { useCategoryName } from "@/hooks/useCategoryName";

const UNLOCK_LABEL: Record<UnlockRule, string> = {
  open: "Open Access",
  quiz_gated: "Opens after the previous quiz",
  completion_gated: "Opens after the previous module",
  manual_locked: "Opened by your trainer",
};

function CourseDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    courses,
    modules,
    lessons,
    isStudentEnrolledInCourse,
    activeStudent,
    role,
    hydrated,
    getSyllabus,
    getModuleCurriculum,
    coupons,
    checkCoupon,
  } = useLMS();
  const categoryOf = useCategoryName();

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);

  const found = courses.find((c) => c._id === params.id || c.slug === params.id);
  const suggestedCoupon = found ? coupons.find((c) => checkCoupon(c.code, found._id).ok) : undefined;
  // Courses added in Course Studio live in saved browser data: wait for it before giving up.
  if (!found && !hydrated) {
    return (
      <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950" aria-busy="true">
        <PublicNavbar />
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
          <div className="h-8 w-64 rounded-xl bg-slate-200/80 animate-pulse motion-reduce:animate-none dark:bg-slate-800" />
          <div className="h-48 w-full rounded-2xl bg-slate-200/60 animate-pulse motion-reduce:animate-none dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }
  if (!found) notFound();
  const course = found;
  const courseModules = modules
    .filter((m) => m.courseId === course._id)
    .sort((a, b) => a.order - b.order);
  const courseLessons = lessons.filter((l) => l.courseId === course._id && l.status !== "draft");
  const previewLesson = courseLessons.find((l) => l.isFreePreview && l.videoUrl);
  const isEnrolled = role === "student" && isStudentEnrolledInCourse(activeStudent._id, course._id);
  const syllabus = getSyllabus(course._id);


  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <Link
            href="/courses"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="h-4 w-4" /> All Courses
          </Link>
        </div>
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-8">
            <div>
              <Badge>{categoryOf(course)} · {course.duration}</Badge>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                {course.title}
              </h1>
              <p className="mt-3 text-slate-600 dark:text-slate-300">
                {course.subtitle}
              </p>
              {course.showSplitOnPage !== false && (
                <div className="mt-4 max-w-md">
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden>
                    <div className="bg-teal-600" style={{ width: `${course.methodologySplit.theory}%` }} />
                    <div className="bg-amber-500" style={{ width: `${course.methodologySplit.practical}%` }} />
                    <div className="bg-cyan-500" style={{ width: `${course.methodologySplit.live}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Theory {course.methodologySplit.theory}% · Practical {course.methodologySplit.practical}%
                    {course.methodologySplit.live > 0 && ` · Live ${course.methodologySplit.live}%`}
                  </p>
                </div>
              )}
              <div className="mt-5">
                <TrainersRow course={course} title="Your trainers" />
              </div>
            </div>

            {previewLesson && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-600">
                    <PlayCircle className="h-4 w-4" /> Free Preview Lesson
                  </span>
                  <Badge variant="secondary">{previewLesson.durationMinutes} min</Badge>
                </div>
                <UniversalVideoPlayer
                  url={previewLesson.videoUrl}
                  title={previewLesson.title}
                />
              </div>
            )}

            <div className="space-y-4">
              <h2 className="text-xl font-extrabold">Course Syllabus & Unlock Flow</h2>
              {courseModules.map((mod) => {
                const modLessons = courseLessons
                  .filter((l) => l.moduleId === mod._id)
                  .sort((a, b) => a.order - b.order);
                return (
                  <div
                    key={mod._id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-teal-600">{mod.dayRange}</span>
                        <h3 className="font-bold text-slate-900 dark:text-white">
                          {mod.title}
                        </h3>
                      </div>
                      <Badge variant={mod.unlockRule === "open" ? "success" : "warning"}>
                        {UNLOCK_LABEL[mod.unlockRule]}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{mod.description}</p>
                    <ul className="mt-4 space-y-2">
                      {modLessons.map((les) => (
                        <li
                          key={les._id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/60"
                        >
                          <span className="font-medium flex items-center gap-2">
                            {les.isFreePreview ? (
                              <PlayCircle className="h-3.5 w-3.5 text-teal-600" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            Day {les.dayNumber}: {les.title}
                          </span>
                          <span className="text-slate-400">{les.durationMinutes}m</span>
                        </li>
                      ))}
                    </ul>
                    {getModuleCurriculum(mod._id).length > 0 && (
                      <details className="mt-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800">
                        <summary className="cursor-pointer font-semibold text-teal-700 dark:text-teal-300">
                          Day-by-day plan ({getModuleCurriculum(mod._id).length} topics)
                        </summary>
                        <ul className="mt-3 space-y-2">
                          {getModuleCurriculum(mod._id).map((d) => (
                            <li key={d.day} className="flex gap-3">
                              <span className="w-20 shrink-0 font-bold text-slate-500">{formatDayRange(d)}</span>
                              <span>
                                <span className="font-semibold text-slate-800 dark:text-slate-100">{d.title}</span>
                                <span className="ml-2 text-[10px] font-bold uppercase text-teal-600">
                                  {d.label || d.kind}
                                </span>
                                <span className="block text-slate-500">{d.summary}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>

            {syllabus && (
              <div className="space-y-6 pt-2">
                {syllabus.outcomes.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-lg font-bold">What You&apos;ll Be Able To Do</h2>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {syllabus.outcomes.map((o, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600 mt-0.5" />
                          <span>{o}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {syllabus.portfolio.length > 0 && (
                  <div className="rounded-2xl border border-teal-200/80 bg-teal-50/50 p-5 dark:border-teal-900 dark:bg-teal-950/30">
                    <h2 className="text-lg font-bold text-teal-900 dark:text-teal-200">
                      Take-Home Portfolio
                    </h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {syllabus.portfolio.map((item) => (
                        <div
                          key={item.title}
                          className="rounded-xl border border-teal-200 bg-white p-3 dark:border-teal-800 dark:bg-slate-900"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500">{item.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {syllabus.eligibilityNote && (
                  <p className="rounded-xl border border-slate-200 bg-slate-100/70 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <strong className="text-slate-800 dark:text-slate-200">Program Note: </strong>
                    {syllabus.eligibilityNote}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Sticky Checkout Card */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-teal-600">
                  {formatINR(course.offerPrice)}
                </span>
                {course.price > course.offerPrice && (
                  <>
                    <span className="text-sm line-through text-slate-400">
                      {formatINR(course.price)}
                    </span>
                    <span className="text-xs font-bold text-emerald-600">
                      {Math.round((1 - course.offerPrice / course.price) * 100)}% OFF
                    </span>
                  </>
                )}
              </div>
              {syllabus && (
                <p className="mt-1 text-xs text-slate-500">
                  {syllabus.totalDays} training days · {syllabus.theoryDays} Theory + {syllabus.practicalDays} Practical
                  {syllabus.supportDays > 0 && ` + ${syllabus.supportDays} Extended Support`}
                </p>
              )}
              {!isOfflineCourse(course) ? (
                // Coupons are applied in the signed-in checkout.
                role === "student" && !isEnrolled && suggestedCoupon && course.offerPrice > 0 && (
                  <p className="mt-1 text-xs font-semibold text-emerald-600">
                    Use coupon code {suggestedCoupon.code} for extra {suggestedCoupon.percent}% off!
                  </p>
                )
              ) : (
                <p className="mt-1 text-xs font-semibold text-emerald-600">
                  Reserve your classroom seat with ₹0 today. Pay when your batch starts.
                </p>
              )}

              <div className="mt-5 space-y-2.5">
                {course.highlights.map((h) => (
                  <div key={h} className="flex items-center gap-2 text-xs font-medium">
                    <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" />
                    <span>{h}</span>
                  </div>
                ))}
              </div>

              <div className="mt-6 space-y-2.5">
                {syllabus && safeUrl(syllabus.syllabusPdfUrl, { allowRelative: true }) && (
                  <a
                    href={safeUrl(syllabus.syllabusPdfUrl, { allowRelative: true })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileDown className="h-4 w-4 text-teal-600" /> Download Official Syllabus (PDF)
                  </a>
                )}
                {isEnrolled ? (
                  <Link
                    href={`/student/learn/${course._id}`}
                    className={`${buttonVariants({ size: "lg" })} w-full`}
                  >
                    Go to Course Workspace
                  </Link>
                ) : isOfflineCourse(course) || role !== "student" ? (
                  <Link
                    href={`/register?program=${course._id}`}
                    className={`${buttonVariants({ size: "lg" })} w-full`}
                  >
                    {isOfflineCourse(course) ? "Register with ₹0 Fee" : "Enroll & Buy Now"}
                  </Link>
                ) : (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => setCheckoutOpen(true)}
                  >
                    Enroll & Buy Now
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <CheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        course={course}
        onSuccess={(rcp) => setReceipt(rcp)}
      />

      <CelebrationModal
        open={!!receipt}
        onOpenChange={(v) => !v && setReceipt(null)}
        title="Course Purchased!"
        subtitle="All modules and lessons are now unlocked in your Student Portal."
        badgeText="Enrolled"
        variant="unlock"
        details={[{ label: "Receipt No", value: receipt || "" }]}
        ctaLabel="Open Course"
        onCtaClick={() => router.push(`/student/learn/${course._id}`)}
      />
    </div>
  );
}

export function CourseDetail() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading course...</div>}>
      <CourseDetailContent />
    </Suspense>
  );
}
