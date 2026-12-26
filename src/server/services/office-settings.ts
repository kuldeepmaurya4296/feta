import "server-only";
import { z } from "zod";
import type {
  AcademySettings,
  ActivityEntry,
  ActivityEntity,
  BillingSettings,
  Enquiry,
  Faculty,
  NotificationSettings,
  OutboxMessage,
  PrivacyRequest,
  UserAccount,
} from "@/data/types";
import { can } from "@/lib/permissions";
import { ok, type Result } from "@/lib/result";
import { billingSchema, optionalText } from "@/lib/schemas";
import { need } from "../auth/rbac";
import type { SessionUser } from "../auth/session";
import { col } from "../db/collections";
import { env, smtpConfigured } from "../env";
import { HttpError } from "../http/errors";
import { newId } from "../ids";
import { asResult, audit, indiaDate, invalidate, nowIso, TAGS } from "./common";
import { accountOut } from "./office";
import { studentOut } from "./people-read";

/**
 * Academy, billing and message settings, privacy requests (DPDP Act) and the logs (M6). The browser store
 * gets one copy for Admin → Settings, Staff, Enquiries and Activity (`GET /admin/office`).
 */

// ---------------------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------------------

export const academyInput = z
  .strictObject({
    name: z.string().trim().min(1).max(150),
    shortName: z.string().trim().min(1).max(30),
    city: z.string().trim().max(100),
    address: z.string().trim().max(300),
    helpline: z.string().trim().max(30),
    email: z.string().trim().max(200),
    certificateAttendancePercent: z.number().int().min(0).max(100),
    livePresentPercent: z.number().int().min(1).max(100),
    feeReminderTemplate: z.string().trim().max(500),
    signatoryName: z.string().trim().max(100),
    signatoryTitle: z.string().trim().max(100),
  })
  .partial();

export function updateAcademy(user: SessionUser, patch: z.infer<typeof academyInput>): Promise<Result<AcademySettings>> {
  return asResult(async () => {
    need(user, "settings.manage");
    if (!Object.keys(patch).length) throw new HttpError("invalid", "Nothing to save.");
    const doc = await col("settings").findOneAndUpdate({ _id: "academy" }, { $set: patch }, { upsert: true, returnDocument: "after", projection: { _id: 0 } });
    await audit(user, { entity: "settings", entityId: "academy", action: "updated", summary: `Changed academy details: ${Object.keys(patch).join(", ")}` });
    // The name, city and contact details show on the public website.
    invalidate(TAGS.website);
    return ok(doc as unknown as AcademySettings);
  });
}

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const billingInput = billingSchema.strict();

export function updateBilling(user: SessionUser, input: z.infer<typeof billingInput>): Promise<Result<BillingSettings>> {
  return asResult(async () => {
    need(user, "settings.manage");
    const gstin = input.gstin.trim().toUpperCase();
    if (input.gstEnabled && !GSTIN.test(gstin)) throw new HttpError("invalid", "Enter a valid 15-character GSTIN, e.g. 23ABCDE1234F1Z5.", "gstin");
    const next = { ...input, gstin };
    const doc = await col("settings").findOneAndUpdate({ _id: "billing" }, { $set: next }, { upsert: true, returnDocument: "after", projection: { _id: 0 } });
    await audit(user, { entity: "settings", entityId: "billing", action: "updated", summary: next.gstEnabled ? `GST receipts on (${next.ratePercent}%)` : "GST receipts off" });
    return ok(doc as unknown as BillingSettings);
  });
}

const channel = z.strictObject({ sender: z.string().trim().max(100) }).partial();
const EVENTS = ["otp", "registration", "fee_receipt", "batch_assigned", "live_reminder", "password_reset", "fee_reminder", "practical_due", "security_alert"] as const;
export const notificationInput = z.strictObject({
  email: channel.optional(),
  whatsapp: channel.optional(),
  sms: channel.optional(),
  events: z.partialRecord(z.enum(EVENTS), z.boolean()).optional(),
});

