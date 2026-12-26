import "server-only";
import type { AuthEventType } from "../db/types";
import { col } from "../db/collections";
import { db } from "../db/client";
import { env } from "../env";
import { hitRateLimit, peekRateLimit, type RateLimitRule } from "../http/rate-limit";
import { log } from "../log";
import { indiaDate } from "./common";
import { queueMessage } from "./outbox";

/**
 * The hourly security and health check (docs/backend/11-vapt.md §7, 10-deployment.md §6). It counts what
 * went wrong in the last hour and emails every active admin once a day per kind of alert when a count
 * passes its limit. Logs on Vercel keep the detail; this makes sure someone looks.
 */

/** Sign-in and access events per hour before an alert. Normal use stays far below these. */
export const EVENT_LIMITS: Partial<Record<AuthEventType, { limit: number; label: string }>> = {
  sign_in_failed: { limit: 50, label: "failed sign-ins" },
  otp_failed: { limit: 50, label: "wrong sign-in codes" },
  access_denied: { limit: 100, label: "refused requests (403)" },
  rate_limited: { limit: 200, label: "requests stopped by a rate limit (429)" },
};

export type SignatureKind = "webhook" | "checkout" | "cron";
/** Razorpay never sends a bad webhook signature unless the secret is wrong, so one is enough. */
export const SIGNATURE_LIMITS: Record<SignatureKind, { limit: number; label: string }> = {
  webhook: { limit: 1, label: "Razorpay webhooks with a bad signature (check RAZORPAY_WEBHOOK_SECRET)" },
  checkout: { limit: 5, label: "payment confirmations with a bad signature" },
  cron: { limit: 5, label: "cron calls with a wrong CRON_SECRET" },
};

const signatureRule = (kind: SignatureKind): RateLimitRule => ({ name: `bad-signature-${kind}`, limit: Number.MAX_SAFE_INTEGER, windowSec: 3600 });

/**
 * Counts a bad signature in this hour's counter instead of writing a record each time, so someone sending
 * junk to the webhook can't fill the database. The counter expires with its hour.
 */
export async function countBadSignature(kind: SignatureKind) {
  try {
    await hitRateLimit(signatureRule(kind), "all");
  } catch (e) {
    log.warn("bad_signature_count_failed", { kind, message: (e as Error).message });
  }
}

/** Jobs that should have finished recently, with how long a gap means the cron has stopped. */
const JOB_MAX_GAP_MINUTES: Record<string, number> = {
  outbox: 30,
  reconcile: 3 * 60,
  "live-reminders": 60,
  "live-finalize": 60,
  "practical-reminders": 26 * 60,
  "fee-reminders": 26 * 60,
  "daily-stats": 26 * 60,
  cleanup: 26 * 60,
  "backup-export": 26 * 60,
};

export interface SecurityAlert {
  kind: string;
  message: string;
}

export interface SecurityCheck {
  alerts: SecurityAlert[];
  emailed: number;
  storageMb: number;
}

const ALERT_SHARE = 0.8;

