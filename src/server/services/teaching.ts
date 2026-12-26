import "server-only";
import { z } from "zod";
import type {
  Announcement,
  Assessment,
  AssessmentResult,
  AttendanceRecord,
  Batch,
  Certificate,
  GuestLecture,
  LiveSession,
  LiveWatchLog,
  ModuleOverride,
  PracticalSubmission,
  QuizAttempt,
  SupportTicket,
} from "@/data/types";
import { requiresAttendance } from "@/data/lookup";
import { ok, type Result } from "@/lib/result";
import { isoDate, optionalText, requiredText } from "@/lib/schemas/common";
import { recordId } from "@/lib/schemas/catalogue";
import { assertStudentInScope, batchScope, need, studentScope } from "../auth/rbac";
import type { SessionUser } from "../auth/session";
import { withTransaction } from "../db/client";
import { col } from "../db/collections";
import { nextNumber } from "../db/counters";
import { HttpError } from "../http/errors";
import { newId } from "../ids";
import { watchLogsOut } from "./classroom";
import { asResult, audit, indiaDate, nowIso } from "./common";
import { verifyCode } from "./learning";
import { queueMessage } from "./outbox";

/**
 * Staff teaching work (M5): the practical review queue and reminders, assessments and grading, certificates
 * issued by the centre, doubt replies, quiz resets and module overrides; and the classroom records each
 * signed-in person may see, for the browser store. A trainer sees and acts only on students in their batches.
 */

async function actorName(user: SessionUser) {
  return (await col("users").findOne({ _id: user.userId }, { projection: { name: 1 } }))?.name ?? "Staff";
}

const publicAttempt = (a: QuizAttempt & { answers?: unknown; status?: unknown; startedAt?: unknown; deadlineAt?: unknown; late?: unknown }): QuizAttempt => {
  const { answers, status, startedAt, deadlineAt, late, ...rest } = a;
  void [answers, status, startedAt, deadlineAt, late];
  return rest;
};

// ---------------------------------------------------------------------------------------------------------
// Practicals
// ---------------------------------------------------------------------------------------------------------

export const reviewInput = z
  .strictObject({ status: z.enum(["approved", "needs_revision"]), feedback: optionalText(2000) })
  .refine((v) => v.status === "approved" || v.feedback.trim().length > 0, { message: "Tell the student what to change.", path: ["feedback"] });

async function submissionFor(user: SessionUser, id: string) {
  const sub = await col("submissions").findOne({ _id: id });
  if (!sub) throw new HttpError("not_found", "This practical no longer exists.");
  await assertStudentInScope(user, sub.studentId).catch(() => {
    throw new HttpError("not_found", "This practical no longer exists.");
  });
  return sub;
}

export const practicalListInput = z.strictObject({
  status: z.enum(["pending", "approved", "needs_revision"]).optional(),
  batchId: recordId.optional(),
});

export function practicalQueue(user: SessionUser, q: z.infer<typeof practicalListInput>): Promise<Result<PracticalSubmission[]>> {
  return asResult(async () => {
    need(user, "practicals.review");
    const scope = await studentScope(user);
    const filter: Record<string, unknown> = {};
    if (q.status) filter.status = q.status;
    if (q.batchId) filter.batchId = q.batchId;
    if (scope) filter.studentId = { $in: [...scope] };
    const rows = await col("submissions").find(filter, { projection: { batchId: 0 } }).sort({ submittedAt: -1 }).limit(500).toArray();
    return ok(rows);
  });
}

export function reviewPractical(user: SessionUser, id: string, input: z.infer<typeof reviewInput>): Promise<Result<PracticalSubmission>> {
  return asResult(async () => {
    need(user, "practicals.review");
    const sub = await submissionFor(user, id);
    const saved = await col("submissions").findOneAndUpdate(
      { _id: id },
      { $set: { status: input.status, adminFeedback: input.feedback, reviewedAt: nowIso(), reviewedBy: user.userId } },
      { returnDocument: "after", projection: { batchId: 0 } }
    );
    await audit(user, { entity: "practical", entityId: id, action: input.status, summary: `${input.status === "approved" ? "Approved" : "Asked for changes on"} a practical (${sub.lessonId})` });
    return ok(saved!);
  });
}

