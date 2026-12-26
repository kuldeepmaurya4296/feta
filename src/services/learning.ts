import type { CourseModule, QuizAttempt, QuizQuestion } from "@/data/types";
import type { QuizAccess } from "@/lib/learningRules";
import { fail, ok } from "@/lib/result";
import { parseInput, practicalReviewSchema, practicalSubmissionSchema, quizAnswersSchema } from "@/lib/schemas";
import { API_CLASSROOM, API_LEARNING } from "@/lib/demo";
import { me, run, wrap, type Store } from "./core";
import { apiTeaching } from "./classroomApi";
import { createApiLearningService } from "./learningApi";

/** A quiz question as students get it: no correct answer or explanation until the quiz is over. */
export type StudentQuizQuestion = Pick<QuizQuestion, "_id" | "question" | "options">;
export interface StudentQuiz {
  _id: string;
  title: string;
  description: string;
  passingScore: number;
  timeLimitMinutes: number;
  maxAttempts?: number;
  questions: StudentQuizQuestion[];
}
export type StudentQuizAccess = Omit<QuizAccess, "quiz"> & { quiz?: StudentQuiz };

/** Correct answers, shown only once the student passed or has no attempts left. */
export type QuizReview = Pick<QuizQuestion, "_id" | "correctIndex" | "explanation">[];

/** The attempt in progress (the API keeps it; the browser demo has none). */
export interface OpenQuizAttempt {
  _id: string;
  startedAt: string;
  deadlineAt?: string;
}

/**
 * Lesson progress, quizzes, practicals, bookmarks, notes and doubts.
 * API: /api/progress, /api/quizzes/:id (questions without answers), /api/quizzes/:id/attempts (graded on the server),
 * /api/practicals, /api/bookmarks, /api/notes, /api/support.
 */
export function createLearningService(store: Store) {
  const browser = createBrowserLearningService(store);
  const service = API_LEARNING ? createApiLearningService(store, browser) : browser;
  return API_CLASSROOM ? { ...service, ...apiTeaching(store) } : service;
}

export type LearningService = ReturnType<typeof createBrowserLearningService>;

