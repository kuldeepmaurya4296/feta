import "server-only";
import type { Course, CourseCategory, CourseLevelItem, CourseModule, CourseSyllabus, Lesson, Quiz } from "@/data/types";
import { can } from "@/lib/permissions";
import { fail, ok, type Result } from "@/lib/result";
import { col } from "../db/collections";
import type { SessionUser } from "../auth/session";
import { cacheFor, TAGS } from "./common";

/**
 * Catalogue reads. The public ones are `"use cache"` functions tagged `catalogue`, served with a 60-second CDN
 * time (04-rest-api.md), so a busy admission day costs a handful of database reads, not one per visitor.
 */

/** What anyone may see of a lesson: the outline. Free-preview lessons also carry their video and notes. */
export type PublicLesson = Pick<
  Lesson,
  "_id" | "courseId" | "moduleId" | "order" | "dayNumber" | "title" | "methodologyTag" | "durationMinutes" | "isFreePreview" | "createdAt"
> &
  Partial<Pick<Lesson, "videoUrl" | "thumbnailUrl" | "content" | "pdfUrl" | "pdfTitle" | "resources" | "stepOrder">>;

export type PublicSyllabus = CourseSyllabus;

export interface PublicCatalogue {
  courses: Course[];
  categories: CourseCategory[];
  levels: CourseLevelItem[];
  modules: CourseModule[];
  lessons: PublicLesson[];
  syllabi: PublicSyllabus[];
}

const OUTLINE = {
  _id: 1,
  courseId: 1,
  moduleId: 1,
  order: 1,
  dayNumber: 1,
  title: 1,
  methodologyTag: 1,
  durationMinutes: 1,
  isFreePreview: 1,
  createdAt: 1,
} as const;
const PREVIEW = { ...OUTLINE, videoUrl: 1, thumbnailUrl: 1, content: 1, pdfUrl: 1, pdfTitle: 1, resources: 1, stepOrder: 1 } as const;

/** Reads straight from the database (no cache). Exported for tests. */
export async function loadPublicCatalogue(): Promise<PublicCatalogue> {
  const courses = await col("courses").find({ published: true }).sort({ createdAt: -1 }).toArray();
  const ids = courses.map((c) => c._id);
  const published = { courseId: { $in: ids }, status: { $ne: "draft" as const } };
  const [categories, levels, modules, outline, previews, syllabi] = await Promise.all([
    col("categories").find({ published: true }).sort({ order: 1 }).toArray(),
    col("levels").find({}).sort({ order: 1 }).toArray(),
    col("modules").find({ courseId: { $in: ids } }).sort({ courseId: 1, order: 1 }).toArray(),
    col("lessons").find({ ...published, isFreePreview: { $ne: true } }, { projection: OUTLINE }).toArray(),
    col("lessons").find({ ...published, isFreePreview: true }, { projection: PREVIEW }).toArray(),
    col("syllabi").find({ courseId: { $in: ids } }, { projection: { _id: 0 } }).toArray(),
  ]);
  const lessons = [...outline, ...previews].sort((a, b) => a.moduleId.localeCompare(b.moduleId) || a.order - b.order);
  return { courses, categories, levels, modules, lessons: lessons as PublicLesson[], syllabi: syllabi as PublicSyllabus[] };
}

export async function publicCatalogue(): Promise<PublicCatalogue> {
  "use cache";
  cacheFor(TAGS.catalogue);
  return loadPublicCatalogue();
}

export interface CourseQuery {
  category?: string;
  format?: Course["format"];
  level?: string;
  q?: string;
  cursor?: string;
  limit?: number;
}

/** Filters run on the cached catalogue (tens of courses), so they cost no database read. */
export async function listCourses(query: CourseQuery) {
  const cat = await publicCatalogue();
  const category = query.category ? cat.categories.find((c) => c._id === query.category || c.slug === query.category) : undefined;
  if (query.category && !category) return ok({ items: [], nextCursor: null });
  const q = query.q?.trim().toLowerCase();
  const items = cat.courses.filter(
    (c) =>
      (!category || c.categoryId === category._id) &&
      (!query.format || c.format === query.format) &&
      (!query.level || c.level === query.level) &&
      (!q || c.title.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q))
  );
  const start = query.cursor ? Math.max(0, Number.parseInt(Buffer.from(query.cursor, "base64url").toString(), 10) || 0) : 0;
  const limit = query.limit ?? 50;
  const page = items.slice(start, start + limit);
  const next = start + limit < items.length ? Buffer.from(String(start + limit)).toString("base64url") : null;
  return ok({ items: page, nextCursor: next });
}

/** One course page: the course, its outline, its syllabus. Unpublished and unknown courses are both 404. */
export async function courseDetail(slugOrId: string): Promise<Result<{ course: Course; modules: CourseModule[]; lessons: PublicLesson[]; syllabus: PublicSyllabus | null; category: CourseCategory | null }>> {
  const cat = await publicCatalogue();
  const course = cat.courses.find((c) => c._id === slugOrId || c.slug === slugOrId);
  if (!course) return fail("not_found", "This course isn't available.");
  return ok({
    course,
    modules: cat.modules.filter((m) => m.courseId === course._id),
    lessons: cat.lessons.filter((l) => l.courseId === course._id),
    syllabus: cat.syllabi.find((s) => s.courseId === course._id) ?? null,
    category: cat.categories.find((c) => c._id === course.categoryId) ?? null,
  });
}

/** Quiz answers leave the server only for people who edit courses. */
const withoutAnswers = (q: Quiz): Quiz => ({
  ...q,
  questions: q.questions.map((x) => ({ ...x, correctIndex: -1, explanation: "" })),
});

/**
 * Everything, drafts included, for staff screens (course editor, batches, registration). Not cached: staff
 * see their own edit at once. Answers only with `courses.manage`.
 */
export async function staffCatalogue(user: SessionUser) {
  if (user.role === "student") return fail("forbidden", "You don't have access to this.");
  const [courses, modules, lessons, quizzes, categories, levels, syllabi] = await Promise.all([
    col("courses").find({}).sort({ createdAt: -1 }).toArray(),
    col("modules").find({}).sort({ courseId: 1, order: 1 }).toArray(),
    col("lessons").find({}).sort({ moduleId: 1, order: 1 }).toArray(),
    col("quizzes").find({}).toArray(),
    col("categories").find({}).sort({ order: 1 }).toArray(),
    col("levels").find({}).sort({ order: 1 }).toArray(),
    col("syllabi").find({}, { projection: { _id: 0 } }).toArray(),
  ]);
  const answers = can(user.role, "courses.manage");
  return ok({
    courses,
    modules,
    lessons,
    quizzes: answers ? quizzes : quizzes.map(withoutAnswers),
    categories,
    levels,
    syllabi: syllabi as CourseSyllabus[],
  });
}
