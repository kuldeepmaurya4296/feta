import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { fail, ok, type Result } from "@/lib/result";
import { col } from "../db/collections";
import { env } from "../env";
import { errorFields, log } from "../log";
import { dispatchOutbox } from "./outbox";
import { practicalDueDate } from "@/data/lookup";
import { DEFAULT_PRACTICAL_DUE_DAYS } from "@/data/options";
import { finalizeSession, queueLiveReminder } from "./classroom";
import { indiaDate } from "./common";
import { reconcilePayments } from "./payments";
import { queuePracticalReminder } from "./teaching";
import { exportBackup } from "./backup";
import { queueFeeReminder } from "./messages";
import { newId } from "../ids";
import { r2 } from "../integrations/r2";
import { writeDailyStats } from "./reports";
import { countBadSignature, securityCheck } from "./security-alerts";

/**
 * Cron jobs (07-integrations-jobs.md §4). Vercel Cron calls them with `Authorization: Bearer CRON_SECRET`.
 * Each takes a short lock in `jobRuns`, so a slow run and the next one never overlap, and records how it went.
 */

function authorised(req: NextRequest): boolean {
  const secret = env().CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const want = `Bearer ${secret}`;
  const good = given.length === want.length && timingSafeEqual(Buffer.from(given), Buffer.from(want));
  if (!good) void countBadSignature("cron");
  return good;
}

async function runJob<T>(name: string, lockSeconds: number, work: () => Promise<T>): Promise<Result<T | { skipped: true }>> {
  const now = new Date();
  const runs = col("jobRuns");
  const lock = await runs.findOneAndUpdate(
    { _id: name, $or: [{ lockedUntil: { $exists: false } }, { lockedUntil: { $lt: now } }] },
    { $set: { lockedUntil: new Date(now.getTime() + lockSeconds * 1000), lastStartedAt: now } },
    { upsert: false, returnDocument: "after" }
  );
  if (!lock) {
    // First run ever: make the record, then try once more.
    const made = await runs.updateOne({ _id: name }, { $setOnInsert: { lockedUntil: new Date(now.getTime() + lockSeconds * 1000), lastStartedAt: now } }, { upsert: true });
    if (!made.upsertedCount) return ok({ skipped: true });
  }
  try {
    const result = await work();
    await runs.updateOne({ _id: name }, { $set: { lastFinishedAt: new Date(), lastStatus: "ok" }, $unset: { lockedUntil: "", lastError: "" } });
    return ok(result);
  } catch (e) {
    log.error("job_failed", { job: name, ...errorFields(e) });
    await runs.updateOne({ _id: name }, { $set: { lastFinishedAt: new Date(), lastStatus: "failed", lastError: String((e as Error).message).slice(0, 200) }, $unset: { lockedUntil: "" } });
    return fail("unknown", "The job failed.");
  }
}

export async function cronOutbox(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("outbox", 55, () => dispatchOutbox(100));
}

export async function cronReconcile(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("reconcile", 55, () => reconcilePayments());
}

/** Every 15 min: classes starting in the next hour get their reminder, once per class. */
export async function liveReminders(now = new Date()) {
  const soon = await col("liveSessions")
    .find({ startAt: { $gt: now.toISOString(), $lte: new Date(now.getTime() + 60 * 60_000).toISOString() } })
    .limit(100)
    .toArray();
  let queued = 0;
  for (const s of soon) queued += await queueLiveReminder(s, "auto");
  return { classes: soon.length, queued };
}

export async function cronLiveReminders(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("live-reminders", 55, () => liveReminders());
}

/** Every 15 min: classes that ended in the last week and aren't final get attendance from watch time. */
export async function liveFinalize(now = new Date()) {
  const ended = await col("liveSessions")
    .find({ finalizedAt: { $exists: false }, endAt: { $lt: now.toISOString(), $gt: new Date(now.getTime() - 7 * 86_400_000).toISOString() } })
    .limit(50)
    .toArray();
  let marked = 0;
  for (const s of ended) marked += (await finalizeSession(s, now.getTime())).records.length;
  return { classes: ended.length, marked };
}

