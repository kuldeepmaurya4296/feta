import type { LessonProgress, LessonProgressDoc, LessonStepType } from "@/data/types";
import { toISODate } from "@/data/lookup";
import { timeId } from "@/lib/ids";
import { fail, ok, type Result } from "@/lib/result";
import type { LMSState } from "../LMSContext";
import type { SliceContext } from "./types";

/** Adds today's activity day for the student once (drives the streak). */
function withActivityDay(prev: LMSState, studentId: string): LMSState["activityDays"] {
  const today = toISODate(new Date());
  return prev.activityDays.some((d) => d.studentId === studentId && d.date === today)
    ? prev.activityDays
    : [...prev.activityDays, { _id: timeId("day"), studentId, date: today }];
}

/** The student's progress row for a lesson, or a fresh one. */
function progressRow(prev: LMSState, studentId: string, lessonId: string): LessonProgressDoc {
  return (
    prev.lessonProgress.find((p) => p.studentId === studentId && p.lessonId === lessonId) ?? {
      _id: timeId("lp"),
      studentId,
      lessonId,
      watchedPercent: 0,
      completedSteps: [],
      updatedAt: new Date().toISOString(),
    }
  );
}

const upsert = (rows: LessonProgressDoc[], row: LessonProgressDoc) =>
  rows.some((r) => r._id === row._id) ? rows.map((r) => (r._id === row._id ? row : r)) : [...rows, row];

