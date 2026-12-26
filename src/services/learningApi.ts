import type { Certificate, CourseModule, Lesson, LessonProgress, LessonProgressDoc, PracticalSubmission, QuizAttempt, Student, SupportTicket, UploadedFile } from "@/data/types";
import type { LearningSnapshot } from "@/lib/learningSync";
import { fail, ok, type Result } from "@/lib/result";
import { parseInput, practicalSubmissionSchema, quizAnswersSchema } from "@/lib/schemas";
import { denied, type Store } from "./core";
import { api } from "./http";
import type { LearningService, OpenQuizAttempt, QuizReview, StudentQuizAccess } from "./learning";

/**
 * A student's learning through the API (NEXT_PUBLIC_API_LEARNING=true). Same names, inputs and Result outputs
 * as the browser service in ./learning.ts, so pages don't change.
 *
 * Progress, steps and notification reads change the store at once (the page stays quick) and then take the
 * server's row. Quizzes are started and graded on the server; the page never holds the answers before the
 * quiz is over. Staff actions (reviews, resets, overrides, ticket replies) stay on the browser copy until M5–M6.
 */

const enc = encodeURIComponent;

/** Loads the signed-in student's learning records and puts them in the store. */
export async function syncLearning(store: Store): Promise<Result<true>> {
  const user = store.currentUser;
  if (!user || user.role !== "student" || !user.studentId) return ok(true);
  const res = await api<LearningSnapshot>("/api/v1/me/learning");
  if (!res.ok) return res;
  store.applyServerLearning(res.data, user.studentId, user._id);
  return ok(true);
}

interface QuizView {
  access: StudentQuizAccess;
  review?: QuizReview;
  open?: OpenQuizAttempt;
}

