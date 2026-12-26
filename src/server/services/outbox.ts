import "server-only";
import type { ClientSession } from "mongodb";
import type { MessageEvent, NotificationSettings } from "@/data/types";
import { col } from "../db/collections";
import type { ServerOutboxDoc } from "../db/types";
import { env } from "../env";
import { runAfter } from "../http/after";
import { newId } from "../ids";
import { sendEmail } from "../integrations/mail";
import { log, maskEmail } from "../log";

/**
 * The message queue (07-integrations-jobs.md §3). Messages are written in the same transaction as the change
 * they announce (a receipt with its payment), so a rolled-back payment never emails a receipt and a committed
 * one always does. `dispatchOutbox` sends them right after the response and the `outbox` cron picks up the rest.
 */

export interface QueuedMessage {
  event: MessageEvent;
  to: { name: string; email?: string; phone?: string; studentId?: string };
  subject: string;
  body: string;
  /** One message per key, ever: a retried transaction or a second webhook can't queue it twice. */
  dedupeKey: string;
}

/** Receipts, codes and security alerts go even when the day's email limit is reached (decision F). */
const PRIORITY_1: ReadonlySet<MessageEvent> = new Set(["otp", "password_reset", "fee_receipt", "security_alert"]);

const BACKOFF_MIN = [1, 5, 30, 120, 720];
const MAX_ATTEMPTS = BACKOFF_MIN.length;

async function notificationSettings(session?: ClientSession): Promise<NotificationSettings | null> {
  const doc = await col("settings").findOne({ _id: "notifications" }, { session });
  return (doc as unknown as NotificationSettings | null) ?? null;
}

/**
 * Queues a message (email only until WhatsApp and SMS are built). Skipped when the admin switched the event
 * off or the person has no email. Upsert on `dedupeKey`, so a duplicate is a no-op, not an error that would
 * abort the caller's transaction.
 */
export async function queueMessage(msg: QueuedMessage, session?: ClientSession): Promise<boolean> {
  const settings = await notificationSettings(session);
  if (settings && settings.events?.[msg.event] === false) return false;
  const email = msg.to.email?.trim();
  if (!email) return false;
  const now = new Date();
  const doc: ServerOutboxDoc = {
    _id: newId(),
    event: msg.event,
    channel: "email",
    to: email,
    recipientName: msg.to.name,
    ...(msg.to.studentId ? { studentId: msg.to.studentId } : {}),
    // One line only: a name with a line break must never become a second mail header.
    subject: msg.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
    body: msg.body.slice(0, 5000),
    status: "queued",
    dedupeKey: msg.dedupeKey,
    attempts: 0,
    nextAttemptAt: now,
    createdAt: now,
  };
  const { _id, dedupeKey, ...rest } = doc;
  await col("outbox").updateOne({ dedupeKey }, { $setOnInsert: { _id, ...rest } }, { upsert: true, session });
  return true;
}

/** Midnight at the start of the next India day: mail held back by the daily limit waits for it. */
function nextIndiaMidnight(now = new Date()): Date {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: env().APP_TIMEZONE }).format(now);
  // Asia/Kolkata has no daylight saving: +05:30 all year.
  const midnight = new Date(`${day}T00:00:00+05:30`);
  return new Date(midnight.getTime() + 24 * 60 * 60_000 + 60_000);
}

export interface DispatchReport {
  sent: number;
  failed: number;
  deferred: number;
}

/**
 * Sends due messages, oldest first, priority mail first. Each message is claimed with a short lock, so two
 * runs at once (the after-response call and the cron) never send the same message.
 */
export async function dispatchOutbox(max = 25): Promise<DispatchReport> {
  const outbox = col("outbox");
  const report: DispatchReport = { sent: 0, failed: 0, deferred: 0 };
  for (let i = 0; i < max; i++) {
    const now = new Date();
    const msg = await outbox.findOneAndUpdate(
      {
        $or: [
          { status: "queued", nextAttemptAt: { $lte: now } },
          { status: "sending", lockedUntil: { $lt: now } },
        ],
      },
      { $set: { status: "sending", lockedUntil: new Date(now.getTime() + 2 * 60_000) }, $inc: { attempts: 1 } },
      { sort: { nextAttemptAt: 1 }, returnDocument: "after" }
    );
    if (!msg) break;
    const res = await sendEmail({ to: msg.to, subject: msg.subject ?? "FETA", text: msg.body, priority: PRIORITY_1.has(msg.event) ? 1 : 2 });
    if (res.sent) {
      await outbox.updateOne({ _id: msg._id }, { $set: { status: "sent", sentAt: new Date() }, $unset: { lockedUntil: "", lastError: "" } });
      report.sent += 1;
    } else if (res.reason === "daily_limit") {
      // Not a failure: tried again after midnight, without using up an attempt.
      await outbox.updateOne(
        { _id: msg._id },
        { $set: { status: "queued", nextAttemptAt: nextIndiaMidnight(), lastError: "daily_limit" }, $inc: { attempts: -1 }, $unset: { lockedUntil: "" } }
      );
      report.deferred += 1;
    } else if (res.reason === "not_configured" || msg.attempts >= MAX_ATTEMPTS) {
      await outbox.updateOne({ _id: msg._id }, { $set: { status: "failed", lastError: res.reason }, $unset: { lockedUntil: "" } });
      log.warn("outbox_gave_up", { messageId: msg._id, event: msg.event, to: maskEmail(msg.to), reason: res.reason });
      report.failed += 1;
    } else {
      const wait = BACKOFF_MIN[Math.min(msg.attempts - 1, BACKOFF_MIN.length - 1)];
      await outbox.updateOne(
        { _id: msg._id },
        { $set: { status: "queued", nextAttemptAt: new Date(Date.now() + wait * 60_000), lastError: res.reason }, $unset: { lockedUntil: "" } }
      );
      report.deferred += 1;
    }
  }
  return report;
}

/** After a commit that queued mail: send it now, after the response, instead of waiting for the cron. */
export const sendQueuedSoon = () => runAfter(() => dispatchOutbox(10));