/** Whether each provider has its keys on the server; never the keys themselves. */
function withConfigured(doc: Partial<NotificationSettings>): NotificationSettings {
  const e = env();
  const ch = (c: Partial<NotificationSettings["email"]> | undefined, configured: boolean) => ({ sender: c?.sender ?? "", configured });
  return {
    email: ch(doc.email, smtpConfigured()),
    whatsapp: ch(doc.whatsapp, Boolean(e.WHATSAPP_ACCESS_TOKEN)),
    sms: ch(doc.sms, Boolean(e.SMS_API_KEY)),
    events: { ...(doc.events ?? {}) } as NotificationSettings["events"],
  };
}

export function updateNotificationSettings(user: SessionUser, patch: z.infer<typeof notificationInput>): Promise<Result<NotificationSettings>> {
  return asResult(async () => {
    need(user, "settings.manage");
    const set: Record<string, unknown> = {};
    for (const c of ["email", "whatsapp", "sms"] as const) if (patch[c]?.sender !== undefined) set[`${c}.sender`] = patch[c]!.sender;
    for (const [k, v] of Object.entries(patch.events ?? {})) if (typeof v === "boolean") set[`events.${k}`] = v;
    if (!Object.keys(set).length) throw new HttpError("invalid", "Nothing to save.");
    const doc = await col("settings").findOneAndUpdate({ _id: "notifications" }, { $set: set }, { upsert: true, returnDocument: "after", projection: { _id: 0 } });
    await audit(user, { entity: "settings", entityId: "notifications", action: "updated", summary: "Changed message settings" });
    return ok(withConfigured(doc as unknown as NotificationSettings));
  });
}

// ---------------------------------------------------------------------------------------------------------
// Privacy requests (DPDP Act)
// ---------------------------------------------------------------------------------------------------------

export const privacyRequestInput = z.strictObject({ type: z.enum(["export", "deletion"]), reason: optionalText(500) });

/** A student asks for their data or for it to be deleted. One open request of each kind at a time. */
export function createMyPrivacyRequest(user: SessionUser, input: z.infer<typeof privacyRequestInput>): Promise<Result<PrivacyRequest>> {
  return asResult(async () => {
    const studentId = user.studentId;
    if (!studentId) throw new HttpError("forbidden", "This is for students only.");
    if (await col("privacyRequests").findOne({ studentId, type: input.type, status: "open" }, { projection: { _id: 1 } }))
      throw new HttpError("conflict", "You already have an open request of this kind. The centre will reply soon.");
    const request: PrivacyRequest = { _id: newId(), studentId, type: input.type, ...(input.reason ? { reason: input.reason } : {}), status: "open", createdAt: nowIso() };
    await col("privacyRequests").insertOne(request);
    return ok(request);
  });
}

export async function myPrivacyRequests(user: SessionUser): Promise<Result<{ privacyRequests: PrivacyRequest[] }>> {
  if (!user.studentId) throw new HttpError("forbidden", "This is for students only.");
  return ok({ privacyRequests: await col("privacyRequests").find({ studentId: user.studentId }).sort({ createdAt: -1 }).limit(50).toArray() });
}

/** Everything the academy holds about one student, without staff notes or other people's data. */
export async function studentDataExport(studentId: string) {
  const mine = { studentId };
  const [academy, student, account, enrollments, payments, refunds, attendance, lessonProgress, quizAttempts, practicalSubmissions, assessmentResults, certificates, supportTickets, bookmarks, lessonNotes, privacyRequests] =
    await Promise.all([
      col("settings").findOne({ _id: "academy" }, { projection: { name: 1 } }),
      col("students").findOne({ _id: studentId }),
      col("users").findOne({ studentId }, { projection: { email: 1, phone: 1, lastSignInAt: 1, createdAt: 1 } }),
      col("enrollments").find(mine, { projection: { feeVersion: 0 } }).toArray(),
      col("fees").find(mine, { projection: { razorpayOrderId: 0, razorpayPaymentId: 0 } }).toArray(),
      col("refunds").find(mine, { projection: { razorpayRefundId: 0 } }).toArray(),
      col("attendance").find(mine).toArray(),
      col("lessonProgress").find(mine).toArray(),
      col("quizAttempts").find(mine, { projection: { answers: 0 } }).toArray(),
      col("submissions").find(mine).toArray(),
      col("assessmentResults").find(mine).toArray(),
      col("certificates").find(mine).toArray(),
      col("supportTickets").find(mine).toArray(),
      col("bookmarks").find(mine).toArray(),
      col("lessonNotes").find(mine).toArray(),
      col("privacyRequests").find(mine).toArray(),
    ]);
  if (!student) throw new HttpError("not_found", "This student doesn't exist.");
  const { adminNotes, ...profile } = studentOut(student);
  void adminNotes;
  return {
    exportedAt: nowIso(),
    academy: (academy as { name?: string } | null)?.name ?? "FETA",
    student: profile,
    account: account ? { email: account.email ?? "", phone: account.phone ?? "", lastLoginAt: account.lastSignInAt, createdAt: account.createdAt } : null,
    enrollments,
    payments,
    refunds,
    attendance,
    lessonProgress,
    quizAttempts,
    practicalSubmissions,
    assessmentResults,
    certificates,
    supportTickets,
    bookmarks,
    lessonNotes,
    privacyRequests,
  };
}