export const practicalReminderInput = z.strictObject({ studentId: recordId, lessonId: recordId, dueDate: isoDate.optional() });

/** Queues the "practical due" message. `key` makes the daily cron send it once per day. */
export async function queuePracticalReminder(studentId: string, lessonId: string, dueDate: string | undefined, key: string) {
  const [student, lesson, academy] = await Promise.all([
    col("students").findOne({ _id: studentId }, { projection: { name: 1, email: 1, phone: 1 } }),
    col("lessons").findOne({ _id: lessonId }, { projection: { title: 1 } }),
    col("settings").findOne({ _id: "academy" }) as Promise<{ shortName?: string } | null>,
  ]);
  if (!student || !lesson) return false;
  return queueMessage({
    event: "practical_due",
    to: { name: student.name, email: student.email, phone: student.phone, studentId },
    subject: `Practical due: ${lesson.title}`,
    body: `Hi ${student.name}, your practical for "${lesson.title}" is ${dueDate ? `due on ${dueDate}` : "waiting"}. Submit it from the lesson page. — ${academy?.shortName ?? "FETA"}`,
    dedupeKey: `practical:${studentId}:${lessonId}:${key}`,
  });
}

export function sendPracticalReminder(user: SessionUser, input: z.infer<typeof practicalReminderInput>): Promise<Result<{ sent: number }>> {
  return asResult(async () => {
    need(user, "practicals.review");
    await assertStudentInScope(user, input.studentId);
    const sent = await queuePracticalReminder(input.studentId, input.lessonId, input.dueDate, `manual:${new Date().toISOString().slice(0, 16)}`);
    return ok({ sent: sent ? 1 : 0 });
  });
}

// ---------------------------------------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------------------------------------

export const assessmentFields = z.strictObject({
  courseId: recordId,
  moduleId: recordId,
  dayNumber: z.number().int().min(1).max(1000),
  title: requiredText("Title", 120),
  rubricItems: z.array(requiredText("Rubric item", 200)).max(30),
  passingScore: z.number().int().min(0).max(100),
});
export const assessmentPatch = assessmentFields.omit({ courseId: true }).partial();
export const gradeInput = z.strictObject({
  score: z.number().int().min(0).max(100),
  remarks: optionalText(1000),
  checkedItems: z.array(z.string().max(200)).max(30),
});

export function listAssessments(): Promise<Result<Assessment[]>> {
  return asResult(async () => ok(await col("assessments").find({}).sort({ courseId: 1, dayNumber: 1 }).limit(1000).toArray()));
}

async function checkModule(courseId: string, moduleId: string) {
  if (!(await col("modules").findOne({ _id: moduleId, courseId }, { projection: { _id: 1 } }))) throw new HttpError("invalid", "Pick a module of this course.", "moduleId");
}

export function addAssessment(user: SessionUser, input: z.infer<typeof assessmentFields>): Promise<Result<Assessment>> {
  return asResult(async () => {
    need(user, "assessments.manage");
    await checkModule(input.courseId, input.moduleId);
    const doc: Assessment = { ...input, _id: newId(), createdAt: nowIso() };
    await col("assessments").insertOne(doc);
    await audit(user, { entity: "assessment", entityId: doc._id, action: "created", summary: `Added assessment "${doc.title}"` });
    return ok(doc);
  });
}

