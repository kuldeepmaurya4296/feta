import "server-only";
import { z } from "zod";
import type { Announcement, AttendanceRecord, GuestLecture, LiveSession, LiveWatchLog } from "@/data/types";
import { enrolledByDate, requiresAttendance } from "@/data/lookup";
import { fail, ok, type Result } from "@/lib/result";
import { isoDate, optionalText, requiredText } from "@/lib/schemas/common";
import { recordId } from "@/lib/schemas/catalogue";
import { batchFilter, batchFor, batchScope, need } from "../auth/rbac";
import type { SessionUser } from "../auth/session";
import { withTransaction } from "../db/client";
import { col, type LiveWatchDoc } from "../db/collections";
import { apiClassroomOn } from "../env";
import { HttpError } from "../http/errors";
import { newId } from "../ids";
import { asResult, audit, indiaDate, nowIso } from "./common";
import { queueMessage } from "./outbox";

/**
 * The classroom (04-rest-api.md "Classroom", M5): attendance by day, holidays, live classes with join/leave
 * watch time and the ≥ live-present-% rule, reminders, notices and guest lectures. Same rules as the browser
 * store (`LMSContext.tsx`), with dates in the academy's time zone. A trainer works only on their own batches.
 */

export function whenClassroomOn<T>(fn: () => Promise<Result<T> | Response>): Promise<Result<T> | Response> {
  return apiClassroomOn() ? fn() : Promise.resolve(fail("unavailable", "This isn't open on this site yet."));
}

async function actorName(user: SessionUser) {
  return (await col("users").findOne({ _id: user.userId }, { projection: { name: 1 } }))?.name ?? "Staff";
}

async function academy() {
  const doc = (await col("settings").findOne({ _id: "academy" })) as unknown as { livePresentPercent?: number; shortName?: string } | null;
  return { livePresentPercent: doc?.livePresentPercent ?? 50, shortName: doc?.shortName ?? "FETA" };
}

/** Active students who attend the batch, with the enrolment that puts them there. */
async function batchRoster(batchId: string) {
  const enrolments = await col("enrollments").find({ batchId }, { projection: { studentId: 1, courseId: 1, enrolledAt: 1 } }).toArray();
  const students = await col("students")
    .find({ _id: { $in: [...new Set(enrolments.map((e) => e.studentId))] }, status: "active" }, { projection: { name: 1, email: 1, phone: 1, joinedAt: 1, status: 1 } })
    .toArray();
  return { enrolments, students };
}

/** The classroom or live course a mark belongs to: the one the batch teaches that the student takes. */
async function attendanceCourse(batch: { assignedCourseIds: string[] }, studentId: string) {
  const courses = await col("courses").find({ _id: { $in: batch.assignedCourseIds } }, { projection: { format: 1 } }).toArray();
  const mine = new Set((await col("enrollments").find({ studentId }, { projection: { courseId: 1 } }).toArray()).map((e) => e.courseId));
  return courses.find((c) => requiresAttendance(c) && mine.has(c._id))?._id ?? batch.assignedCourseIds[0];
}

function checkDay(batch: { startDate: string; endDate?: string }, date: string) {
  if (date < batch.startDate) throw new HttpError("invalid", "This batch hasn't started on that date.", "date");
  if (date > indiaDate()) throw new HttpError("invalid", "You can't mark a day that hasn't come yet.", "date");
}

// ---------------------------------------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------------------------------------

export const dayMeta = z.strictObject({
  dayNumber: z.number().int().min(1).max(1000).optional(),
  topicTitle: optionalText(200),
});
export const attendanceInput = dayMeta.extend({ status: z.enum(["present", "absent", "late"]) });

export function dayAttendance(user: SessionUser, batchId: string, date: string): Promise<Result<AttendanceRecord[]>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    await batchFor(user, batchId);
    return ok(await col("attendance").find({ batchId, date }).toArray());
  });
}

