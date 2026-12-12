import type { LucideIcon } from "lucide-react";
import { Course, CourseCategory, CourseLevelItem, FORMAT_LABEL, getCourseFormat } from "@/data";
import { courseDurationDays, findCategory, levelRankMap } from "@/lib/courseFilters";

export interface Recommendation {
  course: Course;
  score: number;
  reason: string;
}

/**
 * Ranks published courses the student doesn't own.
 * +3 next level up in a category they study · +2 same program in another format
 * +1 new skills (tags) · +1 flagship · −2 lower level than a course they completed.
 */
export function recommendCourses({
  courses,
  categories,
  ownedCourseIds,
  completedCourseIds,
  levels,
  limit = 3,
}: {
  courses: Course[];
  categories: CourseCategory[];
  levels: CourseLevelItem[];
  ownedCourseIds: string[];
  completedCourseIds: string[];
  limit?: number;
}): Recommendation[] {
  const owned = courses.filter((c) => ownedCourseIds.includes(c._id));
  const completed = courses.filter((c) => completedCourseIds.includes(c._id));
  const ownedTags = new Set(owned.flatMap((c) => c.tags ?? []));
  const LEVEL_RANK = levelRankMap(levels);

  return courses
    .filter((c) => c.published && !ownedCourseIds.includes(c._id))
    .map((c) => {
      let score = 0;
      const reasons: string[] = [];
      const rank = LEVEL_RANK[c.level] ?? 2;

      const stepUpFrom = owned.find(
        (o) =>
          o.categoryId === c.categoryId &&
          (LEVEL_RANK[o.level] ?? 2) < rank &&
          courseDurationDays(o) < courseDurationDays(c)
      );
      if (stepUpFrom) {
        score += 3;
        reasons.push(`Next step after ${stepUpFrom.title}`);
      }

      const sameProgram = owned.find(
        (o) =>
          o.categoryId === c.categoryId &&
          courseDurationDays(o) === courseDurationDays(c) &&
          getCourseFormat(o) !== getCourseFormat(c)
      );
      if (sameProgram) {
        score += 2;
        reasons.push(`Same program as ${FORMAT_LABEL[getCourseFormat(c)].toLowerCase()} — revise at your pace`);
      }

      const newTags = (c.tags ?? []).filter((t) => !ownedTags.has(t));
      if (owned.length > 0 && newTags.length > 0) {
        score += 1;
        if (reasons.length === 0) reasons.push(`Adds ${newTags.slice(0, 2).join(" & ")}`);
      }

      if (c.isFlagship) {
        score += 1;
        if (reasons.length === 0) reasons.push("FETA flagship program");
      }

      if (
        completed.some(
          (o) => o.categoryId === c.categoryId && (LEVEL_RANK[o.level] ?? 2) > rank
        )
      ) {
        score -= 2;
      }

      if (reasons.length === 0) {
        const cat = findCategory(c, categories);
        reasons.push(cat ? `Popular in ${cat.name}` : "Popular with FETA students");
      }
      return { course: c, score, reason: reasons[0] };
    })
    .sort((a, b) => b.score - a.score || a.course.offerPrice - b.course.offerPrice)
    .slice(0, limit);
}

export interface StudentNavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  /** Shown in the phone bottom bar (others go under "More"). */
  primary?: boolean;
  badge?: string;
  dot?: boolean;
}

/** The student menu adapts to the student: Attendance only when a course tracks it. */
export function buildStudentNav(
  icons: Record<
    "home" | "courses" | "explore" | "attendance" | "fees" | "certificates" | "library" | "progress" | "support" | "profile",
    LucideIcon
  >,
  opts: { hasAttendance: boolean; issuedCertificates: number; feeDue: boolean }
): StudentNavItem[] {
  return [
    { href: "/student", label: "Home", short: "Home", icon: icons.home, primary: true },
    { href: "/student/courses", label: "My Courses", short: "Courses", icon: icons.courses, primary: true },
    { href: "/student/explore", label: "Explore Courses", short: "Explore", icon: icons.explore, primary: true },
    { href: "/student/progress", label: "My Progress", short: "Progress", icon: icons.progress },
    { href: "/student/library", label: "My Library", short: "Library", icon: icons.library },
    ...(opts.hasAttendance
      ? [{ href: "/student/attendance", label: "Attendance", short: "Attend.", icon: icons.attendance }]
      : []),
    { href: "/student/fees", label: "Fees & Payments", short: "Fees", icon: icons.fees, primary: true, dot: opts.feeDue },
    {
      href: "/student/certificates",
      label: "Certificates",
      short: "Certs",
      icon: icons.certificates,
      badge: opts.issuedCertificates > 0 ? String(opts.issuedCertificates) : undefined,
    },
    { href: "/student/support", label: "Support & Doubts", short: "Support", icon: icons.support },
    { href: "/student/profile", label: "My Profile", short: "Profile", icon: icons.profile },
  ];
}