/** GET /me/export: only ever the signed-in student's own data. */
export function exportMyData(user: SessionUser) {
  return asResult(async () => {
    if (!user.studentId) throw new HttpError("forbidden", "This is for students only.");
    return ok(await studentDataExport(user.studentId));
  });
}

export function exportStudentData(user: SessionUser, studentId: string) {
  return asResult(async () => {
    need(user, "privacy.manage");
    const data = await studentDataExport(studentId);
    await audit(user, { entity: "privacy", entityId: studentId, action: "exported", summary: `Exported the data of ${data.student.name}` });
    return ok(data);
  });
}

export const resolveInput = z.strictObject({ status: z.enum(["completed", "rejected"]), resolution: z.string().trim().min(1, "Write what was done.").max(1000) });

export function resolvePrivacyRequest(user: SessionUser, id: string, input: z.infer<typeof resolveInput>): Promise<Result<PrivacyRequest>> {
  return asResult(async () => {
    need(user, "privacy.manage");
    const by = (await col("users").findOne({ _id: user.userId }, { projection: { name: 1 } }))?.name ?? "Staff";
    const saved = await col("privacyRequests").findOneAndUpdate(
      { _id: id, status: "open" },
      { $set: { status: input.status, resolution: input.resolution, resolvedAt: nowIso(), resolvedBy: by } },
      { returnDocument: "after" }
    );
    if (!saved) throw new HttpError("conflict", "This request is already closed or doesn't exist.");
    await audit(user, { entity: "privacy", entityId: id, action: input.status, summary: `${input.status === "completed" ? "Completed" : "Rejected"} a data ${saved.type} request` });
    return ok(saved);
  });
}

// ---------------------------------------------------------------------------------------------------------
// The office copy for the browser store
// ---------------------------------------------------------------------------------------------------------

const ENTITIES = new Set<string>(["fee", "refund", "attendance", "certificate", "student", "enrollment", "staff", "settings", "coupon", "course", "batch", "privacy"]);
/** Codes never leave the server, not even to admins. */
const SECRET_EVENTS = new Set(["otp", "password_reset"]);

export interface OfficeSnapshot {
  faculty?: Faculty[];
  accounts?: UserAccount[];
  enquiries?: Enquiry[];
  privacyRequests?: PrivacyRequest[];
  activityLog?: ActivityEntry[];
  outbox?: OutboxMessage[];
  academy?: AcademySettings;
  billing?: BillingSettings;
  notificationSettings?: NotificationSettings;
}