export function setAttendance(user: SessionUser, batchId: string, date: string, studentId: string, input: z.input<typeof attendanceInput>): Promise<Result<AttendanceRecord>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const batch = await batchFor(user, batchId);
    checkDay(batch, date);
    const inBatch = await col("enrollments").findOne({ studentId, batchId }, { projection: { _id: 1 } });
    const student = await col("students").findOne({ _id: studentId }, { projection: { name: 1, status: 1 } });
    if (!inBatch || !student) throw new HttpError("not_found", "This student isn't in this batch.");
    if (student.status !== "active") throw new HttpError("invalid", "This student has left the batch.");
    const by = await actorName(user);
    const courseId = await attendanceCourse(batch, studentId);
    const row = await col("attendance").findOneAndUpdate(
      { batchId, date, studentId },
      {
        $set: { status: input.status, source: "manual", markedBy: by, ...(input.dayNumber ? { dayNumber: input.dayNumber } : {}), ...(input.topicTitle ? { topicTitle: input.topicTitle } : {}) },
        $setOnInsert: { _id: newId(), batchId, date, studentId, ...(courseId ? { courseId } : {}), createdAt: nowIso() },
      },
      { upsert: true, returnDocument: "after" }
    );
    await audit(user, { entity: "attendance", entityId: `${batchId}:${date}`, action: "marked", summary: `Marked ${student.name} ${input.status} on ${date}` });
    return ok(row!);
  });
}

