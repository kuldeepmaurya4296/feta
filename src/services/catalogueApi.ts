import type {
  Course,
  CourseCategory,
  CourseLevelItem,
  CourseModule,
  CourseSyllabus,
  CurriculumDay,
  FAQItem,
  LandingContent,
  Lesson,
  Quiz,
  Reel,
  RoadmapStep,
  UnlockRule,
} from "@/data/types";
import type { CatalogueMode, CatalogueSnapshot, WebsiteSnapshot } from "@/lib/catalogueSync";
import { can } from "@/lib/permissions";
import { fail, ok, type Result } from "@/lib/result";
import {
  categoryFields,
  courseFields,
  curriculumDayInput,
  levelFields,
  lessonFields,
  moduleFields,
  quizSettingsInput,
  syllabusPatchInput,
} from "@/lib/schemas/catalogue";
import { faqFields, landingPatchInput, reelFields, roadmapFields } from "@/lib/schemas/website";
import type { CatalogueService } from "./catalogue";
import type { Store } from "./core";
import { api } from "./http";
import type { WebsiteService } from "./settings";

/**
 * Courses and the website through the API (NEXT_PUBLIC_API_CATALOGUE=true). Same names, inputs and Result
 * outputs as the browser versions in ./catalogue.ts and ./settings.ts, so pages don't change.
 *
 * After a save the store takes the record the server sent back (one request per save, no reload of the whole
 * catalogue). A delete, move or rename that touches other records runs the store's own action too, so data the
 * browser still keeps for itself (enrolments, attendance) follows the same rules as on the server.
 */

/** Only the fields the API takes: the server refuses unknown ones, and records in the store carry ids and dates. */
function pick<T extends object>(shape: Record<string, unknown>, input: T): Partial<T> {
  return Object.fromEntries(Object.entries(input).filter(([k, v]) => k in shape && v !== undefined)) as Partial<T>;
}

const done = <T,>(res: Result<unknown>, value: T): Result<T> => (res.ok ? ok(value) : res);
const id = encodeURIComponent;

/** Who gets which copy of the catalogue. */
export function catalogueMode(store: Store): CatalogueMode {
  const user = store.currentUser;
  // An admin who hasn't entered the emailed code yet gets nothing more than a visitor.
  if (!user || user.role === "student" || store.secondStepPending) return "public";
  return can(user.role, "courses.manage") ? "full" : "staff";
}

/** Loads the catalogue and website copy for whoever is signed in, and puts it in the store. */
export async function syncCatalogue(store: Store): Promise<Result<true>> {
  const mode = catalogueMode(store);
  const role = store.currentUser?.role;
  const [cat, site] = await Promise.all([
    api<CatalogueSnapshot>(mode === "public" ? "/api/v1/catalogue" : "/api/v1/admin/catalogue"),
    api<WebsiteSnapshot>(mode !== "public" && role && role !== "student" && can(role, "website.manage") ? "/api/v1/admin/website" : "/api/v1/website"),
  ]);
  if (cat.ok) store.applyServerCatalogue(cat.data, mode);
  if (site.ok) store.applyServerWebsite(site.data);
  if (!cat.ok) return cat;
  if (!site.ok) return site;
  return ok(true);
}