export async function cronLiveFinalize(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("live-finalize", 55, () => liveFinalize());
}

/** Daily: practicals due tomorrow or overdue (up to 7 days) and not sent get a reminder, once a day (decision 6). */
export async function practicalReminders(now = new Date()) {
  const today = indiaDate(now);
  const tomorrow = indiaDate(new Date(now.getTime() + 86_400_000));
  const weekAgo = indiaDate(new Date(now.getTime() - 7 * 86_400_000));
  const lessons = await col("lessons")
    .find({ practicalPrompt: { $exists: true, $ne: "" }, status: { $ne: "draft" } }, { projection: { courseId: 1, dayNumber: 1, practicalDueDays: 1 } })
    .toArray();
  const courseIds = [...new Set(lessons.map((l) => l.courseId))];
  const active = new Set((await col("students").find({ status: "active" }, { projection: { _id: 1 } }).toArray()).map((s) => s._id));
  const enrolments = (await col("enrollments").find({ courseId: { $in: courseIds } }, { projection: { studentId: 1, courseId: 1, batchId: 1, enrolledAt: 1 } }).toArray()).filter((e) => active.has(e.studentId));
  const batches = new Map((await col("batches").find({}, { projection: { startDate: 1, holidays: 1 } }).toArray()).map((b) => [b._id, b]));
  const sent = new Set((await col("submissions").find({ studentId: { $in: enrolments.map((e) => e.studentId) } }, { projection: { studentId: 1, lessonId: 1 } }).toArray()).map((s) => `${s.studentId}:${s.lessonId}`));
  let queued = 0;
  let due = 0;
  for (const e of enrolments) {
    for (const l of lessons) {
      if (l.courseId !== e.courseId || sent.has(`${e.studentId}:${l._id}`)) continue;
      const date = practicalDueDate(l, DEFAULT_PRACTICAL_DUE_DAYS, e.batchId ? batches.get(e.batchId) : undefined, e.enrolledAt);
      if (!date || !(date === tomorrow || (date < today && date >= weekAgo))) continue;
      due += 1;
      if (queued >= 500) continue;
      if (await queuePracticalReminder(e.studentId, l._id, date, `auto:${today}`)) queued += 1;
    }
  }
  return { due, queued };
}

export async function cronPracticalReminders(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("practical-reminders", 55, () => practicalReminders());
}

/** 00:30 IST: yesterday's numbers into `dailyStats` (writing a day again just replaces it). */
export async function dailyStats(now = new Date()) {
  return writeDailyStats(indiaDate(new Date(now.getTime() - 86_400_000)));
}

export async function cronDailyStats(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("daily-stats", 110, () => dailyStats());
}

const COUNTED = { status: { $nin: ["pending", "failed"] } } as const;
const WEEK = 7 * 86_400_000;

/**
 * Daily at 10:00 IST: students with fees due get a reminder, at most once a week each (a manual reminder in the
 * last week counts) and at most 100 a run, so a big list spreads over days instead of using the email cap.
 * Switched off with the "fee reminder" message setting.
 */