/** Everyone active in the batch, present, in one write. Live-class marks and late joiners are left alone. */
export function markAllPresent(user: SessionUser, batchId: string, date: string, meta: z.input<typeof dayMeta>): Promise<Result<AttendanceRecord[]>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const batch = await batchFor(user, batchId);
    checkDay(batch, date);
    const { enrolments, students } = await batchRoster(batchId);
    const auto = new Set((await col("attendance").find({ batchId, date, source: "auto_live" }, { projection: { studentId: 1 } }).toArray()).map((a) => a.studentId));
    const by = await actorName(user);
    const now = nowIso();
    const toMark = students.filter((s) => !auto.has(s._id) && enrolments.some((e) => e.studentId === s._id && enrolledByDate(s, enrolments, e.courseId, date)));
    if (toMark.length) {
      const courseOf = new Map(await Promise.all(toMark.map(async (s) => [s._id, await attendanceCourse(batch, s._id)] as const)));
      await col("attendance").bulkWrite(
        toMark.map((s) => ({
          updateOne: {
            filter: { batchId, date, studentId: s._id },
            update: {
              $set: { status: "present" as const, source: "manual" as const, markedBy: by, ...(meta.dayNumber ? { dayNumber: meta.dayNumber } : {}), ...(meta.topicTitle ? { topicTitle: meta.topicTitle } : {}) },
              $setOnInsert: { _id: newId(), batchId, date, studentId: s._id, ...(courseOf.get(s._id) ? { courseId: courseOf.get(s._id) } : {}), createdAt: now },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    await audit(user, { entity: "attendance", entityId: `${batchId}:${date}`, action: "marked_all", summary: `Marked everyone present in ${batch.code} on ${date}` });
    return ok(await col("attendance").find({ batchId, date }).toArray());
  });
}

export const holidaysInput = z.strictObject({ holidays: z.array(isoDate).max(366) });

export function updateHolidays(user: SessionUser, batchId: string, input: z.infer<typeof holidaysInput>) {
  return asResult(async () => {
    need(user, "batches.manage");
    const batch = await col("batches").findOneAndUpdate({ _id: batchId }, { $set: { holidays: [...new Set(input.holidays)].sort() } }, { returnDocument: "after" });
    if (!batch) throw new HttpError("not_found", "This batch doesn't exist.");
    await audit(user, { entity: "batch", entityId: batchId, action: "holidays", summary: `Updated holidays for ${batch.code} (${input.holidays.length})` });
    const { seatsTaken, ...out } = batch;
    void seatsTaken;
    return ok(out);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Live classes
// ---------------------------------------------------------------------------------------------------------

const liveUrl = z.string().trim().max(500).regex(/^https:\/\/\S+$/, "Use the class link that starts with https://");
export const liveFields = z.strictObject({
  courseId: recordId,
  batchId: recordId,
  title: requiredText("Title", 120),
  dayNumber: z.number().int().min(1).max(1000).optional(),
  startAt: z.iso.datetime({ offset: true }),
  endAt: z.iso.datetime({ offset: true }),
  joinUrl: liveUrl,
});
export const livePatchInput = liveFields.omit({ courseId: true, batchId: true }).partial();

async function checkLive(user: SessionUser, v: { courseId: string; batchId: string; startAt: string; endAt: string }) {
  const batch = await batchFor(user, v.batchId);
  if (!batch.assignedCourseIds.includes(v.courseId)) throw new HttpError("invalid", "This batch doesn't teach that course.", "courseId");
  if (Date.parse(v.endAt) <= Date.parse(v.startAt)) throw new HttpError("invalid", "The class must end after it starts.", "endAt");
  if (Date.parse(v.endAt) - Date.parse(v.startAt) > 8 * 3600_000) throw new HttpError("invalid", "A class can be 8 hours at most.", "endAt");
}

async function sessionFor(user: SessionUser, sessionId: string) {
  const session = await col("liveSessions").findOne({ _id: sessionId });
  if (!session) throw new HttpError("not_found", "This live class no longer exists.");
  await batchFor(user, session.batchId);
  return session;
}

export function listLive(user: SessionUser): Promise<Result<LiveSession[]>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    return ok(await col("liveSessions").find(await batchFilter(user)).sort({ startAt: -1 }).limit(1000).toArray());
  });
}

export function addLive(user: SessionUser, input: z.infer<typeof liveFields>): Promise<Result<LiveSession>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    await checkLive(user, input);
    const session: LiveSession = { ...input, startAt: new Date(input.startAt).toISOString(), endAt: new Date(input.endAt).toISOString(), _id: newId(), createdAt: nowIso() };
    await col("liveSessions").insertOne(session);
    await audit(user, { entity: "batch", entityId: input.batchId, action: "live_scheduled", summary: `Scheduled live class "${input.title}"` });
    return ok(session);
  });
}

export function updateLive(user: SessionUser, sessionId: string, patch: z.infer<typeof livePatchInput>): Promise<Result<LiveSession>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const session = await sessionFor(user, sessionId);
    if (session.finalizedAt && (patch.startAt || patch.endAt)) throw new HttpError("conflict", "Attendance for this class is already final; its time can't change.");
    const next = { ...session, ...patch };
    await checkLive(user, next);
    const set = { ...patch, ...(patch.startAt ? { startAt: new Date(patch.startAt).toISOString() } : {}), ...(patch.endAt ? { endAt: new Date(patch.endAt).toISOString() } : {}) };
    const saved = await col("liveSessions").findOneAndUpdate({ _id: sessionId }, { $set: set }, { returnDocument: "after" });
    return ok(saved!);
  });
}

export function deleteLive(user: SessionUser, sessionId: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const session = await sessionFor(user, sessionId);
    await withTransaction(async (s) => {
      await col("liveSessions").deleteOne({ _id: sessionId }, { session: s });
      await col("liveWatchLogs").deleteMany({ sessionId }, { session: s });
      await col("attendance").deleteMany({ liveSessionId: sessionId }, { session: s });
      await audit(user, { entity: "batch", entityId: session.batchId, action: "live_deleted", summary: `Deleted live class "${session.title}"` }, s);
    });
    return ok(true as const);
  });
}

const minutesBetween = (a: number, b: number) => Math.max(0, (b - a) / 60_000);

/** Minutes of the class window this visit covers. */
function visitMinutes(session: Pick<LiveSession, "startAt" | "endAt">, from: string, to: number) {
  const start = Date.parse(session.startAt);
  const end = Date.parse(session.endAt);
  return minutesBetween(Math.max(start, Date.parse(from)), Math.min(end, to));
}

