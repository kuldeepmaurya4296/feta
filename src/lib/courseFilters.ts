import {
  Course,
  CourseCategory,
  CourseFormat,
  CourseLevel,
  CourseLevelItem,
  FORMAT_LABEL,
  PRICE_BUCKETS,
  getCourseFormat,
} from "@/data";

/** Tailwind classes for each admin-pickable category colour. */
export const CATEGORY_TINT: Record<string, string> = {
  teal: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
  emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  cyan: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

/** Solid dot colour for each category colour (chips, legends). */
export const CATEGORY_DOT: Record<string, string> = {
  teal: "bg-teal-500",
  emerald: "bg-emerald-500",
  cyan: "bg-cyan-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  slate: "bg-slate-400",
};

export const FORMAT_OPTIONS: { value: CourseFormat; label: string }[] = [
  { value: "offline", label: FORMAT_LABEL.offline },
  { value: "live", label: FORMAT_LABEL.live },
  { value: "recorded", label: FORMAT_LABEL.recorded },
];

/** Level names in admin order (Admin → Courses → Manage levels). */
export function levelNames(levels: CourseLevelItem[]): CourseLevel[] {
  return [...levels].sort((a, b) => a.order - b.order).map((l) => l.name);
}

/** Level name → rank (1 = first level). Unknown levels count as the middle. */
export function levelRankMap(levels: CourseLevelItem[]): Record<CourseLevel, number> {
  return Object.fromEntries(levelNames(levels).map((name, i) => [name, i + 1]));
}

export function courseDurationDays(c: Pick<Course, "durationDays" | "duration">): number {
  return c.durationDays ?? (Number.parseInt(c.duration, 10) || 0);
}

export function findCategory(
  course: Pick<Course, "categoryId">,
  categories: CourseCategory[]
): CourseCategory | undefined {
  return categories.find((c) => c._id === course.categoryId);
}

/** The course's category name, or "" when it has none. */
export function categoryName(course: Pick<Course, "categoryId">, categories: CourseCategory[]): string {
  return findCategory(course, categories)?.name ?? "";
}

/** Published categories ordered by admin order, with how many courses use each. */
export function categoriesWithCounts(categories: CourseCategory[], courses: Course[]) {
  return [...categories]
    .filter((cat) => cat.published)
    .sort((a, b) => a.order - b.order)
    .map((cat) => ({ category: cat, count: courses.filter((c) => c.categoryId === cat._id).length }))
    .filter((x) => x.count > 0);
}

interface CourseFilterValues {
  q?: string;
  cat?: string;
  format?: string;
  level?: string;
  duration?: string;
  price?: string;
}

/** True when the course passes every filter that is set. */
export function matchesCourseFilters(
  course: Course,
  categories: CourseCategory[],
  f: CourseFilterValues
): boolean {
  if (f.cat && course.categoryId !== f.cat) return false;
  if (f.format && getCourseFormat(course) !== f.format) return false;
  if (f.level && course.level !== f.level) return false;
  if (f.duration && String(courseDurationDays(course)) !== f.duration) return false;
  if (f.price) {
    const bucket = PRICE_BUCKETS.find((b) => b.value === f.price);
    if (bucket && (course.offerPrice < (bucket.min ?? 0) || course.offerPrice > (bucket.max ?? Infinity))) return false;
  }
  const q = f.q?.trim().toLowerCase();
  if (q) {
    const haystack = [
      course.title,
      course.subtitle,
      findCategory(course, categories)?.name ?? "",
      ...(course.tags ?? []),
    ]
      .join(" ")
      .toLowerCase();
    if (!q.split(/\s+/).every((word) => haystack.includes(word))) return false;
  }
  return true;
}

export type CatalogSort = "featured" | "price_asc" | "price_desc" | "duration";

export function sortCatalog(courses: Course[], sort: CatalogSort): Course[] {
  const list = [...courses];
  switch (sort) {
    case "price_asc":
      return list.sort((a, b) => a.offerPrice - b.offerPrice);
    case "price_desc":
      return list.sort((a, b) => b.offerPrice - a.offerPrice);
    case "duration":
      return list.sort((a, b) => courseDurationDays(a) - courseDurationDays(b));
    default:
      // Flagship first, then shorter programs first (natural learning order).
      return list.sort(
        (a, b) =>
          Number(Boolean(b.isFlagship)) - Number(Boolean(a.isFlagship)) ||
          courseDurationDays(a) - courseDurationDays(b)
      );
  }
}