function createBrowserLearningService(store: Store) {
  const toStudentQuiz = (access: QuizAccess): StudentQuizAccess => {
    const { quiz, ...rest } = access;
    return {
      ...rest,
      quiz: quiz && {
        _id: quiz._id,
        title: quiz.title,
        description: quiz.description,
        passingScore: quiz.passingScore,
        timeLimitMinutes: quiz.timeLimitMinutes,
        maxAttempts: quiz.maxAttempts,
        questions: quiz.questions.map(({ _id, question, options }) => ({ _id, question, options })),
      },
    };
  };
  const reviewFor = (studentId: string, moduleId: string): QuizReview | undefined => {
    const access = store.getQuizAccess(studentId, moduleId);
    const over = access.passed || access.attemptsLeft === 0;
    return over && access.quiz ? access.quiz.questions.map(({ _id, correctIndex, explanation }) => ({ _id, correctIndex, explanation })) : undefined;
  };

  return {
    // ---- Lessons ----
    /** The full lesson for the player. In the browser demo it is already in the store. */
    openLesson: (lessonId: string) =>
      run(store, "student", () => {
        const lesson = store.lessons.find((l) => l._id === lessonId);
        return lesson ? ok(lesson) : fail("not_found", "This lesson is not available.");
      }),
    saveLessonProgress: (lessonId: string, patch: Parameters<Store["saveLessonProgress"]>[2]) =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? store.saveLessonProgress(who.data.student._id, lessonId, patch) : who;
      }),
    markStepComplete: (lessonId: string, stepKey: string, allLessonStepKeys: string[]) =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? store.markStepComplete(who.data.student._id, lessonId, stepKey, allLessonStepKeys) : who;
      }),
    toggleBookmark: (lessonId: string) =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? store.toggleLessonBookmark(who.data.student._id, lessonId) : who;
      }),
    saveNote: (lessonId: string, text: string) =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? store.saveLessonNote(who.data.student._id, lessonId, text) : who;
      }),
    markNotificationsRead: wrap(store, "signed_in", "markNotificationsRead"),

    // ---- Quizzes ----
    /** The quiz for a module, without answers, plus whether the student can take it now. */
    getQuiz: (moduleId: string) =>
      run(store, "student", () => {
        const who = me(store);
        if (!who.ok) return who;
        return ok({ access: toStudentQuiz(store.getQuizAccess(who.data.student._id, moduleId)), review: reviewFor(who.data.student._id, moduleId) });
      }),

    /** Starts an attempt. With the API the clock runs on the server; here there is nothing to keep. */
    startQuiz: (moduleId: string) =>
      run(store, "student", () => {
        const who = me(store);
        if (!who.ok) return who;
        const access = store.getQuizAccess(who.data.student._id, moduleId);
        if (!access.quiz || !access.allowed) return fail("forbidden", access.reason || "This quiz can't be taken now.");
        return ok({ open: undefined as OpenQuizAttempt | undefined });
      }),

    /** Grades the answers (the server does this; the browser never needs the answer key). */
    submitQuiz: (input: { moduleId: string; answers: number[] }) =>
      run(store, "student", () => {
        const v = parseInput(quizAnswersSchema, input);
        if (!v.ok) return v;
        const who = me(store);
        if (!who.ok) return who;
        const studentId = who.data.student._id;
        const access = store.getQuizAccess(studentId, v.data.moduleId);
        if (!access.quiz || !access.allowed) return fail("forbidden", access.reason || "This quiz can't be taken now.");
        if (v.data.answers.length !== access.quiz.questions.length) return fail("invalid", "Answer every question first.");
        const res = store.submitQuizAttempt(studentId, access.quiz._id, v.data.answers);
        if (!res.attempt) return fail("forbidden", "This quiz can't be taken now.");
        // Work out the review from the attempt just made (state updates after this call).
        const attemptsLeft = access.attemptsLeft === null ? null : access.attemptsLeft - 1;
        const over = res.attempt.passed || access.passed || attemptsLeft === 0;
        const review: QuizReview | undefined = over
          ? access.quiz.questions.map(({ _id, correctIndex, explanation }) => ({ _id, correctIndex, explanation }))
          : undefined;
        return ok({ attempt: res.attempt as QuizAttempt, unlockedNextModule: res.unlockedNextModule as CourseModule | undefined, review, attemptsLeft });
      }),
    resetQuizAttempts: wrap(store, "assessments.manage", "resetQuizAttempts"),

    // ---- Practicals ----
    submitPractical: (input: { lessonId: string; projectUrl: string; notes: string; files?: Parameters<Store["submitPractical"]>[0]["files"] }) =>
      run(store, "student", () => {
        const v = parseInput(practicalSubmissionSchema, input);
        if (!v.ok) return v;
        const who = me(store);
        if (!who.ok) return who;
        const lesson = store.lessons.find((l) => l._id === v.data.lessonId);
        if (!lesson?.practicalPrompt) return fail("not_found", "This lesson has no practical.");
        if (!store.isStudentEnrolledInCourse(who.data.student._id, lesson.courseId)) return fail("forbidden", "You are not in this course.");
        const existing = store.submissions.find((s) => s.studentId === who.data.student._id && s.lessonId === lesson._id);
        if (existing && existing.status !== "needs_revision") return fail("conflict", "You already sent this practical.");
        if (existing) {
          store.resubmitPractical(existing._id, v.data.projectUrl, v.data.notes, v.data.files);
          return ok({ resubmitted: true });
        }
        store.submitPractical({
          studentId: who.data.student._id,
          lessonId: lesson._id,
          moduleId: lesson.moduleId,
          projectUrl: v.data.projectUrl,
          notes: v.data.notes,
          files: v.data.files,
        });
        return ok({ resubmitted: false });
      }),
    reviewPractical: (input: { submissionId: string; status: "approved" | "needs_revision"; feedback: string }) =>
      run(store, "practicals.review", () => {
        const v = parseInput(practicalReviewSchema, input);
        if (!v.ok) return v;
        if (v.data.status === "needs_revision" && !v.data.feedback) return fail("invalid", "Tell the student what to change.", "feedback");
        return store.reviewSubmission(v.data.submissionId, v.data.status, v.data.feedback);
      }),
    sendPracticalReminder: wrap(store, "practicals.review", "sendPracticalReminder"),

    // ---- Unlock overrides (staff) ----
    toggleStudentModuleOverride: wrap(store, "courses.manage", "toggleStudentModuleOverride"),

    // ---- Doubts & support ----
    createSupportTicket: (input: Omit<Parameters<Store["createSupportTicket"]>[0], "studentId">) =>
      run(store, "student", () => {
        const who = me(store);
        return who.ok ? store.createSupportTicket({ ...input, studentId: who.data.student._id }) : who;
      }),
    updateSupportTicket: wrap(store, "support.manage", "updateSupportTicket"),
  };
}
