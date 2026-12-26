import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import type {
  Certificate,
  CourseModule,
  Lesson,
  LessonProgressDoc,
  LessonStepType,
  PracticalSubmission,
  Quiz,
  QuizAttempt,
  SupportTicket,
  UploadedFile,
} from "@/data/types";
import { nextModule, practicalDueDate, requiresAttendance } from "@/data/lookup";
import { DEFAULT_PRACTICAL_DUE_DAYS } from "@/data/options";
import { moduleAccess, quizAccess, type Learner, type QuizAccess } from "@/lib/learningRules";
import { fail, ok, type Result } from "@/lib/result";
import { optionalText, optionalUrl, practicalSubmissionSchema, uploadedFileSchema } from "@/lib/schemas";
import { getLessonSteps } from "@/lib/utils";
import { phoneDigits, validateIndianPhone } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import { withTransaction } from "../db/client";
import { col, type QuizAttemptDoc } from "../db/collections";
import { nextNumber } from "../db/counters";
import { apiLearningOn } from "../env";
import { HttpError } from "../http/errors";
import { newId } from "../ids";
import { asResult, audit, indiaDate, nowIso } from "./common";
import { feeState } from "./payments";

/**
 * A student's own learning (04-rest-api.md "Learning"): lesson bodies behind the unlock rules, progress and
 * steps, bookmarks, notes, notification reads, quizzes graded here, practicals, doubts, profile and the
 * certificate of a recorded course.
 *
 * The unlock and quiz rules are the browser's own (`src/lib/learningRules.ts`), fed from the database, so the
 * page and the server always agree. The browser never gets a quiz's answers before the quiz is over.
 */

export function whenLearningOn<T>(fn: () => Promise<Result<T> | Response>): Promise<Result<T> | Response> {
  return apiLearningOn() ? fn() : Promise.resolve(fail("unavailable", "This isn't open on this site yet."));
}

const studentId = (user: SessionUser) => {
  if (!user.studentId) throw new HttpError("forbidden", "This is for students only.");
  return user.studentId;
};

/** Seconds a late quiz answer is still accepted after the time limit (the page submits at 0:00). */
export const QUIZ_GRACE_SECONDS = 30;

// ---------------------------------------------------------------------------------------------------------
// What the rules read, for one student in one course
// ---------------------------------------------------------------------------------------------------------

export interface CourseView {
  course: { _id: string; title: string; format: string; progressionMode?: string; certificateEnabled?: boolean };
  modules: CourseModule[];
  lessons: Pick<Lesson, "_id" | "moduleId" | "courseId" | "status" | "practicalPrompt" | "title" | "order" | "dayNumber" | "practicalDueDays">[];
  quizzes: Quiz[];
  attempts: QuizAttempt[];
  learner: Learner;
}

export async function enrolled(student: string, courseId: string) {
  const [enrollment, me] = await Promise.all([
    col("enrollments").findOne({ studentId: student, courseId }, { projection: { _id: 1, batchId: 1, enrolledAt: 1 } }),
    col("students").findOne({ _id: student }, { projection: { status: 1 } }),
  ]);
  if (!me || me.status === "dropped") throw new HttpError("forbidden", "Your enrolment is closed. Please contact the FETA front desk.");
  if (!enrollment) throw new HttpError("forbidden", "You are not enrolled in this course.");
  return enrollment;
}

export async function courseView(student: string, courseId: string): Promise<CourseView> {
  const [course, modules, lessons, quizzes] = await Promise.all([
    col("courses").findOne({ _id: courseId }, { projection: { title: 1, format: 1, progressionMode: 1, certificateEnabled: 1 } }),
    col("modules").find({ courseId }).toArray(),
    col("lessons").find({ courseId }, { projection: { moduleId: 1, courseId: 1, status: 1, practicalPrompt: 1, title: 1, order: 1, dayNumber: 1, practicalDueDays: 1 } }).toArray(),
    col("quizzes").find({ courseId }).toArray(),
  ]);
  if (!course) throw new HttpError("not_found", "This course is not available.");
  const moduleIds = modules.map((m) => m._id);
  const [attempts, done, overrides] = await Promise.all([
    col("quizAttempts").find({ studentId: student, moduleId: { $in: moduleIds }, status: { $ne: "in_progress" } }).toArray(),
    col("lessonProgress").find({ studentId: student, courseId, completedAt: { $exists: true } }, { projection: { lessonId: 1 } }).toArray(),
    col("moduleOverrides").find({ studentId: student, moduleId: { $in: moduleIds } }).toArray(),
  ]);
  return {
    course: course as CourseView["course"],
    modules,
    lessons,
    quizzes,
    attempts,
    learner: {
      _id: student,
      completedLessonIds: done.map((d) => d.lessonId),
      unlockedModuleOverrides: overrides.filter((o) => o.action === "unlock").map((o) => o.moduleId),
      lockedModuleOverrides: overrides.filter((o) => o.action === "lock").map((o) => o.moduleId),
    },
  };
}

