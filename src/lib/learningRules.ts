import type { Course, CourseModule, Lesson, Quiz, QuizAttempt, StudentProgress } from "../data/types.ts";
import { previousModule } from "../data/lookup.ts";

/** A student's id with the progress the rules read (see StudentProgress). */
export type Learner = { _id: string } & Pick<
  StudentProgress,
  "completedLessonIds" | "unlockedModuleOverrides" | "lockedModuleOverrides"
>;

/** The lists the rules read from the store. */
interface LearningData {
  courses: Course[];
  modules: CourseModule[];
  lessons: Lesson[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
}

export interface ModuleAccess {
  unlocked: boolean;
  reason: string;
}

export interface QuizAccess {
  /** The module's quiz; undefined when it has no questions yet. */
  quiz?: Quiz;
  /** The student may start (or retake) the quiz now. */
  allowed: boolean;
  /** Why it can't be started; "" when allowed. */
  reason: string;
  blockedBy?: "no_quiz" | "module" | "lessons" | "attempts";
  passed: boolean;
  attemptsUsed: number;
  /** null = unlimited. */
  attemptsLeft: number | null;
  /** Best score so far, null before the first attempt. */
  best: number | null;
}

/** A quiz whose questions were all deleted counts as no quiz. */
const quizOf = (data: LearningData, moduleId: string) =>
  data.quizzes.find((q) => q.moduleId === moduleId && q.questions.length > 0);

const publishedLessons = (data: LearningData, moduleId: string) =>
  data.lessons.filter((l) => l.moduleId === moduleId && l.status !== "draft");

/** Can this student open the module? Admin overrides win, then the module's unlock rule. */
export function moduleAccess(data: LearningData, student: Learner | undefined, moduleId: string): ModuleAccess {
  const mod = data.modules.find((m) => m._id === moduleId);
  if (!mod || !student) return { unlocked: false, reason: "Module not found" };
  if (student.lockedModuleOverrides.includes(moduleId)) return { unlocked: false, reason: "Manually locked by Admin" };
  if (student.unlockedModuleOverrides.includes(moduleId)) return { unlocked: true, reason: "Unlocked by Admin" };
  if (mod.unlockRule === "open") return { unlocked: true, reason: "Open access" };
  if (mod.unlockRule === "manual_locked") return { unlocked: false, reason: "Locked by Admin for this batch" };

  const prev = previousModule(data.modules, mod);
  if (!prev) return { unlocked: true, reason: "First module" };

  if (mod.unlockRule === "quiz_gated") {
    const quiz = quizOf(data, prev._id);
    if (!quiz) return { unlocked: true, reason: "Previous module has no quiz" };
    const passed = data.quizAttempts.some((a) => a.studentId === student._id && a.moduleId === prev._id && a.passed);
    return passed
      ? { unlocked: true, reason: "Previous quiz passed" }
      : { unlocked: false, reason: `Pass the ${prev.title.split(":")[0]} quiz (${quiz.passingScore}%+) to unlock` };
  }

  const done = publishedLessons(data, prev._id).every((l) => student.completedLessonIds.includes(l._id));
  return done
    ? { unlocked: true, reason: "Previous module completed" }
    : { unlocked: false, reason: "Complete all lessons in the previous module to unlock" };
}

/**
 * Can this student take the module quiz now? In sequential courses every lesson of the
 * module comes first (someone who already tried the quiz may retry without redoing lessons).
 */
export function quizAccess(data: LearningData, student: Learner | undefined, moduleId: string): QuizAccess {
  const quiz = quizOf(data, moduleId);
  const attempts = quiz ? data.quizAttempts.filter((a) => a.studentId === student?._id && a.quizId === quiz._id) : [];
  const base = {
    quiz,
    passed: attempts.some((a) => a.passed),
    attemptsUsed: attempts.length,
    attemptsLeft: quiz?.maxAttempts ? Math.max(0, quiz.maxAttempts - attempts.length) : null,
    best: attempts.length ? Math.max(...attempts.map((a) => a.percentage)) : null,
  };
  if (!quiz) return { ...base, allowed: false, reason: "This module has no quiz yet", blockedBy: "no_quiz" };

  const access = moduleAccess(data, student, moduleId);
  if (!access.unlocked) return { ...base, allowed: false, reason: access.reason, blockedBy: "module" };

  if (base.attemptsLeft === 0) {
    return {
      ...base,
      allowed: false,
      reason: base.passed ? "Quiz passed. All attempts used" : "All attempts used. Ask your trainer for another try",
      blockedBy: "attempts",
    };
  }

  const course = data.courses.find((c) => c._id === quiz.courseId);
  if (attempts.length === 0 && (course?.progressionMode ?? "sequential") === "sequential") {
    const left = publishedLessons(data, moduleId).filter((l) => !student!.completedLessonIds.includes(l._id)).length;
    if (left > 0) {
      return {
        ...base,
        allowed: false,
        reason: `Finish ${left} more lesson${left === 1 ? "" : "s"} in this module first`,
        blockedBy: "lessons",
      };
    }
  }
  return { ...base, allowed: true, reason: "" };
}
