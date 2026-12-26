import type { Course, CourseFormat } from "@/data/types";
import { ok } from "@/lib/result";
import { API_CATALOGUE } from "@/lib/demo";
import { createApiCatalogueService } from "./catalogueApi";
import { matches, paginate, run, wrap, type Store } from "./core";

export interface CourseQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  format?: CourseFormat;
  /** Staff can list drafts; everyone else sees published courses only. */
  includeDrafts?: boolean;
}

/**
 * Courses, modules, lessons, quizzes, categories, levels and the syllabus.
 * API: /api/courses, /api/modules, /api/lessons, /api/quizzes, /api/categories, /api/levels.
 */
export function createBrowserCatalogueService(store: Store) {
  const manage = <K extends keyof Store>(key: K) => wrap(store, "courses.manage", key);
  return {
    listCourses: (q: CourseQuery = {}) =>
      run(store, "public", () => {
        const staff = Boolean(store.currentUser && store.currentUser.role !== "student");
        const items = store.courses.filter(
          (c: Course) =>
            (c.published || (q.includeDrafts && staff)) &&
            (!q.categoryId || c.categoryId === q.categoryId) &&
            (!q.format || c.format === q.format) &&
            matches(q.search ?? "", c.title, c.subtitle)
        );
        return ok(paginate(items, q.page, q.pageSize ?? 24));
      }),

    addCourse: manage("addCourse"),
    updateCourse: manage("updateCourse"),
    deleteCourse: manage("deleteCourse"),
    toggleCoursePublish: manage("toggleCoursePublish"),
    addModule: manage("addModule"),
    updateModule: manage("updateModule"),
    deleteModule: manage("deleteModule"),
    updateModuleRule: manage("updateModuleRule"),
    addLesson: manage("addLesson"),
    updateLesson: manage("updateLesson"),
    deleteLesson: manage("deleteLesson"),
    addQuizQuestion: manage("addQuizQuestion"),
    updateQuizQuestion: manage("updateQuizQuestion"),
    deleteQuizQuestion: manage("deleteQuizQuestion"),
    updateQuizSettings: manage("updateQuizSettings"),
    addCategory: manage("addCategory"),
    updateCategory: manage("updateCategory"),
    deleteCategory: manage("deleteCategory"),
    moveCategory: manage("moveCategory"),
    addLevel: manage("addLevel"),
    updateLevel: manage("updateLevel"),
    deleteLevel: manage("deleteLevel"),
    moveLevel: manage("moveLevel"),
    updateSyllabus: manage("updateSyllabus"),
    saveCurriculumDay: manage("saveCurriculumDay"),
    deleteCurriculumDay: manage("deleteCurriculumDay"),
  };
}

export type CatalogueService = ReturnType<typeof createBrowserCatalogueService>;

/** The API version when NEXT_PUBLIC_API_CATALOGUE is on, else the browser store. */
export function createCatalogueService(store: Store): CatalogueService {
  const browser = createBrowserCatalogueService(store);
  return API_CATALOGUE ? createApiCatalogueService(store, browser) : browser;
}
