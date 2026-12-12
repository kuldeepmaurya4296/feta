"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { CourseCard } from "@/components/shared/CourseCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { CategoryChips, FilterBar } from "@/components/shared/FilterBar";
import { Button, buttonVariants } from "@/components/ui/button";
import { CategoryIcon } from "@/components/shared/CategoryIcon";
import { useLMS } from "@/context/LMSContext";
import { Course } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import {
  CatalogSort,
  FORMAT_OPTIONS,
  levelNames,
  PRICE_BUCKETS,
  categoriesWithCounts,
  courseDurationDays,
  matchesCourseFilters,
  sortCatalog,
} from "@/lib/courseFilters";
import { cn } from "@/lib/utils";

const KEYS = ["q", "cat", "format", "level", "duration", "price", "sort", "hide"] as const;

function ExploreContent() {
  const router = useRouter();
  const { courses, categories, levels, activeStudent, isStudentEnrolledInCourse } = useLMS();
  const { values, setValues, clear } = useQueryState(KEYS);
  const [checkoutCourse, setCheckoutCourse] = useState<Course | null>(null);
  const [purchased, setPurchased] = useState<{ receiptNo: string; courseId: string } | null>(null);

  const published = courses.filter((c) => c.published);
  const owned = (c: Course) => isStudentEnrolledInCourse(activeStudent._id, c._id);
  const filtered = sortCatalog(
    published
      .filter((c) => matchesCourseFilters(c, categories, values))
      .filter((c) => values.hide !== "1" || !owned(c)),
    (values.sort || "featured") as CatalogSort
  );

  const chipItems = categoriesWithCounts(categories, published);
  const durations = [...new Set(published.map(courseDurationDays))].filter(Boolean).sort((a, b) => a - b);
  const grouped = !values.cat && !values.q && (!values.sort || values.sort === "featured");

  const renderCard = (course: Course) => {
    const isOwned = owned(course);
    return (
      <CourseCard
        key={course._id}
        course={course}
        categories={categories}
        href={isOwned ? `/student/courses/${course._id}` : `/student/explore/${course._id}`}
        statusLabel={isOwned ? "Enrolled" : course.isFlagship ? course.badgeText : undefined}
        statusVariant={isOwned ? "success" : "navy"}
        showPrice={!isOwned}
        actions={
          isOwned ? (
            <Link href={`/student/courses/${course._id}`} className={cn(buttonVariants({ variant: "mint", size: "sm" }), "flex-1")}>
              Open course
            </Link>
          ) : (
            <>
              <Link
                href={`/student/explore/${course._id}`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
              >
                Preview
              </Link>
              <Button size="sm" className="flex-1" onClick={() => setCheckoutCourse(course)}>
                Enroll now
              </Button>
            </>
          )
        }
      />
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Explore Courses</h1>
        <p className="text-sm text-slate-500">
          Every FETA course by category — classroom, live online and recorded.
        </p>
      </div>

      <CategoryChips items={chipItems} value={values.cat} onChange={(cat) => setValues({ cat })} total={published.length} />

      <FilterBar
        search={values.q}
        onSearch={(q) => setValues({ q })}
        placeholder="Search courses, skills or tags"
        values={values}
        onChange={(key, value) => setValues({ [key]: value })}
        onClear={clear}
        resultLabel={`${filtered.length} course${filtered.length === 1 ? "" : "s"}`}
        selects={[
          { key: "format", label: "Format", options: FORMAT_OPTIONS },
          { key: "level", label: "Level", options: levelNames(levels).map((l) => ({ value: l, label: l })) },
          { key: "duration", label: "Duration", options: durations.map((d) => ({ value: String(d), label: `${d} days` })) },
          { key: "price", label: "Price", options: PRICE_BUCKETS.map((b) => ({ value: b.value, label: b.label })) },
          {
            key: "sort",
            label: "Sort",
            options: [
              { value: "price_asc", label: "Price: low to high" },
              { value: "price_desc", label: "Price: high to low" },
              { value: "duration", label: "Shortest first" },
            ],
          },
        ]}
      >
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={values.hide === "1"}
            onChange={(e) => setValues({ hide: e.target.checked ? "1" : "" })}
            className="accent-teal-600"
          />
          Hide my courses
        </label>
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No courses match these filters"
          action={
            <button type="button" onClick={clear} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Clear filters
            </button>
          }
        />
      ) : grouped ? (
        <div className="space-y-8">
          {chipItems.map(({ category }) => {
            const list = filtered.filter((c) => c.categoryId === category._id);
            if (list.length === 0) return null;
            return (
              <section key={category._id} aria-label={category.name} className="space-y-3">
                <div className="flex items-center gap-3">
                  <CategoryIcon category={category} />
                  <div>
                    <h2 className="text-lg font-extrabold">{category.name}</h2>
                    {category.description && <p className="text-xs text-slate-500">{category.description}</p>}
                  </div>
                </div>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map(renderCard)}</div>
              </section>
            );
          })}
          {/* Courses without a (published) category */}
          {(() => {
            const shownIds = new Set(chipItems.map((x) => x.category._id));
            const rest = filtered.filter((c) => !c.categoryId || !shownIds.has(c.categoryId));
            return rest.length ? (
              <section aria-label="Other courses" className="space-y-3">
                <h2 className="text-lg font-extrabold">Other courses</h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rest.map(renderCard)}</div>
              </section>
            ) : null;
          })()}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{filtered.map(renderCard)}</div>
      )}

      <CheckoutModal
        open={!!checkoutCourse}
        onOpenChange={(v) => !v && setCheckoutCourse(null)}
        course={checkoutCourse}
        onSuccess={(receiptNo) => checkoutCourse && setPurchased({ receiptNo, courseId: checkoutCourse._id })}
      />
      <CelebrationModal
        open={!!purchased}
        onOpenChange={(v) => !v && setPurchased(null)}
        title="New Course Unlocked!"
        subtitle="You can now watch all lessons, download PDFs, and take quizzes."
        badgeText="Purchase Complete"
        variant="unlock"
        details={[{ label: "Receipt No", value: purchased?.receiptNo || "" }]}
        ctaLabel="Open the course"
        onCtaClick={() => purchased && router.push(`/student/courses/${purchased.courseId}`)}
      />
    </div>
  );
}

export default function StudentExploreCoursesPage() {
  return (
    <AppShell portal="student">
      <Suspense fallback={null}>
        <ExploreContent />
      </Suspense>
    </AppShell>
  );
}