/** Runs every check. `now` is for tests; the cron runs at :55 so the hour's counters are still there. */
export async function securityCheck(now = new Date()): Promise<SecurityCheck> {
  const alerts: SecurityAlert[] = [];
  const hourAgo = new Date(now.getTime() - 3600_000);

  // 1. Sign-in failures, refused and rate-limited requests in the last hour.
  const types = Object.keys(EVENT_LIMITS) as AuthEventType[];
  const counts = await col("authEvents")
    .aggregate<{ _id: AuthEventType; n: number }>([{ $match: { at: { $gte: hourAgo, $lte: now }, type: { $in: types } } }, { $group: { _id: "$type", n: { $sum: 1 } } }])
    .toArray();
  for (const { _id, n } of counts) {
    const rule = EVENT_LIMITS[_id];
    if (rule && n >= rule.limit) alerts.push({ kind: _id, message: `${n} ${rule.label} in the last hour (alert at ${rule.limit}).` });
  }

  // 2. Bad signatures this hour.
  for (const kind of Object.keys(SIGNATURE_LIMITS) as SignatureKind[]) {
    const n = await peekRateLimit(signatureRule(kind), "all", { now });
    if (n >= SIGNATURE_LIMITS[kind].limit) alerts.push({ kind: `signature_${kind}`, message: `${n} ${SIGNATURE_LIMITS[kind].label} this hour.` });
  }

  // 3. Database size against the plan's storage (Atlas Free: 512 MB).
  const stats = (await db().command({ dbStats: 1, scale: 1024 * 1024 })) as { dataSize?: number; indexSize?: number };
  const storageMb = Math.round(((stats.dataSize ?? 0) + (stats.indexSize ?? 0)) * 10) / 10;
  const limitMb = env().ATLAS_STORAGE_LIMIT_MB;
  if (storageMb >= limitMb * ALERT_SHARE) {
    alerts.push({ kind: "storage", message: `The database uses ${storageMb} MB of ${limitMb} MB. Move to Atlas Flex or M10, or clear old data, before writes stop.` });
  }

  // 4. Today's email against Gmail's daily limit.
  const sent = Number(((await col("counters").findOne({ _id: `email:${indiaDate(now)}` })) as { seq?: number } | null)?.seq ?? 0);
  const emailLimit = env().EMAIL_DAILY_LIMIT;
  if (sent >= emailLimit * ALERT_SHARE) {
    alerts.push({ kind: "email_limit", message: `${sent} of ${emailLimit} emails sent today. Reminders wait for tomorrow once the limit is reached; codes and receipts still go.` });
  }

  // 5. Messages that gave up in the last day.
  const failed = await col("outbox").countDocuments({ status: "failed", createdAt: { $gte: new Date(now.getTime() - 86400_000) } });
  if (failed >= 5) alerts.push({ kind: "outbox_failed", message: `${failed} messages failed to send in the last day. Check the SMTP settings and Settings → Message log.` });

  // 6. Jobs that failed or stopped running.
  const runs = await col("jobRuns").find({ _id: { $in: Object.keys(JOB_MAX_GAP_MINUTES) } }).toArray();
  for (const r of runs) {
    const gap = JOB_MAX_GAP_MINUTES[r._id];
    const last = r.lastFinishedAt ? new Date(r.lastFinishedAt).getTime() : 0;
    if (r.lastStatus === "failed") alerts.push({ kind: `job_${r._id}`, message: `The ${r._id} job failed: ${r.lastError ?? "no reason recorded"}.` });
    else if (last && now.getTime() - last > gap * 60_000) alerts.push({ kind: `job_${r._id}`, message: `The ${r._id} job hasn't finished since ${new Date(last).toISOString()}. Check Vercel → Cron Jobs.` });
  }

  const emailed = alerts.length ? await emailAdmins(alerts, now) : 0;
  if (alerts.length) log.warn("security_alerts", { kinds: alerts.map((a) => a.kind).join(",") });
  return { alerts, emailed, storageMb };
}

/** One email per admin per alert kind per day (the outbox drops a repeat dedupe key). */
async function emailAdmins(alerts: SecurityAlert[], now: Date): Promise<number> {
  const admins = await col("users")
    .find({ role: "admin", status: "active", email: { $exists: true } }, { projection: { name: 1, email: 1 } })
    .toArray();
  const day = indiaDate(now);
  let queued = 0;
  for (const admin of admins) {
    for (const a of alerts) {
      const done = await queueMessage({
        event: "security_alert",
        to: { name: admin.name, email: admin.email },
        subject: `FETA LMS alert: ${a.kind.replace(/_/g, " ")}`,
        body: `Hi ${admin.name}, the hourly check found: ${a.message} This alert repeats at most once a day. — FETA LMS`,
        dedupeKey: `security:${a.kind}:${day}:${admin._id}`,
      });
      if (done) queued++;
    }
  }
  return queued;
}