export function createApiCatalogueService(store: Store, browser: CatalogueService): CatalogueService {
  const put = store.applyServerRecords;
  const quizModule = (quizId: string) => store.quizzes.find((q) => q._id === quizId)?.moduleId;
  const noQuiz = () => fail("not_found", "This quiz doesn't exist any more. Refresh the page.");

  return {
    listCourses: browser.listCourses,

    addCourse: async (input) => {
      const res = await api<Course>("/api/v1/courses", { body: pick(courseFields.shape, input) });
      // The server also makes the first module and an empty day plan: load them with the course.
      if (res.ok) await syncCatalogue(store);
      return res;
    },
    updateCourse: async (courseId, patch) => {
      const res = await api<Course>(`/api/v1/courses/${id(courseId)}`, { method: "PATCH", body: pick(courseFields.shape, patch) });
      // The store's own update also keeps the day plan's length in step.
      if (res.ok) store.updateCourse(courseId, pick(courseFields.shape, res.data));
      return done(res, undefined);
    },
    deleteCourse: async (courseId) => {
      const res = await api<true>(`/api/v1/courses/${id(courseId)}`, { method: "DELETE" });
      if (res.ok) store.deleteCourse(courseId);
      return done(res, undefined);
    },
    toggleCoursePublish: async (courseId) => {
      const course = store.courses.find((c) => c._id === courseId);
      if (!course) return fail("not_found", "This course doesn't exist any more. Refresh the page.");
      const res = await api<Course>(`/api/v1/courses/${id(courseId)}/publish`, { body: { published: !course.published } });
      if (res.ok) put({ courses: [res.data] });
      return done(res, undefined);
    },

    addModule: async (input) => {
      const res = await api<CourseModule>("/api/v1/modules", { body: pick(moduleFields.shape, input) });
      if (res.ok) put({ modules: [res.data] });
      return res;
    },
    updateModule: async (moduleId, patch) => {
      const { courseId: _c, ...fields } = pick(moduleFields.shape, patch);
      void _c;
      const res = await api<CourseModule>(`/api/v1/modules/${id(moduleId)}`, { method: "PATCH", body: fields });
      if (res.ok) put({ modules: [res.data] });
      return done(res, undefined);
    },
    deleteModule: async (moduleId) => {
      const res = await api<true>(`/api/v1/modules/${id(moduleId)}`, { method: "DELETE" });
      if (res.ok) store.deleteModule(moduleId);
      return done(res, undefined);
    },
    updateModuleRule: async (moduleId: string, unlockRule: UnlockRule) => {
      const res = await api<CourseModule>(`/api/v1/modules/${id(moduleId)}/rule`, { method: "PUT", body: { unlockRule } });
      if (res.ok) put({ modules: [res.data] });
      return done(res, undefined);
    },

    addLesson: async (input) => {
      const res = await api<Lesson>("/api/v1/lessons", { body: pick(lessonFields.shape, input) });
      if (res.ok) put({ lessons: [res.data] });
      return res;
    },
    updateLesson: async (lessonId, patch) => {
      const { courseId: _c, ...fields } = pick(lessonFields.shape, patch);
      void _c;
      const res = await api<Lesson>(`/api/v1/lessons/${id(lessonId)}`, { method: "PATCH", body: fields });
      if (res.ok) put({ lessons: [res.data] });
      return done(res, undefined);
    },
    deleteLesson: async (lessonId) => {
      const res = await api<true>(`/api/v1/lessons/${id(lessonId)}`, { method: "DELETE" });
      if (res.ok) store.deleteLesson(lessonId);
      return done(res, undefined);
    },

    addQuizQuestion: async (input) => {
      const { moduleId, question, options, correctIndex, explanation } = input;
      const res = await api<Quiz>(`/api/v1/quizzes/${id(moduleId)}/questions`, {
        body: { question, options, correctIndex, explanation },
      });
      if (res.ok) put({ quizzes: [res.data] });
      return done(res, undefined);
    },
    updateQuizQuestion: async (quizId, questionId, patch) => {
      const moduleId = quizModule(quizId);
      if (!moduleId) return noQuiz();
      const res = await api<Quiz>(`/api/v1/quizzes/${id(moduleId)}/questions/${id(questionId)}`, { method: "PATCH", body: patch });
      if (res.ok) put({ quizzes: [res.data] });
      return done(res, undefined);
    },
    deleteQuizQuestion: async (quizId, questionId) => {
      const moduleId = quizModule(quizId);
      if (!moduleId) return noQuiz();
      const res = await api<Quiz>(`/api/v1/quizzes/${id(moduleId)}/questions/${id(questionId)}`, { method: "DELETE" });
      if (res.ok) put({ quizzes: [res.data] });
      return done(res, undefined);
    },
    updateQuizSettings: async (quizId, patch) => {
      const moduleId = quizModule(quizId);
      if (!moduleId) return noQuiz();
      const res = await api<Quiz>(`/api/v1/quizzes/${id(moduleId)}/settings`, {
        method: "PUT",
        // The store says "unlimited" with an undefined maxAttempts; the API says it with 0.
        body: { ...pick(quizSettingsInput.shape, patch), ...("maxAttempts" in patch && !patch.maxAttempts ? { maxAttempts: 0 } : {}) },
      });
      if (res.ok) put({ quizzes: [res.data] });
      return done(res, undefined);
    },

    addCategory: async (input) => {
      const res = await api<CourseCategory>("/api/v1/categories", { body: pick(categoryFields.shape, input) });
      if (res.ok) put({ categories: [res.data] });
      return res;
    },
    updateCategory: async (categoryId, patch) => {
      const { order: _o, ...fields } = pick(categoryFields.shape, patch);
      void _o;
      const res = await api<CourseCategory>(`/api/v1/categories/${id(categoryId)}`, { method: "PATCH", body: fields });
      if (res.ok) {
        store.updateCategory(categoryId, fields);
        put({ categories: [res.data] });
      }
      return done(res, undefined);
    },
    deleteCategory: async (categoryId, reassignToId) => {
      const res = await api<true>(`/api/v1/categories/${id(categoryId)}`, { method: "DELETE", query: { reassignToId: reassignToId || undefined } });
      if (res.ok) store.deleteCategory(categoryId, reassignToId);
      return done(res, undefined);
    },
    moveCategory: async (categoryId, direction) => {
      const res = await api<true>(`/api/v1/categories/${id(categoryId)}/move`, { body: { direction } });
      if (res.ok) store.moveCategory(categoryId, direction);
      return done(res, undefined);
    },

    addLevel: async (input) => {
      const res = await api<CourseLevelItem>("/api/v1/levels", { body: pick(levelFields.shape, input) });
      if (res.ok) put({ levels: [res.data] });
      return res;
    },
    updateLevel: async (levelId, patch) => {
      const fields = pick(levelFields.shape, patch);
      const res = await api<CourseLevelItem>(`/api/v1/levels/${id(levelId)}`, { method: "PATCH", body: fields });
      // A rename also renames the level on its courses.
      if (res.ok) store.updateLevel(levelId, fields);
      return done(res, undefined);
    },
    deleteLevel: async (levelId, reassignToId) => {
      const res = await api<true>(`/api/v1/levels/${id(levelId)}`, { method: "DELETE", query: { reassignToId: reassignToId || undefined } });
      if (res.ok) store.deleteLevel(levelId, reassignToId);
      return done(res, undefined);
    },
    moveLevel: async (levelId, direction) => {
      const res = await api<true>(`/api/v1/levels/${id(levelId)}/move`, { body: { direction } });
      if (res.ok) store.moveLevel(levelId, direction);
      return done(res, undefined);
    },

    updateSyllabus: async (courseId, patch) => {
      const res = await api<CourseSyllabus>(`/api/v1/courses/${id(courseId)}/syllabus`, {
        method: "PUT",
        body: pick(syllabusPatchInput.shape, patch),
      });
      if (res.ok) put({ syllabi: [res.data] });
      return done(res, undefined);
    },
    saveCurriculumDay: async (courseId: string, entry: CurriculumDay, replaceDay?: number) => {
      const res = await api<CourseSyllabus>(`/api/v1/courses/${id(courseId)}/syllabus/days/${replaceDay ?? entry.day}`, {
        method: "PUT",
        body: pick(curriculumDayInput.shape, entry),
      });
      if (res.ok) put({ syllabi: [res.data] });
      return done(res, undefined);
    },
    deleteCurriculumDay: async (courseId, day) => {
      const res = await api<CourseSyllabus>(`/api/v1/courses/${id(courseId)}/syllabus/days/${day}`, { method: "DELETE" });
      if (res.ok) put({ syllabi: [res.data] });
      return done(res, undefined);
    },
  };
}