/** GET /admin/office: each part only for staff whose role allows it. */
export async function officeSnapshot(user: SessionUser): Promise<Result<OfficeSnapshot>> {
  const r = user.role;
  const settings = can(r, "settings.manage");
  const [faculty, users, enquiries, privacyRequests, activity, outbox, academy, billing, notifications] = await Promise.all([
    can(r, "faculty.view") || can(r, "batches.view") ? col("faculty").find({}).limit(1000).toArray() : null,
    can(r, "staff.manage")
      ? col("users").find({ role: { $ne: "student" } }, { projection: { passwordHash: 0, googleSub: 0, tokenVersion: 0 } }).limit(1000).toArray()
      : col("users").find({ _id: user.userId }, { projection: { passwordHash: 0, googleSub: 0, tokenVersion: 0 } }).toArray(),
    can(r, "enquiries.manage") ? col("enquiries").find({}).sort({ createdAt: -1 }).limit(2000).toArray() : null,
    can(r, "privacy.manage") ? col("privacyRequests").find({}).sort({ createdAt: -1 }).limit(1000).toArray() : null,
    can(r, "activity.view") ? col("activityLog").find({}).sort({ at: -1 }).limit(500).toArray() : null,
    settings ? col("outbox").find({}).sort({ createdAt: -1 }).limit(500).toArray() : null,
    col("settings").findOne({ _id: "academy" }, { projection: { _id: 0 } }),
    settings || can(r, "fees.view") ? col("settings").findOne({ _id: "billing" }, { projection: { _id: 0 } }) : null,
    settings ? col("settings").findOne({ _id: "notifications" }, { projection: { _id: 0 } }) : null,
  ]);
  let activityLog: ActivityEntry[] | undefined;
  if (activity) {
    const actorIds = [...new Set(activity.map((a) => a.actorId))];
    const names = new Map((await col("users").find({ _id: { $in: actorIds } }, { projection: { name: 1 } }).toArray()).map((u) => [u._id, u.name]));
    activityLog = activity.map((a) => ({
      _id: a._id,
      at: new Date(a.at).toISOString(),
      actorId: a.actorId,
      actorName: names.get(a.actorId) ?? (a.actorRole === "system" ? "System" : "Former user"),
      actorRole: a.actorRole,
      entity: (ENTITIES.has(a.entity) ? a.entity : "settings") as ActivityEntity,
      entityId: a.entityId ?? "",
      action: a.action,
      summary: a.summary,
    }));
  }
  return ok({
    ...(faculty ? { faculty } : {}),
    accounts: users.map(accountOut),
    ...(enquiries ? { enquiries } : {}),
    ...(privacyRequests ? { privacyRequests } : {}),
    ...(activityLog ? { activityLog } : {}),
    ...(outbox
      ? {
          outbox: outbox.map((m) => ({
            _id: m._id,
            event: m.event,
            channel: m.channel,
            to: m.to,
            recipientName: m.recipientName,
            ...(m.studentId ? { studentId: m.studentId } : {}),
            ...(m.subject ? { subject: m.subject } : {}),
            body: SECRET_EVENTS.has(m.event) ? "" : m.body,
            status: m.status === "sent" ? ("sent" as const) : m.status === "failed" ? ("failed" as const) : ("queued" as const),
            createdAt: new Date(m.createdAt).toISOString(),
          })),
        }
      : {}),
    ...(academy ? { academy: academy as unknown as AcademySettings } : {}),
    ...(billing ? { billing: billing as unknown as BillingSettings } : {}),
    ...(notifications ? { notificationSettings: withConfigured(notifications as unknown as NotificationSettings) } : {}),
  });
}

/** The scheduled jobs and today's email count, for Settings → Messages (admins). */
export interface JobStatus {
  jobs: { name: string; lastStartedAt: string | null; lastFinishedAt: string | null; lastStatus: "ok" | "failed" | "running" | null; lastError: string | null }[];
  emailsToday: { sent: number; limit: number };
}

export const JOB_NAMES = ["outbox", "reconcile", "live-reminders", "live-finalize", "practical-reminders", "fee-reminders", "daily-stats", "cleanup", "backup-export", "security-alerts"] as const;

export function jobStatus(user: SessionUser): Promise<Result<JobStatus>> {
  return asResult(async () => {
    need(user, "settings.manage");
    const [runs, counter] = await Promise.all([
      col("jobRuns").find({ _id: { $in: [...JOB_NAMES] } }).toArray(),
      col("counters").findOne({ _id: `email:${indiaDate()}` }),
    ]);
    const byName = new Map(runs.map((r) => [r._id, r]));
    const now = new Date();
    const iso = (d?: Date) => (d ? new Date(d).toISOString() : null);
    return ok({
      jobs: JOB_NAMES.map((name) => {
        const r = byName.get(name);
        const running = Boolean(r?.lockedUntil && new Date(r.lockedUntil) > now);
        return { name, lastStartedAt: iso(r?.lastStartedAt), lastFinishedAt: iso(r?.lastFinishedAt), lastStatus: running ? "running" : (r?.lastStatus ?? null), lastError: r?.lastError ?? null };
      }),
      emailsToday: { sent: Math.max(0, Number((counter as { seq?: number } | null)?.seq ?? 0)), limit: env().EMAIL_DAILY_LIMIT },
    });
  });
}