/** % of the class watched: summed visits plus the open one, capped at 100. */
export function watchedPercent(session: Pick<LiveSession, "startAt" | "endAt">, log: Pick<LiveWatchDoc, "minutes" | "joinedAt" | "leftAt"> | null, now = Date.now()) {
  if (!log) return 0;
  const total = minutesBetween(Date.parse(session.startAt), Date.parse(session.endAt));
  if (total <= 0) return 0;
  const open = log.leftAt ? 0 : visitMinutes(session, log.joinedAt, now);
  return Math.min(100, Math.round(((log.minutes + open) / total) * 100));
}

/** The browser keeps visits; the server one row. It gets one closed visit for the minutes, plus the open one. */
export function watchLogsOut(doc: LiveWatchDoc, session: Pick<LiveSession, "startAt" | "endAt"> | undefined): LiveWatchLog[] {
  if (!session) return [];
  const start = Date.parse(session.startAt);
  const out: LiveWatchLog[] = [];
  if (doc.minutes > 0) out.push({ _id: `${doc._id}_w`, sessionId: doc.sessionId, studentId: doc.studentId, joinedAt: session.startAt, leftAt: new Date(start + doc.minutes * 60_000).toISOString() });
  if (!doc.leftAt) out.push({ _id: doc._id, sessionId: doc.sessionId, studentId: doc.studentId, joinedAt: doc.joinedAt });
  return out;
}

/** A student opens the class: from 15 minutes before it starts until it ends, in their own batch. */
export function joinLive(user: SessionUser, sessionId: string): Promise<Result<{ joinUrl: string; logs: LiveWatchLog[] }>> {
  return asResult(async () => {
    const student = user.studentId;
    if (!student) throw new HttpError("forbidden", "This is for students only.");
    const session = await col("liveSessions").findOne({ _id: sessionId });
    if (!session) throw new HttpError("not_found", "This live class no longer exists.");
    const inBatch = await col("enrollments").findOne({ studentId: student, batchId: session.batchId }, { projection: { _id: 1 } });
    if (!inBatch) throw new HttpError("forbidden", "This live class is for another batch.");
    const now = Date.now();
    if (now < Date.parse(session.startAt) - 15 * 60_000) throw new HttpError("invalid", "This class hasn't opened yet. Join up to 15 minutes before it starts.");
    if (now > Date.parse(session.endAt)) throw new HttpError("invalid", "This class has ended.");
    const at = new Date(now).toISOString();
    // Join while already open does nothing; a rejoin opens a new visit.
    await col("liveWatchLogs").updateOne(
      { sessionId, studentId: student },
      { $setOnInsert: { _id: newId(), sessionId, studentId: student, minutes: 0, joinedAt: at } },
      { upsert: true }
    );
    await col("liveWatchLogs").updateOne({ sessionId, studentId: student, leftAt: { $exists: true } }, { $set: { joinedAt: at }, $unset: { leftAt: "" } });
    const doc = await col("liveWatchLogs").findOne({ sessionId, studentId: student });
    return ok({ joinUrl: session.joinUrl, logs: watchLogsOut(doc!, session) });
  });
}

export function leaveLive(user: SessionUser, sessionId: string): Promise<Result<{ logs: LiveWatchLog[] }>> {
  return asResult(async () => {
    const student = user.studentId;
    if (!student) throw new HttpError("forbidden", "This is for students only.");
    const session = await col("liveSessions").findOne({ _id: sessionId });
    if (!session) throw new HttpError("not_found", "This live class no longer exists.");
    const open = await col("liveWatchLogs").findOne({ sessionId, studentId: student, leftAt: { $exists: false } });
    if (open) {
      const now = Date.now();
      const add = visitMinutes(session, open.joinedAt, now);
      // Only the request that closes the open visit counts it.
      await col("liveWatchLogs").updateOne(
        { _id: open._id, leftAt: { $exists: false }, joinedAt: open.joinedAt },
        { $inc: { minutes: Math.round(add * 100) / 100 }, $set: { leftAt: new Date(now).toISOString() } }
      );
    }
    const doc = await col("liveWatchLogs").findOne({ sessionId, studentId: student });
    return ok({ logs: doc ? watchLogsOut(doc, session) : [] });
  });
}