export function createApiLearningService(store: Store, browser: LearningService): LearningService {
  const put = store.upsertServerLearning;
  /** The student's id, or the session error to return. */
  const mine = () => {
    const no = denied(store, "student");
    if (no) return { no } as const;
    const id = store.currentUser?.studentId ?? store.activeStudent._id;
    return id ? ({ id } as const) : ({ no: fail("forbidden", "This is for students only.") } as const);
  };

  return {
    ...browser,

    openLesson: async (lessonId: string) => {
      const who = mine();
      if (who.no) return who.no;
      const res = await api<Lesson>(`/api/v1/me/lessons/${enc(lessonId)}`);
      if (res.ok) store.applyServerRecords({ lessons: [res.data] });
      return res;
    },

    saveLessonProgress: async (lessonId: string, patch: Partial<LessonProgress>) => {
      const who = mine();
      if (who.no) return who.no;
      store.saveLessonProgress(who.id, lessonId, patch);
      const res = await api<LessonProgressDoc>(`/api/v1/me/progress/${enc(lessonId)}`, {
        method: "PUT",
        body: { ...(patch.step ? { step: patch.step } : {}), ...(patch.watchedPercent !== undefined ? { watchedPercent: patch.watchedPercent } : {}), ...(patch.positionSec !== undefined ? { positionSec: patch.positionSec } : {}) },
      });
      if (!res.ok) return res;
      put({ lessonProgress: [res.data] });
      return ok(undefined);
    },

    markStepComplete: async (lessonId: string, stepKey: string, allLessonStepKeys: string[]) => {
      const who = mine();
      if (who.no) return who.no;
      store.markStepComplete(who.id, lessonId, stepKey, allLessonStepKeys);
      const res = await api<LessonProgressDoc>(`/api/v1/me/progress/${enc(lessonId)}/steps`, { method: "POST", body: { step: stepKey.split(":")[1] } });
      if (!res.ok) return res;
      put({ lessonProgress: [res.data] });
      return ok(undefined);
    },

    toggleBookmark: async (lessonId: string) => {
      const who = mine();
      if (who.no) return who.no;
      const saved = store.bookmarks.some((b) => b.studentId === who.id && b.lessonId === lessonId);
      const res = await api<{ saved: boolean }>(`/api/v1/me/bookmarks/${enc(lessonId)}`, { method: saved ? "DELETE" : "PUT" });
      if (!res.ok) return res;
      if (res.data.saved) put({ bookmarks: [{ _id: `bm_${lessonId}`, studentId: who.id, lessonId, createdAt: new Date().toISOString() }] });
      else put({ removeBookmark: { studentId: who.id, lessonId } });
      return ok(res.data.saved);
    },

    saveNote: async (lessonId: string, text: string) => {
      const who = mine();
      if (who.no) return who.no;
      const res = await api<{ _id?: string; lessonId: string; text: string; updatedAt?: string }>(`/api/v1/me/notes/${enc(lessonId)}`, { method: "PUT", body: { text } });
      if (!res.ok) return res;
      if (!res.data.text) put({ removeNote: { studentId: who.id, lessonId } });
      else put({ lessonNotes: [{ _id: res.data._id ?? `note_${lessonId}`, studentId: who.id, lessonId, text: res.data.text, updatedAt: res.data.updatedAt ?? new Date().toISOString() }] });
      return ok(undefined);
    },

    markNotificationsRead: async (ids: string[]) => {
      const no = denied(store, "signed_in");
      if (no) return no;
      if (!ids.length) return ok(undefined);
      store.markNotificationsRead(ids);
      const res = await api<{ marked: number }>("/api/v1/me/notifications/read", { method: "POST", body: { ids: ids.slice(0, 200) } });
      return res.ok ? ok(undefined) : res;
    },

    getQuiz: async (moduleId: string) => {
      const who = mine();
      if (who.no) return who.no;
      return api<QuizView>(`/api/v1/me/quizzes/${enc(moduleId)}`);
    },

    startQuiz: async (moduleId: string) => {
      const who = mine();
      if (who.no) return who.no;
      const res = await api<QuizView>(`/api/v1/me/quizzes/${enc(moduleId)}/start`, { method: "POST", body: {} });
      return res.ok ? ok({ open: res.data.open }) : res;
    },

    submitQuiz: async (input: { moduleId: string; answers: number[] }) => {
      const who = mine();
      if (who.no) return who.no;
      const v = parseInput(quizAnswersSchema, input);
      if (!v.ok) return v;
      const res = await api<{ attempt: QuizAttempt; unlockedNextModule?: CourseModule; review?: QuizReview; attemptsLeft: number | null; late?: boolean }>(
        `/api/v1/me/quizzes/${enc(v.data.moduleId)}/submit`,
        { method: "POST", body: { answers: v.data.answers } }
      );
      if (!res.ok) return res;
      put({ quizAttempts: [res.data.attempt] });
      return ok({ attempt: res.data.attempt, unlockedNextModule: res.data.unlockedNextModule, review: res.data.review, attemptsLeft: res.data.attemptsLeft });
    },

    submitPractical: async (input: { lessonId: string; projectUrl: string; notes: string; files?: UploadedFile[] }) => {
      const who = mine();
      if (who.no) return who.no;
      const v = parseInput(practicalSubmissionSchema, input);
      if (!v.ok) return v;
      const res = await api<PracticalSubmission & { resubmitted: boolean }>(`/api/v1/me/practicals/${enc(v.data.lessonId)}`, {
        method: "POST",
        body: { projectUrl: v.data.projectUrl, notes: v.data.notes, files: v.data.files },
      });
      if (!res.ok) return res;
      const { resubmitted, ...submission } = res.data;
      put({ submissions: [submission] });
      return ok({ resubmitted });
    },

    createSupportTicket: async (input: Parameters<LearningService["createSupportTicket"]>[0]) => {
      const who = mine();
      if (who.no) return who.no;
      const res = await api<SupportTicket>("/api/v1/me/support", { method: "POST", body: input });
      if (!res.ok) return res;
      put({ supportTickets: [res.data] });
      return ok(res.data);
    },
  } as LearningService;
}

/** `certificates.claimMyCertificate` on the API: gives back the certificate number, like the browser version. */
export function apiClaimMyCertificate(store: Store) {
  return async (courseId: string): Promise<Result<string>> => {
    const no = denied(store, "student");
    if (no) return no;
    const res = await api<Certificate>(`/api/v1/me/certificates/${enc(courseId)}/claim`, { method: "POST", body: {} });
    if (!res.ok) return res;
    store.upsertServerLearning({ certificates: [res.data] });
    return ok(res.data.certificateNo);
  };
}

/** `people.updateMyProfile` on the API. */
export function apiUpdateMyProfile(store: Store) {
  return async (patch: Record<string, string | undefined>): Promise<Result<undefined>> => {
    const no = denied(store, "student");
    if (no) return no;
    const body = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const res = await api<Student>("/api/v1/me/profile", { method: "PATCH", body });
    if (!res.ok) return res;
    store.upsertServerPeople({ students: [res.data] });
    return ok(undefined);
  };
}