export function updateAssessment(user: SessionUser, id: string, patch: z.infer<typeof assessmentPatch>): Promise<Result<{ assessment: Assessment; results: AssessmentResult[] }>> {
  return asResult(async () => {
    need(user, "assessments.manage");
    const doc = await col("assessments").findOne({ _id: id });
    if (!doc) throw new HttpError("not_found", "This assessment no longer exists.");
    if (patch.moduleId) await checkModule(doc.courseId, patch.moduleId);
    const results = await withTransaction(async (s) => {
      await col("assessments").updateOne({ _id: id }, { $set: patch }, { session: s });
      // A new pass mark re-checks the scores already given.
      if (patch.passingScore !== undefined) {
        await col("assessmentResults").updateMany({ assessmentId: id, score: { $gte: patch.passingScore } }, { $set: { passed: true } }, { session: s });
        await col("assessmentResults").updateMany({ assessmentId: id, score: { $lt: patch.passingScore } }, { $set: { passed: false } }, { session: s });
      }
      return col("assessmentResults").find({ assessmentId: id }, { session: s }).toArray();
    });
    return ok({ assessment: { ...doc, ...patch }, results });
  });
}

export function deleteAssessment(user: SessionUser, id: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "assessments.manage");
    const doc = await col("assessments").findOne({ _id: id });
    if (!doc) throw new HttpError("not_found", "This assessment no longer exists.");
    await withTransaction(async (s) => {
      await col("assessments").deleteOne({ _id: id }, { session: s });
      await col("assessmentResults").deleteMany({ assessmentId: id }, { session: s });
      await audit(user, { entity: "assessment", entityId: id, action: "deleted", summary: `Deleted assessment "${doc.title}" and its grades` }, s);
    });
    return ok(true as const);
  });
}