export interface FinalizeResult {
  present: number;
  absent: number;
  records: AttendanceRecord[];
  session: LiveSession;
}

/** Attendance from watch time: ≥ live-present % → present. A mark the trainer made that day by hand wins. */
export async function finalizeSession(session: LiveSession, now = Date.now()): Promise<FinalizeResult> {
  const date = indiaDate(new Date(session.startAt));
  const { enrolments, students } = await batchRoster(session.batchId);
  const roster = students.filter((s) => enrolledByDate(s, enrolments, session.courseId, date));
  const manual = new Map(
    (await col("attendance").find({ batchId: session.batchId, date, source: { $ne: "auto_live" } }, { projection: { studentId: 1, status: 1 } }).toArray()).map((a) => [a.studentId, a.status])
  );
  const logs = new Map((await col("liveWatchLogs").find({ sessionId: session._id }).toArray()).map((l) => [l.studentId, l]));
  const { livePresentPercent } = await academy();
  const syllabus = session.dayNumber ? await col("syllabi").findOne({ courseId: session.courseId }, { projection: { days: 1 } }) : null;
  const topic = (syllabus as unknown as { days?: { day: number; dayEnd?: number; title: string }[] } | null)?.days?.find(
    (d) => session.dayNumber! >= d.day && session.dayNumber! <= (d.dayEnd ?? d.day)
  )?.title;
  const createdAt = new Date(now).toISOString();
  const records: AttendanceRecord[] = roster
    .filter((s) => !manual.has(s._id))
    .map((s) => {
      const pct = watchedPercent(session, logs.get(s._id) ?? null, now);
      return {
        _id: `att_${session._id}_${s._id}`,
        studentId: s._id,
        batchId: session.batchId,
        courseId: session.courseId,
        date,
        status: pct >= livePresentPercent ? "present" : "absent",
        source: "auto_live",
        watchedPercent: pct,
        liveSessionId: session._id,
        ...(session.dayNumber ? { dayNumber: session.dayNumber } : {}),
        ...(topic ? { topicTitle: topic } : {}),
        markedBy: "Auto (live watch time)",
        createdAt,
      };
    });
  const finalizedAt = createdAt;
  await withTransaction(async (s) => {
    await col("attendance").deleteMany({ liveSessionId: session._id }, { session: s });
    // The unique (batch, date, student) index: an older auto mark for the same day is replaced too.
    if (records.length) await col("attendance").deleteMany({ batchId: session.batchId, date, source: "auto_live", studentId: { $in: records.map((r) => r.studentId) } }, { session: s });
    if (records.length) await col("attendance").insertMany(records, { session: s });
    await col("liveSessions").updateOne({ _id: session._id }, { $set: { finalizedAt } }, { session: s });
  });
  const statuses = [...records.map((r) => r.status), ...roster.flatMap((s) => manual.get(s._id) ?? [])];
  const absent = statuses.filter((x) => x === "absent").length;
  return { present: statuses.length - absent, absent, records, session: { ...session, finalizedAt } };
}

export function finalizeLive(user: SessionUser, sessionId: string): Promise<Result<FinalizeResult>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const session = await sessionFor(user, sessionId);
    const res = await finalizeSession(session);
    await audit(user, { entity: "batch", entityId: session.batchId, action: "live_finalized", summary: `Finalised attendance for "${session.title}": ${res.present} present, ${res.absent} absent` });
    return ok(res);
  });
}