/** Lesson progress, bookmarks, notes, notification reads, module overrides and batch places. */
export function createLearningActions(ctx: SliceContext) {
  const { state, setState, actor, log, send } = ctx;

  const saveLessonProgress = (studentId: string, lessonId: string, patch: Partial<LessonProgress>) => {
    setState((prev) => {
      const row = progressRow(prev, studentId, lessonId);
      const next: LessonProgressDoc = {
        ...row,
        watchedPercent: Math.max(row.watchedPercent, patch.watchedPercent ?? 0),
        step: patch.step ?? row.step,
        positionSec: patch.positionSec ?? row.positionSec,
        updatedAt: new Date().toISOString(),
      };
      return { ...prev, lessonProgress: upsert(prev.lessonProgress, next), activityDays: withActivityDay(prev, studentId) };
    });
  };

  /** stepKey is "lessonId:step"; the lesson completes when every key in allLessonStepKeys is done. */
  const markStepComplete = (studentId: string, lessonId: string, stepKey: string, allLessonStepKeys: string[]) => {
    const step = stepKey.split(":")[1] as LessonStepType;
    setState((prev) => {
      const row = progressRow(prev, studentId, lessonId);
      const completedSteps = row.completedSteps.includes(step) ? row.completedSteps : [...row.completedSteps, step];
      const allDone =
        allLessonStepKeys.length > 0 && allLessonStepKeys.every((k) => completedSteps.includes(k.split(":")[1] as LessonStepType));
      const now = new Date().toISOString();
      const next: LessonProgressDoc = {
        ...row,
        completedSteps,
        completedAt: row.completedAt ?? (allDone ? now : undefined),
        updatedAt: now,
      };
      return { ...prev, lessonProgress: upsert(prev.lessonProgress, next), activityDays: withActivityDay(prev, studentId) };
    });
  };

  /** Returns true when the lesson is now saved. */
  const toggleLessonBookmark = (studentId: string, lessonId: string) => {
    const saved = state.bookmarks.some((b) => b.studentId === studentId && b.lessonId === lessonId);
    setState((prev) => ({
      ...prev,
      bookmarks: saved
        ? prev.bookmarks.filter((b) => !(b.studentId === studentId && b.lessonId === lessonId))
        : [{ _id: timeId("bm"), studentId, lessonId, createdAt: new Date().toISOString() }, ...prev.bookmarks],
    }));
    return !saved;
  };

  /** Empty text deletes the note. */
  const saveLessonNote = (studentId: string, lessonId: string, text: string) => {
    setState((prev) => {
      const others = prev.lessonNotes.filter((n) => !(n.studentId === studentId && n.lessonId === lessonId));
      const current = prev.lessonNotes.find((n) => n.studentId === studentId && n.lessonId === lessonId);
      return {
        ...prev,
        lessonNotes: text.trim()
          ? [
              ...others,
              { _id: current?._id ?? timeId("note"), studentId, lessonId, text: text.trim(), updatedAt: new Date().toISOString() },
            ]
          : others,
      };
    });
  };

  /** Marks notifications or alerts as seen for the signed-in user. */
  const markNotificationsRead = (ids: string[]) => {
    const userId = state.session?.userId;
    if (!userId || ids.length === 0) return;
    setState((prev) => {
      const seen = new Set(prev.notificationReads.filter((r) => r.userId === userId).map((r) => r.notificationId));
      const now = new Date().toISOString();
      const fresh = ids.filter((id) => !seen.has(id)).map((notificationId) => ({ _id: timeId("nr"), userId, notificationId, readAt: now }));
      return fresh.length ? { ...prev, notificationReads: [...prev.notificationReads, ...fresh] } : prev;
    });
  };

  const toggleStudentModuleOverride = (studentId: string, moduleId: string, action: "unlock" | "lock" | "clear") => {
    setState((prev) => {
      const others = prev.moduleOverrides.filter((o) => !(o.studentId === studentId && o.moduleId === moduleId));
      return {
        ...prev,
        moduleOverrides:
          action === "clear"
            ? others
            : [...others, { _id: timeId("mo"), studentId, moduleId, action, by: actor.name, at: new Date().toISOString() }],
      };
    });
  };

  /**
   * Puts a student in a batch for one of their courses (or takes them out with batchId "").
   * The course is the one the batch teaches that the student is enrolled in, unless given.
   */
  const assignBatch = (studentId: string, batchId: string, courseId?: string): Result<true> => {
    const batch = state.batches.find((b) => b._id === batchId);
    const mine = state.enrollments.filter((e) => e.studentId === studentId);
    const enrolment = courseId
      ? mine.find((e) => e.courseId === courseId)
      : batch
        ? mine.find((e) => batch.assignedCourseIds.includes(e.courseId))
        : undefined;
    if (!enrolment) {
      return fail(
        "invalid",
        batch ? "The student isn't enrolled in a course this batch teaches. Enrol them in the course first." : "Pick a course."
      );
    }
    if (batchId && batch && !batch.assignedCourseIds.includes(enrolment.courseId))
      return fail("invalid", "This batch doesn't teach that course.");
    setState((prev) => ({
      ...prev,
      enrollments: prev.enrollments.map((e) => (e._id === enrolment._id ? { ...e, batchId: batchId || undefined } : e)),
    }));
    const student = state.students.find((s) => s._id === studentId);
    const course = state.courses.find((c) => c._id === enrolment.courseId);
    log(
      "enrollment",
      enrolment._id,
      batchId ? "batch_assigned" : "batch_removed",
      batchId
        ? `Put ${student?.name ?? "student"} in batch ${batch?.code ?? batchId} for ${course?.title ?? "course"}`
        : `Took ${student?.name ?? "student"} out of their batch for ${course?.title ?? "course"}`
    );
    if (batchId && batch && student) {
      send(
        "batch_assigned",
        { name: student.name, email: student.email, phone: student.phone, studentId },
        {
          subject: `Your FETA batch: ${batch.name}`,
          body: `Hi ${student.name}, you are in batch ${batch.name} (${batch.code}) for ${course?.title ?? "your course"}. Classes start ${batch.startDate}, ${batch.timing}. — ${state.academy.shortName}`,
        }
      );
    }
    return ok(true);
  };

  return {
    saveLessonProgress,
    markStepComplete,
    toggleLessonBookmark,
    saveLessonNote,
    markNotificationsRead,
    toggleStudentModuleOverride,
    assignBatch,
  };
}

export type LearningActions = ReturnType<typeof createLearningActions>;