export function gradeAssessment(user: SessionUser, id: string, studentId: string, input: z.infer<typeof gradeInput>): Promise<Result<AssessmentResult>> {
  return asResult(async () => {
    need(user, "assessments.manage");
    const doc = await col("assessments").findOne({ _id: id });
    if (!doc) throw new HttpError("not_found", "This assessment no longer exists.");
    await assertStudentInScope(user, studentId);
    if (!(await col("enrollments").findOne({ studentId, courseId: doc.courseId }, { projection: { _id: 1 } }))) throw new HttpError("invalid", "This student isn't in the course.");
    const checkedItems = input.checkedItems.filter((i) => doc.rubricItems.includes(i));
    const saved = await col("assessmentResults").findOneAndUpdate(
      { assessmentId: id, studentId },
      { $set: { score: input.score, passed: input.score >= doc.passingScore, remarks: input.remarks, checkedItems, gradedAt: nowIso() }, $setOnInsert: { _id: newId(), assessmentId: id, studentId } },
      { upsert: true, returnDocument: "after" }
    );
    await audit(user, { entity: "assessment", entityId: id, action: "graded", summary: `Graded "${doc.title}": ${input.score}%` });
    return ok(saved!);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Certificates (staff)
// ---------------------------------------------------------------------------------------------------------

export const issueInput = z.strictObject({ studentId: recordId, courseId: recordId, ceremonyDate: isoDate.optional() });
export const certificatePatch = z.strictObject({ grade: z.enum(["Distinction", "Merit", "Pass"]).nullable().optional(), ceremonyDate: isoDate.optional() });

export function issueCertificate(user: SessionUser, input: z.infer<typeof issueInput>): Promise<Result<Certificate>> {
  return asResult(async () => {
    need(user, "certificates.manage");
    const [enrolment, course, student] = await Promise.all([
      col("enrollments").findOne({ studentId: input.studentId, courseId: input.courseId }, { projection: { _id: 1 } }),
      col("courses").findOne({ _id: input.courseId }, { projection: { title: 1, format: 1 } }),
      col("students").findOne({ _id: input.studentId }, { projection: { name: 1 } }),
    ]);
    if (!enrolment || !course || !student) throw new HttpError("invalid", "This student isn't in that course.");
    const existing = await col("certificates").findOne({ studentId: input.studentId, courseId: input.courseId });
    if (existing) return ok(existing);
    const issuedAt = indiaDate();
    try {
      const cert = await withTransaction(async (s) => {
        const certificateNo = await nextNumber("certificate", issuedAt.slice(0, 4), { session: s });
        const doc: Certificate = {
          _id: newId(),
          certificateNo,
          studentId: input.studentId,
          courseId: input.courseId,
          enrollmentId: enrolment._id,
          issuedAt,
          ...(requiresAttendance(course) ? { ceremonyDate: input.ceremonyDate || issuedAt } : {}),
          verifyCode: verifyCode(),
          createdAt: nowIso(),
        };
        await col("certificates").insertOne(doc, { session: s });
        await audit(user, { entity: "certificate", entityId: doc._id, action: "issued", summary: `Issued ${certificateNo} to ${student.name} for ${course.title}` }, s);
        return doc;
      }, { inLine: "numbers" });
      return ok(cert);
    } catch (e) {
      if ((e as { code?: number }).code === 11000) {
        const again = await col("certificates").findOne({ studentId: input.studentId, courseId: input.courseId });
        if (again) return ok(again);
      }
      throw e;
    }
  });
}

export function updateCertificate(user: SessionUser, id: string, patch: z.infer<typeof certificatePatch>): Promise<Result<Certificate>> {
  return asResult(async () => {
    need(user, "certificates.manage");
    const update = patch.grade === null ? { $set: { ...(patch.ceremonyDate ? { ceremonyDate: patch.ceremonyDate } : {}) }, $unset: { grade: "" } } : { $set: patch as Record<string, string> };
    const saved = await col("certificates").findOneAndUpdate({ _id: id }, update, { returnDocument: "after" });
    if (!saved) throw new HttpError("not_found", "This certificate no longer exists.");
    await audit(user, { entity: "certificate", entityId: id, action: "updated", summary: `Updated ${saved.certificateNo}: ${Object.keys(patch).join(", ")}` });
    return ok(saved);
  });
}

/** Revoking removes it: the verify code stops working at once. The number is never reused. */
export function revokeCertificate(user: SessionUser, id: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "certificates.manage");
    const cert = await col("certificates").findOneAndDelete({ _id: id });
    if (!cert) throw new HttpError("not_found", "This certificate no longer exists.");
    await audit(user, { entity: "certificate", entityId: id, action: "revoked", summary: `Revoked ${cert.certificateNo}` });
    return ok(true as const);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Doubts, quiz resets, module overrides
// ---------------------------------------------------------------------------------------------------------

export const ticketPatch = z.strictObject({
  status: z.enum(["open", "scheduled", "resolved"]).optional(),
  adminReply: optionalText(2000).optional(),
  preferredDate: z.union([z.literal(""), isoDate]).optional(),
});

export function listTickets(user: SessionUser): Promise<Result<SupportTicket[]>> {
  return asResult(async () => {
    need(user, "support.manage");
    const scope = await studentScope(user);
    return ok(await col("supportTickets").find(scope ? { studentId: { $in: [...scope] } } : {}).sort({ createdAt: -1 }).limit(1000).toArray());
  });
}

export function updateTicket(user: SessionUser, id: string, patch: z.infer<typeof ticketPatch>): Promise<Result<SupportTicket>> {
  return asResult(async () => {
    need(user, "support.manage");
    const ticket = await col("supportTickets").findOne({ _id: id });
    if (!ticket) throw new HttpError("not_found", "This request no longer exists.");
    await assertStudentInScope(user, ticket.studentId).catch(() => {
      throw new HttpError("not_found", "This request no longer exists.");
    });
    const saved = await col("supportTickets").findOneAndUpdate({ _id: id }, { $set: patch }, { returnDocument: "after" });
    await audit(user, { entity: "support", entityId: id, action: "updated", summary: `Updated a student request (${patch.status ?? ticket.status})` });
    return ok(saved!);
  });
}

export function resetQuizAttempts(user: SessionUser, studentId: string, quizId: string): Promise<Result<{ removed: number }>> {
  return asResult(async () => {
    need(user, "assessments.manage");
    await assertStudentInScope(user, studentId);
    const quiz = await col("quizzes").findOne({ _id: quizId }, { projection: { _id: 1 } });
    if (!quiz) throw new HttpError("not_found", "This quiz doesn't exist.");
    const res = await col("quizAttempts").deleteMany({ studentId, quizId });
    await audit(user, { entity: "student", entityId: studentId, action: "quiz_reset", summary: `Reset ${res.deletedCount} quiz attempts (${quizId})` });
    return ok({ removed: res.deletedCount });
  });
}

export const overrideInput = z.strictObject({ action: z.enum(["unlock", "lock", "clear"]) });

export function setModuleOverride(user: SessionUser, studentId: string, moduleId: string, input: z.infer<typeof overrideInput>): Promise<Result<ModuleOverride | null>> {
  return asResult(async () => {
    need(user, "courses.manage");
    const mod = await col("modules").findOne({ _id: moduleId }, { projection: { courseId: 1, title: 1 } });
    if (!mod) throw new HttpError("not_found", "This module doesn't exist.");
    if (!(await col("enrollments").findOne({ studentId, courseId: mod.courseId }, { projection: { _id: 1 } }))) throw new HttpError("invalid", "This student isn't in the course.");
    if (input.action === "clear") {
      await col("moduleOverrides").deleteOne({ studentId, moduleId });
      return ok(null);
    }
    const by = await actorName(user);
    const saved = await col("moduleOverrides").findOneAndUpdate(
      { studentId, moduleId },
      { $set: { action: input.action, by, at: nowIso() }, $setOnInsert: { _id: newId(), studentId, moduleId } },
      { upsert: true, returnDocument: "after" }
    );
    await audit(user, { entity: "student", entityId: studentId, action: `module_${input.action}`, summary: `${input.action === "unlock" ? "Unlocked" : "Locked"} "${mod.title}"` });
    return ok(saved!);
  });
}

// ---------------------------------------------------------------------------------------------------------
// What the browser store keeps
// ---------------------------------------------------------------------------------------------------------

export interface ClassroomSnapshot {
  batches?: Batch[];
  attendance: AttendanceRecord[];
  liveSessions: LiveSession[];
  liveWatchLogs: LiveWatchLog[];
  announcements: Announcement[];
  guestLectures: GuestLecture[];
  assessments: Assessment[];
  assessmentResults: AssessmentResult[];
  certificates: Certificate[];
  submissions?: PracticalSubmission[];
  supportTickets?: SupportTicket[];
  quizAttempts?: QuizAttempt[];
  moduleOverrides?: ModuleOverride[];
}

const ATTENDANCE_DAYS = 180;
const since = (days: number) => indiaDate(new Date(Date.now() - days * 86_400_000));
const batchOut = ({ seatsTaken, ...b }: Batch & { seatsTaken?: number }) => (void seatsTaken, b);

/** GET /admin/classroom: staff get every batch's records; a trainer only their batches and students. */
export async function staffClassroom(user: SessionUser): Promise<Result<ClassroomSnapshot>> {
  need(user, "batches.view");
  const scope = await batchScope(user);
  const students = await studentScope(user);
  const inBatch = scope ? { batchId: { $in: scope } } : {};
  const ofStudents = students ? { studentId: { $in: [...students] } } : {};
  const [batches, attendance, liveSessions, announcements, guestLectures, assessments, assessmentResults, certificates, submissions, supportTickets, quizAttempts, moduleOverrides] = await Promise.all([
    col("batches").find(scope ? { _id: { $in: scope } } : {}).limit(1000).toArray(),
    col("attendance").find({ ...inBatch, date: { $gte: since(ATTENDANCE_DAYS) } }).limit(50_000).toArray(),
    col("liveSessions").find(inBatch).sort({ startAt: -1 }).limit(1000).toArray(),
    col("announcements").find(scope ? { batchId: { $in: [...scope, "all"] } } : {}).sort({ createdAt: -1 }).limit(500).toArray(),
    col("guestLectures").find(inBatch).sort({ scheduledDate: -1 }).limit(500).toArray(),
    col("assessments").find({}).limit(1000).toArray(),
    col("assessmentResults").find(ofStudents).limit(20_000).toArray(),
    col("certificates").find(ofStudents).limit(10_000).toArray(),
    col("submissions").find(ofStudents, { projection: { batchId: 0 } }).sort({ submittedAt: -1 }).limit(5000).toArray(),
    col("supportTickets").find(ofStudents).sort({ createdAt: -1 }).limit(2000).toArray(),
    col("quizAttempts").find({ ...ofStudents, status: { $ne: "in_progress" } }).sort({ attemptedAt: -1 }).limit(20_000).toArray(),
    col("moduleOverrides").find(ofStudents).limit(5000).toArray(),
  ]);
  const sessions = new Map(liveSessions.map((s) => [s._id, s]));
  const logs = await col("liveWatchLogs").find({ sessionId: { $in: [...sessions.keys()] } }).limit(50_000).toArray();
  return ok({
    batches: batches.map(batchOut),
    attendance,
    liveSessions,
    liveWatchLogs: logs.flatMap((l) => watchLogsOut(l, sessions.get(l.sessionId))),
    announcements,
    guestLectures,
    assessments,
    assessmentResults,
    certificates,
    submissions,
    supportTickets,
    quizAttempts: quizAttempts.map(publicAttempt),
    moduleOverrides,
  });
}

/** GET /me/classroom: a student's batches' classes, notices and lectures, and their own marks and grades. */
export async function myClassroom(user: SessionUser): Promise<Result<ClassroomSnapshot>> {
  const student = user.studentId;
  if (!student) throw new HttpError("forbidden", "This is for students only.");
  const enrolments = await col("enrollments").find({ studentId: student }, { projection: { batchId: 1, courseId: 1 } }).toArray();
  const batchIds = [...new Set(enrolments.flatMap((e) => (e.batchId ? [e.batchId] : [])))];
  const courseIds = enrolments.map((e) => e.courseId);
  const [batches, attendance, liveSessions, announcements, guestLectures, assessments, assessmentResults, certificates] = await Promise.all([
    col("batches").find({ _id: { $in: batchIds } }).toArray(),
    col("attendance").find({ studentId: student }).limit(5000).toArray(),
    col("liveSessions").find({ batchId: { $in: batchIds } }, { projection: { joinUrl: 0 } }).sort({ startAt: -1 }).limit(300).toArray(),
    col("announcements").find({ batchId: { $in: [...batchIds, "all"] } }).sort({ createdAt: -1 }).limit(100).toArray(),
    col("guestLectures").find({ batchId: { $in: batchIds } }).sort({ scheduledDate: -1 }).limit(200).toArray(),
    col("assessments").find({ courseId: { $in: courseIds } }).toArray(),
    col("assessmentResults").find({ studentId: student }).toArray(),
    col("certificates").find({ studentId: student }).toArray(),
  ]);
  const sessions = new Map(liveSessions.map((s) => [s._id, s]));
  const logs = await col("liveWatchLogs").find({ studentId: student, sessionId: { $in: [...sessions.keys()] } }).toArray();
  return ok({
    batches: batches.map(batchOut),
    attendance,
    // The class link is given on join only (in the batch, in the class window).
    liveSessions: liveSessions.map((s) => ({ ...s, joinUrl: "" })),
    liveWatchLogs: logs.flatMap((l) => watchLogsOut(l, sessions.get(l.sessionId))),
    announcements,
    // Other students' attendance at a lecture is theirs, not this student's.
    guestLectures: guestLectures.map((g) => ({ ...g, attendedStudentIds: g.attendedStudentIds.filter((id) => id === student) })),
    assessments,
    assessmentResults,
    certificates,
  });
}