/** Queues the reminder to every active student in the batch. `key` makes a cron run send it once per class. */
export async function queueLiveReminder(session: LiveSession, key: string): Promise<number> {
  const { students } = await batchRoster(session.batchId);
  const { shortName } = await academy();
  const when = new Date(session.startAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  let sent = 0;
  for (const s of students) {
    const queued = await queueMessage({
      event: "live_reminder",
      to: { name: s.name, email: s.email, phone: s.phone, studentId: s._id },
      subject: `Live class: ${session.title}`,
      body: `Hi ${s.name}, your live class "${session.title}" starts ${when}. Join from the FETA LMS home page. — ${shortName}`,
      dedupeKey: `live:${session._id}:${s._id}:${key}`,
    });
    if (queued) sent += 1;
  }
  return sent;
}

export function remindLive(user: SessionUser, sessionId: string): Promise<Result<{ sent: number }>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const session = await sessionFor(user, sessionId);
    // A hand-sent reminder at most once a minute per class.
    const sent = await queueLiveReminder(session, `manual:${new Date().toISOString().slice(0, 16)}`);
    await audit(user, { entity: "batch", entityId: session.batchId, action: "live_reminder", summary: `Sent live class reminder for "${session.title}" to ${sent} students` });
    return ok({ sent });
  });
}

// ---------------------------------------------------------------------------------------------------------
// Notices
// ---------------------------------------------------------------------------------------------------------

export const announcementFields = z.strictObject({
  batchId: z.union([z.literal("all"), recordId]),
  title: requiredText("Title", 120),
  message: requiredText("Message", 2000),
  liveLink: z.union([z.literal(""), liveUrl]).optional(),
  type: z.enum(["live_class", "notice", "assignment", "assessment"]),
});
export const announcementPatch = announcementFields.partial();

async function checkNoticeBatch(user: SessionUser, batchId: string) {
  if (batchId === "all") {
    if ((await batchScope(user)) !== null) throw new HttpError("forbidden", "Trainers post notices to their own batches.");
    return;
  }
  await batchFor(user, batchId);
}

export function listNotices(user: SessionUser): Promise<Result<Announcement[]>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const scope = await batchScope(user);
    const filter = scope ? { batchId: { $in: [...scope, "all"] } } : {};
    return ok(await col("announcements").find(filter).sort({ createdAt: -1 }).limit(500).toArray());
  });
}

export function addNotice(user: SessionUser, input: z.infer<typeof announcementFields>): Promise<Result<Announcement>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    await checkNoticeBatch(user, input.batchId);
    const doc: Announcement = { ...input, liveLink: input.liveLink || undefined, _id: newId(), createdAt: nowIso() };
    if (!doc.liveLink) delete doc.liveLink;
    await col("announcements").insertOne(doc);
    await audit(user, { entity: "announcement", entityId: doc._id, action: "created", summary: `Posted "${doc.title}"` });
    return ok(doc);
  });
}

async function noticeFor(user: SessionUser, id: string) {
  const doc = await col("announcements").findOne({ _id: id });
  if (!doc) throw new HttpError("not_found", "This notice no longer exists.");
  await checkNoticeBatch(user, doc.batchId);
  return doc;
}

export function updateNotice(user: SessionUser, id: string, patch: z.infer<typeof announcementPatch>): Promise<Result<Announcement>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    await noticeFor(user, id);
    if (patch.batchId) await checkNoticeBatch(user, patch.batchId);
    const saved = await col("announcements").findOneAndUpdate({ _id: id }, patch.liveLink === "" ? { $set: { ...patch, liveLink: undefined }, $unset: { liveLink: "" } } : { $set: patch }, { returnDocument: "after" });
    return ok(saved!);
  });
}

export function deleteNotice(user: SessionUser, id: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "attendance.mark");
    const doc = await noticeFor(user, id);
    await col("announcements").deleteOne({ _id: id });
    await audit(user, { entity: "announcement", entityId: id, action: "deleted", summary: `Deleted "${doc.title}"` });
    return ok(true as const);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Guest lectures (decision J: front desk and trainers manage them)
// ---------------------------------------------------------------------------------------------------------