export const rulesData = (v: CourseView) => ({
  courses: [v.course as never],
  modules: v.modules,
  lessons: v.lessons as Lesson[],
  quizzes: v.quizzes,
  quizAttempts: v.attempts,
});

/** The lesson, if the student may open it: enrolled, published, module unlocked. */
async function openLessonFor(student: string, lessonId: string) {
  const lesson = await col("lessons").findOne({ _id: lessonId });
  if (!lesson || lesson.status === "draft") throw new HttpError("not_found", "This lesson is not available.");
  const enrollment = await enrolled(student, lesson.courseId);
  const view = await courseView(student, lesson.courseId);
  const access = moduleAccess(rulesData(view), view.learner, lesson.moduleId);
  if (!access.unlocked) throw new HttpError("forbidden", access.reason || "This module is locked.");
  return { lesson, enrollment, view };
}

// ---------------------------------------------------------------------------------------------------------
// Lessons, progress, bookmarks, notes, notification reads
// ---------------------------------------------------------------------------------------------------------

export function lessonForStudent(user: SessionUser, lessonId: string): Promise<Result<Lesson>> {
  return asResult(async () => ok((await openLessonFor(studentId(user), lessonId)).lesson));
}

/** One activity day per student per IST date (the streak). */
async function touchActivity(student: string) {
  const date = indiaDate();
  await col("activityDays").updateOne({ studentId: student, date }, { $setOnInsert: { _id: newId(), studentId: student, date } }, { upsert: true });
}

const STEP_TYPES = ["prequiz", "video", "pdf", "notes", "practical"] as const;
/** The player saves every few seconds at most; this only stops a runaway loop. */
export const PROGRESS_LIMIT = { name: "lesson-progress", limit: 120, windowSec: 60 } as const;

export const progressInput = z.strictObject({
  step: z.enum(STEP_TYPES).optional(),
  watchedPercent: z.number().min(0).max(100).optional(),
  positionSec: z.number().min(0).max(24 * 60 * 60).optional(),
});
export const stepInput = z.strictObject({ step: z.enum(STEP_TYPES) });

