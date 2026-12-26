import type {
  AcademySettings,
  Course,
  CourseCategory,
  CourseLevelItem,
  CourseModule,
  CourseSyllabus,
  FAQItem,
  LandingContent,
  Lesson,
  Quiz,
  Reel,
  RoadmapStep,
} from "@/data/types";

/**
 * How the browser store takes in catalogue and website data from the API (NEXT_PUBLIC_API_CATALOGUE=true).
 *
 * Staff get the full copy, so it replaces what this browser has. Students and visitors get the public copy
 * (published courses, lesson outlines), which is merged in: lesson bodies and quizzes still come from browser
 * data until learning moves to the API (M4), and a course this browser knows but the public copy leaves out
 * (unpublished, e.g. one a student is enrolled in) is kept.
 */

/** A lesson as the public API sends it: body fields only for free previews. */
export type LessonOutline = Pick<
  Lesson,
  "_id" | "courseId" | "moduleId" | "order" | "dayNumber" | "title" | "methodologyTag" | "durationMinutes" | "createdAt"
> &
  Partial<Lesson>;

export interface CatalogueSnapshot {
  courses: Course[];
  modules: CourseModule[];
  lessons: LessonOutline[];
  /** Staff copy only. */
  quizzes?: Quiz[];
  categories: CourseCategory[];
  levels: CourseLevelItem[];
  syllabi: CourseSyllabus[];
}

export interface CatalogueSlice {
  courses: Course[];
  modules: CourseModule[];
  lessons: Lesson[];
  quizzes: Quiz[];
  categories: CourseCategory[];
  levels: CourseLevelItem[];
  syllabi: CourseSyllabus[];
}

export type CatalogueMode =
  /** Staff who manage courses: everything, quiz answers included. */
  | "full"
  /** Other staff: everything except quiz answers, so this browser keeps its own quizzes. */
  | "staff"
  /** Students and visitors: the public copy. */
  | "public";

const byId = <T extends { _id: string }>(rows: T[]) => new Map(rows.map((r) => [r._id, r]));

function upsert<T extends { _id: string }>(prev: T[], incoming: T[]): T[] {
  const fresh = byId(incoming);
  const kept = prev.filter((p) => !fresh.has(p._id));
  return [...incoming, ...kept];
}

/** Fills a lesson outline with this browser's body fields, or empty ones for a lesson it hasn't seen. */
function withBody(outline: LessonOutline, local: Lesson | undefined): Lesson {
  return {
    videoUrl: "",
    content: "",
    resources: [],
    ...local,
    ...Object.fromEntries(Object.entries(outline).filter(([, v]) => v !== undefined)),
  } as Lesson;
}

export function applyCatalogue<S extends CatalogueSlice>(prev: S, snap: CatalogueSnapshot, mode: CatalogueMode): S {
  const moduleIds = (mods: CourseModule[]) => new Set(mods.map((m) => m._id));

  if (mode !== "public") {
    const modules = snap.modules;
    const keep = moduleIds(modules);
    return {
      ...prev,
      courses: snap.courses,
      modules,
      lessons: snap.lessons.map((l) => withBody(l, undefined)),
      quizzes: mode === "full" && snap.quizzes ? snap.quizzes : prev.quizzes.filter((q) => keep.has(q.moduleId)),
      categories: snap.categories,
      levels: snap.levels,
      syllabi: snap.syllabi,
    };
  }

  // Courses in the public copy are the server's word on their modules, lessons and day plan.
  const served = new Set(snap.courses.map((c) => c._id));
  const localLessons = byId(prev.lessons);
  const modules = [...snap.modules, ...prev.modules.filter((m) => !served.has(m.courseId))];
  const keep = moduleIds(modules);
  return {
    ...prev,
    courses: upsert(prev.courses, snap.courses),
    modules,
    lessons: [
      ...snap.lessons.map((l) => withBody(l, localLessons.get(l._id))),
      ...prev.lessons.filter((l) => !served.has(l.courseId)),
    ],
    quizzes: prev.quizzes.filter((q) => keep.has(q.moduleId)),
    categories: upsert(prev.categories, snap.categories),
    levels: snap.levels,
    syllabi: [...snap.syllabi, ...prev.syllabi.filter((s) => !served.has(s.courseId))],
  };
}

export interface WebsiteSnapshot {
  landing?: Partial<LandingContent> | null;
  reels: Reel[];
  faqs: FAQItem[];
  roadmap: RoadmapStep[];
  /** Public copy only: the academy's contact details. */
  academy?: Partial<AcademySettings> | null;
}

export interface WebsiteSlice {
  landing: LandingContent;
  reels: Reel[];
  faqs: FAQItem[];
  roadmap: RoadmapStep[];
  academy: AcademySettings;
}

/** Website content replaces this browser's copy (the public copy has published items only). */
export function applyWebsite<S extends WebsiteSlice>(prev: S, snap: WebsiteSnapshot): S {
  return {
    ...prev,
    landing: snap.landing ? { ...prev.landing, ...snap.landing } : prev.landing,
    reels: snap.reels,
    faqs: snap.faqs,
    roadmap: snap.roadmap,
    academy: snap.academy ? { ...prev.academy, ...snap.academy } : prev.academy,
  };
}

export interface ServerRecords {
  courses?: Course[];
  modules?: CourseModule[];
  lessons?: Lesson[];
  quizzes?: Quiz[];
  categories?: CourseCategory[];
  levels?: CourseLevelItem[];
  syllabi?: CourseSyllabus[];
  reels?: Reel[];
  faqs?: FAQItem[];
  roadmap?: RoadmapStep[];
}

type RecordSlice = { [K in keyof ServerRecords]-?: NonNullable<ServerRecords[K]> };

/** Puts records the API just saved into the store: same id (or, for a syllabus, course) replaces, new ones are added. */
export function upsertRecords<S extends RecordSlice>(prev: S, recs: ServerRecords): S {
  const next = { ...prev };
  const put = <T,>(rows: T[], incoming: T[] | undefined, key: (r: T) => string, prepend = false): T[] => {
    if (!incoming?.length) return rows;
    const fresh = new Map(incoming.map((r) => [key(r), r]));
    const replaced = rows.map((r) => fresh.get(key(r)) ?? r);
    const known = new Set(rows.map(key));
    const added = incoming.filter((r) => !known.has(key(r)));
    return prepend ? [...added, ...replaced] : [...replaced, ...added];
  };
  const id = (r: { _id: string }) => r._id;
  next.courses = put(prev.courses, recs.courses, id, true);
  next.modules = put(prev.modules, recs.modules, id);
  next.lessons = put(prev.lessons, recs.lessons, id);
  // One quiz per module: a quiz this browser made under another id is replaced too.
  next.quizzes = put(prev.quizzes, recs.quizzes, (q) => q.moduleId);
  next.categories = put(prev.categories, recs.categories, id);
  next.levels = put(prev.levels, recs.levels, id);
  next.syllabi = put(prev.syllabi, recs.syllabi, (s) => s.courseId);
  next.reels = put(prev.reels, recs.reels, id, true);
  next.faqs = put(prev.faqs, recs.faqs, id);
  next.roadmap = put(prev.roadmap, recs.roadmap, id);
  return next;
}
