import type {
  ActivityDay,
  Bookmark,
  Certificate,
  LessonNote,
  LessonProgressDoc,
  ModuleOverride,
  NotificationRead,
  PracticalSubmission,
  QuizAttempt,
  SupportTicket,
} from "@/data/types";

/**
 * How the browser store takes in a student's learning records from the API (NEXT_PUBLIC_API_LEARNING=true).
 * The student gets only their own records: they replace that student's rows and leave everyone else's alone
 * (other students' rows in this browser are demo data the student never sees).
 */

export interface LearningSnapshot {
  lessonProgress: LessonProgressDoc[];
  bookmarks: Bookmark[];
  lessonNotes: LessonNote[];
  activityDays: ActivityDay[];
  moduleOverrides: ModuleOverride[];
  quizAttempts: QuizAttempt[];
  submissions: PracticalSubmission[];
  supportTickets: SupportTicket[];
  certificates: Certificate[];
  notificationReads: NotificationRead[];
}

export type LearningSlice = { [K in keyof LearningSnapshot]: LearningSnapshot[K] };

const STUDENT_LISTS = [
  "lessonProgress",
  "bookmarks",
  "lessonNotes",
  "activityDays",
  "moduleOverrides",
  "quizAttempts",
  "submissions",
  "supportTickets",
  "certificates",
] as const;

/** Server-only fields the browser doesn't keep. */
function clean<T extends object>(row: T): T {
  const out = { ...row } as Record<string, unknown>;
  const drop =
    "quizId" in out
      ? ["answers", "status", "startedAt", "deadlineAt", "late"] // quiz attempt
      : "watchedPercent" in out
        ? ["courseId"] // lesson progress
        : "projectUrl" in out
          ? ["batchId"] // practical
          : [];
  for (const k of drop) delete out[k];
  return out as T;
}

/** Replaces this student's (and this account's) learning rows with the server's. */
export function applyLearning<S extends LearningSlice>(prev: S, snap: LearningSnapshot, studentId: string, userId: string): S {
  const next = { ...prev };
  for (const key of STUDENT_LISTS) {
    const others = (prev[key] as { studentId: string }[]).filter((r) => r.studentId !== studentId);
    (next[key] as unknown[]) = [...(snap[key] as object[]).map(clean), ...others];
  }
  next.notificationReads = [...snap.notificationReads, ...prev.notificationReads.filter((r) => r.userId !== userId)];
  return next;
}

/** Puts records the API just saved into the store: same id replaces; one row per student and lesson. */
export function upsertLearning<S extends LearningSlice>(
  prev: S,
  recs: Partial<LearningSnapshot> & { removeBookmark?: { studentId: string; lessonId: string }; removeNote?: { studentId: string; lessonId: string } }
): S {
  const next = { ...prev };
  const put = <T extends { _id: string }>(rows: T[], incoming: T[] | undefined, same: (a: T, b: T) => boolean): T[] => {
    if (!incoming?.length) return rows;
    const fresh = incoming.map(clean);
    return [...fresh, ...rows.filter((r) => !fresh.some((f) => f._id === r._id || same(f, r)))];
  };
  const perLesson = (a: { studentId: string; lessonId: string }, b: { studentId: string; lessonId: string }) => a.studentId === b.studentId && a.lessonId === b.lessonId;
  const never = () => false;
  next.lessonProgress = put(prev.lessonProgress, recs.lessonProgress, perLesson);
  next.bookmarks = put(prev.bookmarks, recs.bookmarks, perLesson);
  next.lessonNotes = put(prev.lessonNotes, recs.lessonNotes, perLesson);
  next.submissions = put(prev.submissions, recs.submissions, perLesson);
  next.quizAttempts = put(prev.quizAttempts, recs.quizAttempts, never);
  next.supportTickets = put(prev.supportTickets, recs.supportTickets, never);
  next.certificates = put(prev.certificates, recs.certificates, (a, b) => a.studentId === b.studentId && a.courseId === b.courseId);
  next.activityDays = put(prev.activityDays, recs.activityDays, (a, b) => a.studentId === b.studentId && a.date === b.date);
  if (recs.removeBookmark) next.bookmarks = next.bookmarks.filter((b) => !perLesson(b, recs.removeBookmark!));
  if (recs.removeNote) next.lessonNotes = next.lessonNotes.filter((n) => !perLesson(n, recs.removeNote!));
  return next;
}
