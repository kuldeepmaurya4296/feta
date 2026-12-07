"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { notFound, useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock, PlayCircle } from "lucide-react";
import { useLMS } from "@/context/LMSContext";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { UniversalVideoPlayer } from "@/components/shared/UniversalVideoPlayer";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";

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
  } = useLMS();

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);

  const found = courses.find((c) => c._id === params.id || c.slug === params.id);
  if (!found) notFound();
  const course = found;
  const courseModules = modules
    .filter((m) => m.courseId === course._id)
    .sort((a, b) => a.order - b.order);
  const courseLessons = lessons.filter((l) => l.courseId === course._id);
  const previewLesson = courseLessons.find((l) => l.isFreePreview) || courseLessons[0];
  const isEnrolled = role === "student" && isStudentEnrolledInCourse(activeStudent._id, course._id);


  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <Link href="/courses">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" /> All Courses
            </Button>
          </Link>
        </div>
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-8">
            <div>
              <Badge>{course.category} · {course.duration}</Badge>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                {course.title}
              </h1>
              <p className="mt-3 text-slate-600 dark:text-slate-300">
                {course.subtitle}
              </p>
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
                        {mod.unlockRule === "open"
                          ? "Open Access"
                          : `Quiz Gated (${mod.passingScore}%+)`}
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
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sticky Checkout Card */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-teal-600">
                  {formatINR(course.offerPrice)}
                </span>
                <span className="text-sm line-through text-slate-400">
                  {formatINR(course.price)}
                </span>
              </div>
              {course.deliveryMode === "online" ? (
                <p className="mt-1 text-xs font-semibold text-emerald-600">
                  Use coupon code FETA20 for extra 20% off!
                </p>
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
                {isEnrolled ? (
                  <Link href={`/student/learn/${course._id}`}>
                    <Button size="lg" className="w-full">
                      Go to Course Workspace
                    </Button>
                  </Link>
                ) : course.deliveryMode === "offline" ? (
                  <Link href={`/register?program=${course._id}`}>
                    <Button size="lg" className="w-full">
                      Register with ₹0 Fee
                    </Button>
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

export default function CourseDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading course...</div>}>
      <CourseDetailContent />
    </Suspense>
  );
}