export async function feeReminders(now = new Date(), max = 100) {
  const settings = await col("settings").findOne({ _id: "notifications" });
  if ((settings?.events as Record<string, boolean> | undefined)?.fee_reminder === false) return { due: 0, queued: 0, off: true };
  const active = (await col("students").find({ status: "active" }, { projection: { name: 1, email: 1, phone: 1 } }).toArray());
  const byId = new Map(active.map((s) => [s._id, s]));
  const enrolments = (await col("enrollments").find({ studentId: { $in: [...byId.keys()] }, netFee: { $gt: 0 } }, { projection: { studentId: 1, courseId: 1, netFee: 1 } }).toArray());
  const paid = new Map(
    (
      await col("fees")
        .aggregate<{ _id: { s: string; c: string }; paid: number }>([
          { $match: { ...COUNTED, studentId: { $in: [...byId.keys()] } } },
          { $group: { _id: { s: "$studentId", c: "$courseId" }, paid: { $sum: { $subtract: ["$amount", { $ifNull: ["$refundedAmount", 0] }] } } } },
        ])
        .toArray()
    ).map((p) => [`${p._id.s}:${p._id.c}`, p.paid])
  );
  const recent = new Set(
    (await col("feeReminders").find({ sentAt: { $gte: new Date(now.getTime() - WEEK).toISOString() } }, { projection: { studentId: 1, courseId: 1 } }).toArray()).map((r) => `${r.studentId}:${r.courseId}`)
  );
  const courses = new Map((await col("courses").find({ _id: { $in: [...new Set(enrolments.map((e) => e.courseId))] } }, { projection: { title: 1 } }).toArray()).map((c) => [c._id, c.title]));
  const week = Math.floor(now.getTime() / WEEK);
  let due = 0;
  let queued = 0;
  for (const e of enrolments) {
    const amount = Math.max(0, (e.netFee ?? 0) - (paid.get(`${e.studentId}:${e.courseId}`) ?? 0));
    if (amount <= 0) continue;
    due += 1;
    if (queued >= max || recent.has(`${e.studentId}:${e.courseId}`)) continue;
    const student = byId.get(e.studentId)!;
    const reminder = { _id: newId(), studentId: e.studentId, courseId: e.courseId, amount, sentAt: now.toISOString(), auto: true };
    if (await queueFeeReminder(student, amount, courses.get(e.courseId) ?? "your course", `auto:${e._id}:${week}`)) {
      await col("feeReminders").insertOne(reminder);
      queued += 1;
    }
  }
  return { due, queued };
}

export async function cronFeeReminders(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("fee-reminders", 55, () => feeReminders());
}

/**
 * 01:30 IST: uploads never finished after a day (record and file), Google sign-ins that never finished
 * registering after 30 days, and failed messages older than 90 days. 200 of each a run.
 */
export async function cleanup(now = new Date()) {
  const dayAgo = new Date(now.getTime() - 86_400_000);
  const pending = await col("uploads").find({ status: "pending", createdAt: { $lt: dayAgo } }, { projection: { key: 1 } }).limit(200).toArray();
  let files = 0;
  for (const u of pending) {
    try {
      await r2().remove(u.key);
      files += 1;
    } catch (e) {
      log.warn("cleanup_file_delete_failed", { uploadId: u._id, ...errorFields(e) });
      continue;
    }
    await col("uploads").deleteOne({ _id: u._id, status: "pending" });
  }
  const stale = await col("users").find({ status: "pending_profile", studentId: { $exists: false }, createdAt: { $lt: new Date(now.getTime() - 30 * 86_400_000) } }, { projection: { _id: 1 } }).limit(200).toArray();
  const users = stale.length ? (await col("users").deleteMany({ _id: { $in: stale.map((u) => u._id) }, status: "pending_profile" })).deletedCount : 0;
  const oldFailed = await col("outbox").find({ status: "failed", createdAt: { $lt: new Date(now.getTime() - 90 * 86_400_000) } }, { projection: { _id: 1 } }).limit(200).toArray();
  const messages = oldFailed.length ? (await col("outbox").deleteMany({ _id: { $in: oldFailed.map((m) => m._id) } })).deletedCount : 0;
  return { uploads: files, users, messages };
}

export async function cronCleanup(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("cleanup", 55, () => cleanup());
}

/** 02:30 IST: every collection to R2 (see backup.ts). */
export async function cronBackupExport(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("backup-export", 290, async () => {
    const out = await exportBackup(indiaDate());
    return "skipped" in out ? out : { date: out.date, collections: out.collections.length, documents: out.collections.reduce((t, c) => t + c.documents, 0) };
  });
}

/** Every hour at :55: sign-in failures, bad signatures, storage, email use and stopped jobs (security-alerts.ts). */
export async function cronSecurityAlerts(req: NextRequest) {
  if (!authorised(req)) return fail("unauthenticated", "Not allowed.");
  return runJob("security-alerts", 55, () => securityCheck());
}