/** Upsert of the resume point; the watched percent only goes up. */
export function saveProgress(user: SessionUser, lessonId: string, input: z.infer<typeof progressInput>): Promise<Result<LessonProgressDoc>> {
  return asResult(async () => {
    const student = studentId(user);
    const { lesson } = await openLessonFor(student, lessonId);
    const now = nowIso();
    const row = await col("lessonProgress").findOneAndUpdate(
      { studentId: student, lessonId },
      {
        $setOnInsert: { _id: newId(), studentId: student, lessonId, courseId: lesson.courseId, completedSteps: [] },
        $max: { watchedPercent: Math.round(input.watchedPercent ?? 0) },
        $set: {
          updatedAt: now,
          ...(input.step ? { step: input.step } : {}),
          ...(input.positionSec !== undefined ? { positionSec: Math.round(input.positionSec) } : {}),
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    await touchActivity(student);
    return ok(row as LessonProgressDoc);
  });
}

/**
 * Marks one step done. The lesson's steps come from the lesson itself, never from the page, and the lesson
 * is complete (which can open the next module) once every one of them is done.
 */
export function completeStep(user: SessionUser, lessonId: string, input: z.infer<typeof stepInput>): Promise<Result<LessonProgressDoc>> {
  return asResult(async () => {
    const student = studentId(user);
    const { lesson } = await openLessonFor(student, lessonId);
    const steps = getLessonSteps(lesson).map((s) => s.type as LessonStepType);
    if (!steps.includes(input.step)) throw new HttpError("invalid", "This lesson has no such step.", "step");
    // A practical step is done once the practical is sent.
    if (input.step === "practical" && !(await col("submissions").findOne({ studentId: student, lessonId }, { projection: { _id: 1 } })))
      throw new HttpError("invalid", "Send your practical first.", "step");
    const now = nowIso();
    let row = await col("lessonProgress").findOneAndUpdate(
      { studentId: student, lessonId },
      {
        $setOnInsert: { _id: newId(), studentId: student, lessonId, courseId: lesson.courseId, watchedPercent: input.step === "video" ? 100 : 0 },
        $addToSet: { completedSteps: input.step },
        $set: { updatedAt: now },
      },
      { upsert: true, returnDocument: "after" }
    );
    if (row && !row.completedAt && steps.every((s) => row!.completedSteps.includes(s))) {
      row = (await col("lessonProgress").findOneAndUpdate(
        { _id: row._id, completedAt: { $exists: false } },
        { $set: { completedAt: now } },
        { returnDocument: "after" }
      )) ?? (await col("lessonProgress").findOne({ _id: row._id }));
    }
    await touchActivity(student);
    return ok(row as LessonProgressDoc);
  });
}

async function lessonOfMyCourse(student: string, lessonId: string) {
  const lesson = await col("lessons").findOne({ _id: lessonId }, { projection: { courseId: 1, status: 1 } });
  if (!lesson || lesson.status === "draft") throw new HttpError("not_found", "This lesson is not available.");
  await enrolled(student, lesson.courseId);
  return lesson;
}

export function setBookmark(user: SessionUser, lessonId: string, saved: boolean): Promise<Result<{ saved: boolean }>> {
  return asResult(async () => {
    const student = studentId(user);
    await lessonOfMyCourse(student, lessonId);
    if (saved) {
      await col("bookmarks").updateOne(
        { studentId: student, lessonId },
        { $setOnInsert: { _id: newId(), studentId: student, lessonId, createdAt: nowIso() } },
        { upsert: true }
      );
    } else {
      await col("bookmarks").deleteOne({ studentId: student, lessonId });
    }
    return ok({ saved });
  });
}

export const noteInput = z.strictObject({ text: z.string().max(5000, "Keep the note under 5,000 characters.") });

/** Plain text, shown as text. Empty deletes the note. */
export function saveNote(user: SessionUser, lessonId: string, input: z.infer<typeof noteInput>) {
  return asResult(async () => {
    const student = studentId(user);
    await lessonOfMyCourse(student, lessonId);
    const text = input.text.trim();
    if (!text) {
      await col("lessonNotes").deleteOne({ studentId: student, lessonId });
      return ok({ lessonId, text: "" });
    }
    const note = await col("lessonNotes").findOneAndUpdate(
      { studentId: student, lessonId },
      { $setOnInsert: { _id: newId(), studentId: student, lessonId }, $set: { text, updatedAt: nowIso() } },
      { upsert: true, returnDocument: "after" }
    );
    return ok(note!);
  });
}

export const readInput = z.strictObject({ ids: z.array(z.string().min(1).max(120)).min(1).max(200) });

/** Marks notifications seen for this account; already-seen ones are left as they were. */
export async function markRead(user: SessionUser, input: z.infer<typeof readInput>): Promise<Result<{ marked: number }>> {
  const readAt = nowIso();
  const res = await col("notificationReads").bulkWrite(
    [...new Set(input.ids)].map((notificationId) => ({
      updateOne: {
        filter: { userId: user.userId, notificationId },
        update: { $setOnInsert: { _id: newId(), userId: user.userId, notificationId, readAt } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  return ok({ marked: res.upsertedCount });
}

// ---------------------------------------------------------------------------------------------------------
// Quizzes
// ---------------------------------------------------------------------------------------------------------

export interface StudentQuizView {
  access: Omit<QuizAccess, "quiz"> & {
    quiz?: Pick<Quiz, "_id" | "title" | "description" | "passingScore" | "timeLimitMinutes" | "maxAttempts"> & {
      questions: { _id: string; question: string; options: string[] }[];
    };
  };
  /** Correct answers, once the student passed or has no attempts left. */
  review?: { _id: string; correctIndex: number; explanation?: string }[];
  /** The attempt in progress, if one is open. */
  open?: { _id: string; startedAt: string; deadlineAt?: string };
}

const publicAttempt = (a: QuizAttemptDoc): QuizAttempt => ({
  _id: a._id,
  studentId: a.studentId,
  quizId: a.quizId,
  moduleId: a.moduleId,
  score: a.score,
  totalQuestions: a.totalQuestions,
  percentage: a.percentage,
  passed: a.passed,
  attemptedAt: a.attemptedAt,
});

function studentView(access: QuizAccess, open?: QuizAttemptDoc | null): StudentQuizView {
  const { quiz, ...rest } = access;
  const over = access.passed || access.attemptsLeft === 0;
  return {
    access: {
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
    },
    ...(over && quiz ? { review: quiz.questions.map(({ _id, correctIndex, explanation }) => ({ _id, correctIndex, explanation })) } : {}),
    ...(open ? { open: { _id: open._id, startedAt: open.startedAt!, ...(open.deadlineAt ? { deadlineAt: open.deadlineAt } : {}) } } : {}),
  };
}

function grade(quiz: Quiz, answers: number[]) {
  const score = quiz.questions.filter((q, i) => answers[i] === q.correctIndex).length;
  const percentage = Math.round((score / quiz.questions.length) * 100);
  return { score, totalQuestions: quiz.questions.length, percentage, passed: percentage >= quiz.passingScore };
}

const pastGrace = (a: QuizAttemptDoc, now = Date.now()) => Boolean(a.deadlineAt && now > Date.parse(a.deadlineAt) + QUIZ_GRACE_SECONDS * 1000);

/** An open attempt whose time ran out long ago (the tab was closed) is scored as it was: no answers. */
async function closeIfExpired(open: QuizAttemptDoc | null, quiz: Quiz) {
  if (!open || !pastGrace(open)) return open;
  const blank = quiz.questions.map(() => -1);
  await col("quizAttempts").updateOne(
    { _id: open._id, status: "in_progress" },
    { $set: { status: "submitted", answers: blank, attemptedAt: open.deadlineAt!, late: true, ...grade(quiz, blank) } }
  );
  return null;
}

async function moduleQuiz(student: string, moduleId: string) {
  const mod = await col("modules").findOne({ _id: moduleId }, { projection: { courseId: 1 } });
  if (!mod) throw new HttpError("not_found", "This module is not available.");
  await enrolled(student, mod.courseId);
  const view = await courseView(student, mod.courseId);
  const quiz = view.quizzes.find((q) => q.moduleId === moduleId && q.questions.length > 0);
  let open = quiz ? await col("quizAttempts").findOne({ studentId: student, quizId: quiz._id, status: "in_progress" }) : null;
  if (quiz) open = await closeIfExpired(open, quiz);
  if (quiz && open === null) {
    // Closing it may have used an attempt.
    view.attempts = await col("quizAttempts").find({ studentId: student, moduleId: { $in: view.modules.map((m) => m._id) }, status: { $ne: "in_progress" } }).toArray();
  }
  return { view, quiz, open, access: quizAccess(rulesData(view), view.learner, moduleId) };
}

export function getQuiz(user: SessionUser, moduleId: string): Promise<Result<StudentQuizView>> {
  return asResult(async () => {
    const { access, open } = await moduleQuiz(studentId(user), moduleId);
    return ok(studentView(access, open));
  });
}

/** Starts (or gives back) the one open attempt; the clock starts here, on the server. */
export function startQuiz(user: SessionUser, moduleId: string): Promise<Result<StudentQuizView>> {
  return asResult(async () => {
    const student = studentId(user);
    const { access, quiz, open } = await moduleQuiz(student, moduleId);
    if (open) return ok(studentView(access, open));
    if (!quiz || !access.allowed) throw new HttpError("forbidden", access.reason || "This quiz can't be taken now.");
    const started = new Date();
    const doc: QuizAttemptDoc = {
      _id: newId(),
      studentId: student,
      quizId: quiz._id,
      moduleId,
      score: 0,
      totalQuestions: quiz.questions.length,
      percentage: 0,
      passed: false,
      attemptedAt: started.toISOString(),
      status: "in_progress",
      startedAt: started.toISOString(),
      ...(quiz.timeLimitMinutes > 0 ? { deadlineAt: new Date(started.getTime() + quiz.timeLimitMinutes * 60_000).toISOString() } : {}),
    };
    try {
      await col("quizAttempts").insertOne(doc);
      return ok(studentView(access, doc));
    } catch (e) {
      // Another tab started it at the same moment: one open attempt per quiz (partial unique index).
      if ((e as { code?: number }).code !== 11000) throw e;
      return ok(studentView(access, await col("quizAttempts").findOne({ studentId: student, quizId: quiz._id, status: "in_progress" })));
    }
  });
}

export const submitInput = z.strictObject({ answers: z.array(z.number().int().min(-1).max(20)).max(200) });

export interface QuizResult {
  attempt: QuizAttempt;
  unlockedNextModule?: CourseModule;
  review?: StudentQuizView["review"];
  attemptsLeft: number | null;
  late?: boolean;
}

/**
 * Grades the open attempt once: a second submit (double click, two tabs) finds it closed and gets the same
 * result. Answers sent after the time limit and its grace are not counted.
 */
export function submitQuiz(user: SessionUser, moduleId: string, input: z.infer<typeof submitInput>): Promise<Result<QuizResult>> {
  return asResult(async () => {
    const student = studentId(user);
    const mod = await col("modules").findOne({ _id: moduleId }, { projection: { courseId: 1 } });
    if (!mod) throw new HttpError("not_found", "This module is not available.");
    await enrolled(student, mod.courseId);
    const quiz = await col("quizzes").findOne({ moduleId });
    if (!quiz || quiz.questions.length === 0) throw new HttpError("not_found", "This module has no quiz yet.");
    const before = await courseView(student, mod.courseId);
    const next = nextModule(before.modules, before.modules.find((m) => m._id === moduleId)!);
    const nextWasOpen = next ? moduleAccess(rulesData(before), before.learner, next._id).unlocked : true;

    const open = await col("quizAttempts").findOne({ studentId: student, quizId: quiz._id, status: "in_progress" });
    let attempt: QuizAttemptDoc | null = null;
    let late = false;
    if (open) {
      if (input.answers.length !== quiz.questions.length) throw new HttpError("invalid", "Answer every question first.", "answers");
      late = pastGrace(open);
      const answers = late ? quiz.questions.map(() => -1) : input.answers;
      attempt = await col("quizAttempts").findOneAndUpdate(
        { _id: open._id, status: "in_progress" },
        { $set: { status: "submitted", answers, attemptedAt: late ? open.deadlineAt! : nowIso(), ...(late ? { late: true } : {}), ...grade(quiz, answers) } },
        { returnDocument: "after" }
      );
    }
    // Already graded by the other click: give back that result.
    attempt ??= await col("quizAttempts").findOne({ studentId: student, quizId: quiz._id, status: "submitted" }, { sort: { attemptedAt: -1 } });
    if (!attempt || (!open && Date.now() - Date.parse(attempt.attemptedAt) > 60_000))
      throw new HttpError("conflict", "Start the quiz first.");

    const after = await courseView(student, mod.courseId);
    const access = quizAccess(rulesData(after), after.learner, moduleId);
    const opened = next && !nextWasOpen && moduleAccess(rulesData(after), after.learner, next._id).unlocked ? next : undefined;
    const view = studentView(access);
    return ok({
      attempt: publicAttempt(attempt),
      ...(opened ? { unlockedNextModule: opened } : {}),
      ...(view.review ? { review: view.review } : {}),
      attemptsLeft: access.attemptsLeft,
      ...(late || attempt.late ? { late: true } : {}),
    });
  });
}

// ---------------------------------------------------------------------------------------------------------
// Practicals
// ---------------------------------------------------------------------------------------------------------

export const practicalInput = z.strictObject({
  projectUrl: optionalUrl,
  notes: optionalText(2000),
  files: z.array(uploadedFileSchema.extend({ name: z.string().min(1).max(200), url: z.string().min(1).max(1_000_000) })).max(3, "Attach up to 3 files.").default([]),
});

const FILE_LINK = /^\/api\/v1\/files\/([a-f0-9]{24})$/;
const DOC_DATA_URL = /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;
const MAX_DOC_DATA_URL = 1_000_000;

/** A file is the student's own practical upload, or a small photo or PDF sent with the form. */
async function practicalFiles(user: SessionUser, files: UploadedFile[]): Promise<UploadedFile[]> {
  const out: UploadedFile[] = [];
  for (const f of files) {
    const link = FILE_LINK.exec(f.url);
    if (link) {
      const upload = await col("uploads").findOne({ _id: link[1], uploadedBy: user.userId, purpose: "practical", status: "complete" }, { projection: { _id: 1 } });
      if (!upload) throw new HttpError("invalid", "Attach the file again.", "files");
    } else if (!(f.url.length <= MAX_DOC_DATA_URL && DOC_DATA_URL.test(f.url))) {
      throw new HttpError("invalid", "Attach a photo or a PDF under 700 KB, or add a link instead.", "files");
    }
    out.push({ name: f.name.slice(0, 200), url: f.url, ...(f.sizeBytes ? { sizeBytes: f.sizeBytes } : {}), ...(f.type ? { type: f.type.slice(0, 100) } : {}) });
  }
  return out;
}

/** First send, or a resend after "needs changes". Due date is fixed on the first send; late is worked out here. */
export function submitPractical(user: SessionUser, lessonId: string, input: z.infer<typeof practicalInput>): Promise<Result<PracticalSubmission & { resubmitted: boolean }>> {
  return asResult(async (): Promise<Result<PracticalSubmission & { resubmitted: boolean }>> => {
    const student = studentId(user);
    const v = practicalSubmissionSchema.safeParse({ ...input, lessonId });
    if (!v.success) throw new HttpError("invalid", v.error.issues[0]?.message ?? "Check the form.", "projectUrl");
    const { lesson, enrollment } = await openLessonFor(student, lessonId);
    if (!lesson.practicalPrompt) throw new HttpError("not_found", "This lesson has no practical.");
    const files = await practicalFiles(user, v.data.files);
    const now = nowIso();
    const existing = await col("submissions").findOne({ studentId: student, lessonId });
    if (existing) {
      const updated = await col("submissions").findOneAndUpdate(
        { _id: existing._id, status: "needs_revision" },
        { $set: { projectUrl: v.data.projectUrl, notes: v.data.notes, files, status: "pending", submittedAt: now }, $inc: { attempt: 1 } },
        { returnDocument: "after" }
      );
      if (!updated) throw new HttpError("conflict", "You already sent this practical.");
      return ok({ ...updated, resubmitted: true });
    }
    const batch = enrollment.batchId ? await col("batches").findOne({ _id: enrollment.batchId }, { projection: { startDate: 1, holidays: 1 } }) : null;
    const dueDate = practicalDueDate(lesson, DEFAULT_PRACTICAL_DUE_DAYS, batch ?? undefined, enrollment.enrolledAt);
    const doc: PracticalSubmission & { batchId?: string } = {
      _id: newId(),
      studentId: student,
      lessonId,
      moduleId: lesson.moduleId,
      projectUrl: v.data.projectUrl,
      notes: v.data.notes,
      files,
      status: "pending",
      ...(dueDate ? { dueDate, late: indiaDate() > dueDate } : {}),
      attempt: 1,
      submittedAt: now,
      ...(enrollment.batchId ? { batchId: enrollment.batchId } : {}),
    };
    try {
      await col("submissions").insertOne(doc);
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw new HttpError("conflict", "You already sent this practical.");
      throw e;
    }
    return ok({ ...doc, resubmitted: false });
  });
}

// ---------------------------------------------------------------------------------------------------------
// Doubts and support
// ---------------------------------------------------------------------------------------------------------

export const ticketInput = z.strictObject({
  courseId: z.string().min(1).max(100),
  type: z.enum(["extended_support", "doubt"]),
  lessonId: z.string().min(1).max(100).optional(),
  topic: z.string().trim().min(1, "Add a topic.").max(150),
  message: z.string().trim().min(1, "Write your question.").max(2000),
  preferredDate: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
});
export const TICKET_LIMIT = { name: "support-ticket", limit: 10, windowSec: 24 * 60 * 60 } as const;

export async function myTickets(user: SessionUser): Promise<Result<SupportTicket[]>> {
  return ok(await col("supportTickets").find({ studentId: studentId(user) }).sort({ createdAt: -1 }).limit(200).toArray());
}

export function createTicket(user: SessionUser, input: z.infer<typeof ticketInput>): Promise<Result<SupportTicket>> {
  return asResult(async () => {
    const student = studentId(user);
    await enrolled(student, input.courseId);
    if (input.lessonId) {
      const lesson = await col("lessons").findOne({ _id: input.lessonId, courseId: input.courseId }, { projection: { _id: 1 } });
      if (!lesson) throw new HttpError("invalid", "That lesson isn't in this course.", "lessonId");
    }
    const { preferredDate, lessonId, ...rest } = input;
    const ticket: SupportTicket = {
      _id: newId(),
      studentId: student,
      ...rest,
      ...(lessonId ? { lessonId } : {}),
      ...(preferredDate ? { preferredDate } : {}),
      status: "open",
      createdAt: nowIso(),
    };
    await col("supportTickets").insertOne(ticket);
    return ok(ticket);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------------------------------------

const PHOTO = /^(\/api\/v1\/files\/[a-f0-9]{24}|https:\/\/\S{1,500}|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,400000})$/;
export const profileInput = z.strictObject({
  phone: z.string().trim().max(20).optional(),
  city: z.string().trim().max(100).optional(),
  education: z.string().trim().max(150).optional(),
  currentRole: z.string().trim().max(50).optional(),
  careerGoal: z.string().trim().max(500).optional(),
  address: z.string().trim().max(300).optional(),
  dob: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  gender: z.string().trim().max(30).optional(),
  guardianName: z.string().trim().max(100).optional(),
  guardianPhone: z.string().trim().max(20).optional(),
  photoUrl: z.union([z.literal(""), z.string().regex(PHOTO, "Choose the photo again: a JPG, PNG or WebP picture.")]).optional(),
});

/** Only the fields the profile page edits. A new phone must be free; the login uses it too. */
export function updateMyProfile(user: SessionUser, input: z.infer<typeof profileInput>) {
  return asResult(async () => {
    const student = studentId(user);
    const patch: Record<string, string> = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as Record<string, string>;
    if (patch.phone !== undefined) {
      if (validateIndianPhone(patch.phone)) throw new HttpError("invalid", "Enter a 10-digit mobile number.", "phone");
      patch.phone = phoneDigits(patch.phone);
      const taken = await col("students").findOne({ phone: patch.phone, _id: { $ne: student } }, { projection: { _id: 1 } });
      if (taken) throw new HttpError("conflict", "Another student already uses this phone number.", "phone");
    }
    if (patch.guardianPhone && validateIndianPhone(patch.guardianPhone))
      throw new HttpError("invalid", "Enter a 10-digit mobile number or leave it blank.", "guardianPhone");
    if (!Object.keys(patch).length) throw new HttpError("invalid", "Nothing to save.");
    const updated = await withTransaction(async (session) => {
      const doc = await col("students").findOneAndUpdate({ _id: student }, { $set: patch }, { session, returnDocument: "after", projection: { nameLower: 0 } });
      if (!doc) throw new HttpError("not_found", "Student not found.");
      if (patch.phone) await col("users").updateOne({ _id: user.userId }, { $set: { phone: patch.phone } }, { session });
      await audit(user, { entity: "student", entityId: student, action: "profile_updated", summary: `Updated own profile (${Object.keys(patch).join(", ")})` }, session);
      return doc;
    });
    return ok(updated);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Certificate of a recorded course
// ---------------------------------------------------------------------------------------------------------

/** Like the printed codes ("7KQ-29D"): 36^6 combinations from a secure random source. */
export function verifyCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const pick = () => Array.from({ length: 3 }, () => chars[randomInt(chars.length)]).join("");
  return `${pick()}-${pick()}`;
}

/** The checks the browser shows (getCertificateStatus), for a recorded course: quizzes, practicals, fees. */
async function certificateProblems(student: string, view: CourseView): Promise<string[]> {
  const problems: string[] = [];
  const quizModules = view.modules.filter((m) => view.quizzes.some((q) => q.moduleId === m._id && q.questions.length > 0));
  const passed = quizModules.filter((m) => view.attempts.some((a) => a.moduleId === m._id && a.passed)).length;
  if (passed < quizModules.length) problems.push(`${passed} of ${quizModules.length} quizzes passed`);
  const moduleIds = new Set(view.modules.map((m) => m._id));
  const subs = (await col("submissions").find({ studentId: student }, { projection: { lessonId: 1, moduleId: 1, status: 1 } }).toArray()).filter((s) => moduleIds.has(s.moduleId));
  const practicalLessons = view.lessons.filter((l) => Boolean(l.practicalPrompt));
  const approved = new Set(subs.filter((s) => s.status === "approved").map((s) => s.lessonId));
  const allApproved = practicalLessons.length
    ? practicalLessons.every((l) => approved.has(l._id))
    : subs.every((s) => s.status === "approved");
  if (!allApproved) problems.push("practicals not all approved");
  const fee = await feeState(student, view.course._id);
  if (fee.due > 0) problems.push("fee not cleared");
  return problems;
}

export function claimCertificate(user: SessionUser, courseId: string): Promise<Result<Certificate>> {
  return asResult(async () => {
    const student = studentId(user);
    const enrollment = await enrolled(student, courseId);
    const existing = await col("certificates").findOne({ studentId: student, courseId });
    if (existing) return ok(existing);
    const view = await courseView(student, courseId);
    if (requiresAttendance(view.course as never)) throw new HttpError("forbidden", "The centre issues certificates for classroom and live courses.");
    if (view.course.certificateEnabled === false) throw new HttpError("forbidden", "This course has no certificate.");
    const problems = await certificateProblems(student, view);
    if (problems.length) throw new HttpError("forbidden", `Finish every lesson, quiz and practical first (${problems.join("; ")}).`);
    const now = new Date();
    try {
      const cert = await withTransaction(async (session) => {
        const doc: Certificate = {
          _id: newId(),
          certificateNo: await nextNumber("certificate", String(now.getFullYear()), { session }),
          studentId: student,
          courseId,
          enrollmentId: enrollment._id,
          issuedAt: indiaDate(now),
          verifyCode: verifyCode(),
          createdAt: now.toISOString(),
        };
        await col("certificates").insertOne(doc, { session });
        await audit(user, { entity: "certificate", entityId: doc._id, action: "claimed", summary: `Claimed ${doc.certificateNo} for ${view.course.title}` }, session);
        return doc;
      }, { inLine: "numbers" });
      return ok(cert);
    } catch (e) {
      // Two clicks at once: the other one made it (one certificate per student and course).
      if ((e as { code?: number }).code === 11000) {
        const made = await col("certificates").findOne({ studentId: student, courseId });
        if (made) return ok(made);
      }
      throw e;
    }
  });
}

// ---------------------------------------------------------------------------------------------------------
// The student's learning records, for the browser store
// ---------------------------------------------------------------------------------------------------------

export interface LearningSnapshot {
  lessonProgress: LessonProgressDoc[];
  bookmarks: { _id: string; studentId: string; lessonId: string; createdAt: string }[];
  lessonNotes: { _id: string; studentId: string; lessonId: string; text: string; updatedAt: string }[];
  activityDays: { _id: string; studentId: string; date: string }[];
  moduleOverrides: { _id: string; studentId: string; moduleId: string; action: "unlock" | "lock"; by: string; at: string }[];
  quizAttempts: QuizAttempt[];
  submissions: PracticalSubmission[];
  supportTickets: SupportTicket[];
  certificates: Certificate[];
  notificationReads: { _id: string; userId: string; notificationId: string; readAt: string }[];
}

export async function myLearning(user: SessionUser): Promise<Result<LearningSnapshot>> {
  const student = studentId(user);
  const mine = { studentId: student };
  const [lessonProgress, bookmarks, lessonNotes, activityDays, moduleOverrides, attempts, submissions, supportTickets, certificates, notificationReads] = await Promise.all([
    col("lessonProgress").find(mine, { projection: { courseId: 0 } }).toArray(),
    col("bookmarks").find(mine).toArray(),
    col("lessonNotes").find(mine).toArray(),
    col("activityDays").find(mine).sort({ date: -1 }).limit(400).toArray(),
    col("moduleOverrides").find(mine).toArray(),
    col("quizAttempts").find({ ...mine, status: { $ne: "in_progress" } }).sort({ attemptedAt: -1 }).toArray(),
    col("submissions").find(mine, { projection: { batchId: 0 } }).sort({ submittedAt: -1 }).toArray(),
    col("supportTickets").find(mine).sort({ createdAt: -1 }).limit(200).toArray(),
    col("certificates").find(mine).toArray(),
    col("notificationReads").find({ userId: user.userId }).limit(2000).toArray(),
  ]);
  return ok({
    lessonProgress: lessonProgress as LessonProgressDoc[],
    bookmarks,
    lessonNotes,
    activityDays,
    moduleOverrides,
    quizAttempts: attempts.map(publicAttempt),
    submissions,
    supportTickets,
    certificates,
    notificationReads,
  });
}
