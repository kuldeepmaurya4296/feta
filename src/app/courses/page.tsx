"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Sparkles } from "lucide-react";
import { useLMS } from "@/context/LMSContext";
import { Course, isOfflineCourse } from "@/data";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CategoryChips } from "@/components/shared/FilterBar";
import {
  FORMAT_OPTIONS,
  levelNames,
  categoriesWithCounts,
  matchesCourseFilters,
  sortCatalog,
} from "@/lib/courseFilters";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";
import { useCategoryName } from "@/hooks/useCategoryName";

export default function CoursesCatalogPage() {
  const router = useRouter();
  const {
    courses,
    categories: courseCategories,
    levels,
    modules,
    lessons,
    isStudentEnrolledInCourse,
    activeStudent,
    role,
  } = useLMS();
  const categoryOf = useCategoryName();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [format, setFormat] = useState("");
  const [level, setLevel] = useState("");
  const [checkoutCourse, setCheckoutCourse] = useState<Course | null>(null);
  const [unlockedReceipt, setUnlockedReceipt] = useState<string | null>(null);

  // Admin-managed categories (only published ones that have courses).
  const published = courses.filter((c) => c.published);
  const chipItems = categoriesWithCounts(courseCategories, published);
  const filtered = sortCatalog(
    published.filter((c) =>
      matchesCourseFilters(c, courseCategories, { q: query, cat: category, format, level })
    ),
    "featured"
  );

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950">
      <PublicNavbar />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <Badge>
              <Sparkles className="h-3 w-3" /> FETA Course Catalog
            </Badge>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
              Browse All Courses
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Preview syllabi, watch free preview lessons, or enroll instantly.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search courses..."
              aria-label="Search courses"
              className="pl-9"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <CategoryChips items={chipItems} value={category} onChange={setCategory} total={published.length} />
          <div className="flex flex-wrap gap-2">
            <Select value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format" className="w-auto text-xs">
              <option value="">All formats</option>
              {FORMAT_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
            <Select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level" className="w-auto text-xs">
              <option value="">All levels</option>
              {levelNames(levels).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {filtered.length === 0 && (
          <p className="mt-8 text-center text-sm text-slate-500">No courses match. Try another category or search.</p>
        )}

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((course) => {
            const modCount = modules.filter((m) => m.courseId === course._id).length;
            const lesCount = lessons.filter((l) => l.courseId === course._id && l.status !== "draft").length;
            // Visitors aren't signed in: only a student session can be "enrolled".
            const isEnrolled =
              role === "student" && isStudentEnrolledInCourse(activeStudent._id, course._id);

            return (
              <div
                key={course._id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div
                    className={`relative aspect-video overflow-hidden bg-gradient-to-br ${course.thumbnailGradient} p-5 text-white flex flex-col justify-between`}
                  >
                    {course.thumbnailUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={course.thumbnailUrl}
                        alt={course.title}
                        className="absolute inset-0 h-full w-full object-cover opacity-85"
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between">
                      <span className="rounded-full bg-slate-950/45 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-sm">
                        {course.badgeText}
                      </span>
                      <span className="rounded-full bg-slate-950/45 px-2 py-0.5 text-xs font-semibold backdrop-blur-sm">
                        {course.duration}
                      </span>
                    </div>
                    <p className="relative z-10 text-xs font-bold uppercase tracking-wider text-teal-200">
                      {categoryOf(course)} · {course.level}
                    </p>
                  </div>

                  <div className="p-5">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {course.title}
                    </h2>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {course.subtitle}
                    </p>

                    <div className="mt-4 flex items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span>{modCount} Modules</span>
                      <span>·</span>
                      <span>{lesCount} Lessons</span>
                    </div>

                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold text-teal-600">
                        {formatINR(course.offerPrice)}
                      </span>
                      {course.price > course.offerPrice && (
                        <span className="text-xs line-through text-slate-500 dark:text-slate-400">
                          {formatINR(course.price)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                  <Link
                    href={`/courses/${course._id}`}
                    className={`${buttonVariants({ variant: "outline" })} flex-1`}
                  >
                    View Details
                  </Link>
                  {isEnrolled ? (
                    <Link
                      href={`/student/learn/${course._id}`}
                      className={`${buttonVariants({ variant: "mint" })} flex-1`}
                    >
                      Open Course
                    </Link>
                  ) : isOfflineCourse(course) || role !== "student" ? (
                    <Link
                      href={`/register?program=${course._id}`}
                      className={`${buttonVariants()} flex-1`}
                    >
                      {isOfflineCourse(course) ? "Register (₹0 Fee)" : "Buy Now"}
                    </Link>
                  ) : (
                    <Button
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
      </main>

      <CheckoutModal
        open={!!checkoutCourse}
        onOpenChange={(v) => !v && setCheckoutCourse(null)}
        course={checkoutCourse}
        onSuccess={(rcp) => setUnlockedReceipt(rcp)}
      />

      <CelebrationModal
        open={!!unlockedReceipt}
        onOpenChange={(v) => !v && setUnlockedReceipt(null)}
        title="Course Unlocked!"
        subtitle="Your enrollment is confirmed and all modules are now accessible."
        badgeText="Payment Confirmed"
        variant="unlock"
        details={[
          { label: "Receipt No", value: unlockedReceipt || "" },
          { label: "Student", value: activeStudent.name },
        ]}
        ctaLabel="Start Learning"
        onCtaClick={() => router.push("/student/courses")}
      />
    </div>
  );
}
