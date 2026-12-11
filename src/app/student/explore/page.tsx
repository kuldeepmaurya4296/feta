"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLMS } from "@/context/LMSContext";
import { Course } from "@/data";
import { formatINR } from "@/lib/utils";

export default function StudentExploreCoursesPage() {
  const router = useRouter();
  const { courses, isStudentEnrolledInCourse, activeStudent } = useLMS();
  const [checkoutCourse, setCheckoutCourse] = useState<Course | null>(null);
  const [receiptNo, setReceiptNo] = useState<string | null>(null);

  return (
    <AppShell portal="student">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Explore FETA Courses
          </h1>
          <p className="text-sm text-slate-500">
            Upgrade your skills by enrolling in additional FETA specialization bootcamps.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {courses
            .filter((c) => c.published)
            .map((course) => {
              const isEnrolled = isStudentEnrolledInCourse(
                activeStudent._id,
                course._id
              );
              return (
                <div
                  key={course._id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div
                      className={`relative h-28 overflow-hidden bg-gradient-to-br ${course.thumbnailGradient} p-4 text-white flex flex-col justify-between`}
                    >
                      {course.thumbnailUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={course.thumbnailUrl}
                          alt={course.title}
                          className="absolute inset-0 h-full w-full object-cover opacity-85"
                        />
                      )}
                      <Badge className="relative z-10 w-fit bg-slate-950/45 text-white backdrop-blur-sm">
                        {course.badgeText}
                      </Badge>
                      <p className="relative z-10 text-xs font-bold uppercase text-teal-100">
                        {course.category} · {course.duration}
                      </p>
                    </div>
                    <div className="p-5">
                      <h2 className="font-bold text-slate-900 dark:text-white">
                        {course.title}
                      </h2>
                      <p className="mt-1.5 text-xs text-slate-500 line-clamp-2">
                        {course.subtitle}
                      </p>
                      <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-xl font-extrabold text-teal-600">
                          {formatINR(course.offerPrice)}
                        </span>
                        <span className="text-xs line-through text-slate-400">
                          {formatINR(course.price)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                    <Link
                      href={`/courses/${course._id}`}
                      className={`${buttonVariants({ variant: "outline", size: "sm" })} flex-1`}
                    >
                      Syllabus
                    </Link>
                    {isEnrolled ? (
                      <Link
                        href={`/student/learn/${course._id}`}
                        className={`${buttonVariants({ variant: "mint", size: "sm" })} flex-1`}
                      >
                        Open Course
                      </Link>
                    ) : (
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => setCheckoutCourse(course)}
                      >
                        Buy Now
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      <CheckoutModal
        open={!!checkoutCourse}
        onOpenChange={(v) => !v && setCheckoutCourse(null)}
        course={checkoutCourse}
        onSuccess={(rcp) => setReceiptNo(rcp)}
      />

      <CelebrationModal
        open={!!receiptNo}
        onOpenChange={(v) => !v && setReceiptNo(null)}
        title="New Course Unlocked!"
        subtitle="You can now watch all lessons, download PDFs, and take quizzes."
        badgeText="Purchase Complete"
        variant="unlock"
        details={[{ label: "Receipt No", value: receiptNo || "" }]}
        ctaLabel="Go to My Courses"
        onCtaClick={() => router.push("/student/courses")}
      />
    </AppShell>
  );
}