export function createApiWebsiteService(store: Store): WebsiteService {
  const put = store.applyServerRecords;
  const item = <T extends { _id: string }>(path: string, shape: Record<string, unknown>, key: "reels" | "faqs" | "roadmap") => ({
    add: async (input: object): Promise<Result<T>> => {
      const res = await api<T>(`/api/v1/website/${path}`, { body: pick(shape, input) });
      if (res.ok) put({ [key]: [res.data] });
      return res;
    },
    update: async (itemId: string, patch: object): Promise<Result<void>> => {
      const res = await api<T>(`/api/v1/website/${path}/${id(itemId)}`, { method: "PATCH", body: pick(shape, patch) });
      if (res.ok) put({ [key]: [res.data] });
      return done(res, undefined);
    },
    remove: async (itemId: string, local: (id: string) => void): Promise<Result<void>> => {
      const res = await api<true>(`/api/v1/website/${path}/${id(itemId)}`, { method: "DELETE" });
      if (res.ok) local(itemId);
      return done(res, undefined);
    },
  });
  const reels = item<Reel>("reels", reelFields.shape, "reels");
  const faqs = item<FAQItem>("faqs", faqFields.shape, "faqs");
  const roadmap = item<RoadmapStep>("roadmap", roadmapFields.shape, "roadmap");

  return {
    updateLanding: async (patch) => {
      const res = await api<LandingContent>("/api/v1/website/landing", { method: "PUT", body: pick(landingPatchInput.shape, patch) });
      if (res.ok) store.updateLanding(res.data);
      return done(res, undefined);
    },
    addReel: (input) => reels.add(input),
    updateReel: (reelId, patch) => reels.update(reelId, patch),
    deleteReel: (reelId) => reels.remove(reelId, store.deleteReel),
    toggleReelPublish: async (reelId) => {
      const reel = store.reels.find((r) => r._id === reelId);
      if (!reel) return fail("not_found", "This reel doesn't exist any more. Refresh the page.");
      const res = await api<Reel>(`/api/v1/website/reels/${id(reelId)}/publish`, { body: { published: !reel.published } });
      if (res.ok) put({ reels: [res.data] });
      return done(res, undefined);
    },
    addFaq: (input) => faqs.add(input),
    updateFaq: (faqId, patch) => faqs.update(faqId, patch),
    deleteFaq: (faqId) => faqs.remove(faqId, store.deleteFaq),
    addRoadmapStep: (input) => roadmap.add(input),
    updateRoadmapStep: (stepId, patch) => roadmap.update(stepId, patch),
    deleteRoadmapStep: (stepId) => roadmap.remove(stepId, store.deleteRoadmapStep),
  };
}