export const guestFields = z.strictObject({
  courseId: recordId,
  batchId: recordId,
  dayNumber: z.number().int().min(1).max(1000),
  title: requiredText("Title", 120),
  speakerName: requiredText("Speaker", 80),
  speakerRole: optionalText(120),
  scheduledDate: isoDate,
});
export const guestPatch = guestFields.partial();

async function lectureFor(user: SessionUser, id: string) {
  const doc = await col("guestLectures").findOne({ _id: id });
  if (!doc) throw new HttpError("not_found", "This guest lecture no longer exists.");
  await batchFor(user, doc.batchId);
  return doc;
}

export function listLectures(user: SessionUser): Promise<Result<GuestLecture[]>> {
  return asResult(async () => {
    need(user, "support.manage");
    return ok(await col("guestLectures").find(await batchFilter(user)).sort({ scheduledDate: -1 }).limit(500).toArray());
  });
}

export function addLecture(user: SessionUser, input: z.infer<typeof guestFields>): Promise<Result<GuestLecture>> {
  return asResult(async () => {
    need(user, "support.manage");
    const batch = await batchFor(user, input.batchId);
    if (!batch.assignedCourseIds.includes(input.courseId)) throw new HttpError("invalid", "This batch doesn't teach that course.", "courseId");
    const doc: GuestLecture = { ...input, _id: newId(), attendedStudentIds: [], createdAt: nowIso() };
    await col("guestLectures").insertOne(doc);
    await audit(user, { entity: "guest_lecture", entityId: doc._id, action: "created", summary: `Scheduled guest lecture "${doc.title}"` });
    return ok(doc);
  });
}

export function updateLecture(user: SessionUser, id: string, patch: z.infer<typeof guestPatch>): Promise<Result<GuestLecture>> {
  return asResult(async () => {
    need(user, "support.manage");
    const doc = await lectureFor(user, id);
    const next = { ...doc, ...patch };
    const batch = await batchFor(user, next.batchId);
    if (!batch.assignedCourseIds.includes(next.courseId)) throw new HttpError("invalid", "This batch doesn't teach that course.", "courseId");
    return ok((await col("guestLectures").findOneAndUpdate({ _id: id }, { $set: patch }, { returnDocument: "after" }))!);
  });
}

export function deleteLecture(user: SessionUser, id: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "support.manage");
    const doc = await lectureFor(user, id);
    await col("guestLectures").deleteOne({ _id: id });
    await audit(user, { entity: "guest_lecture", entityId: id, action: "deleted", summary: `Deleted guest lecture "${doc.title}"` });
    return ok(true as const);
  });
}

export const lectureAttendanceInput = z.strictObject({ attended: z.boolean() });

export function setLectureAttendance(user: SessionUser, id: string, studentId: string, input: z.infer<typeof lectureAttendanceInput>): Promise<Result<GuestLecture>> {
  return asResult(async () => {
    need(user, "support.manage");
    const doc = await lectureFor(user, id);
    if (!(await col("enrollments").findOne({ studentId, batchId: doc.batchId }, { projection: { _id: 1 } }))) throw new HttpError("not_found", "This student isn't in this batch.");
    // The driver's types can't follow $pull on a string array.
    const update = (input.attended ? { $addToSet: { attendedStudentIds: studentId } } : { $pull: { attendedStudentIds: studentId } }) as never;
    return ok((await col("guestLectures").findOneAndUpdate({ _id: id }, update, { returnDocument: "after" }))!);
  });
}

/** A student's join and leave: plenty for a flaky connection, not a loop. */
export const LIVE_LIMIT = { name: "live-join", limit: 60, windowSec: 60 } as const;
/** Reminders a person can send by hand. */
export const REMIND_LIMIT = { name: "reminder-send", limit: 30, windowSec: 60 * 60 } as const;
/** Practical reminders go one per student and lesson, so "remind all overdue" needs more room. Each is deduplicated per day. */
export const PRACTICAL_REMIND_LIMIT = { name: "practical-reminder", limit: 300, windowSec: 60 * 60 } as const;
