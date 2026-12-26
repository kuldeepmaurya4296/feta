import "server-only";
import type { ClientSession } from "mongodb";
import { z } from "zod";
import type { Course, PaymentMode } from "@/data/types";
import { couponPrice, couponProblem, gstBreakup } from "@/data/lookup";
import { can } from "@/lib/permissions";
import { fail, ok, type Result } from "@/lib/result";
import { centrePaymentSchema, couponSchema, refundSchema } from "@/lib/schemas/payments";
import { id, isoDate, optionalText, paymentMode, rupees } from "@/lib/schemas/common";
import { formatINR } from "@/lib/utils";
import type { SessionUser } from "../auth/session";
import { withTransaction } from "../db/client";
import { col, type EnrollmentDoc, type FeeDoc, type RefundDoc } from "../db/collections";
import { nextNumber, shortFinancialYear } from "../db/counters";
import { apiPaymentsOn } from "../env";
import { HttpError, isDuplicateKey } from "../http/errors";
import { newId } from "../ids";
import { FAKE_SECRET, gateway, hmacHex, type RzpPayment } from "../integrations/razorpay";
import { errorFields, log } from "../log";
import { asResult, audit, escapeRegex, indiaDate, paymentRef } from "./common";
import { queueFeeReminder, queueReceiptMessage } from "./messages";
import { sendQueuedSoon } from "./outbox";
import { countBadSignature } from "./security-alerts";

/**
 * Fees, online payments, refunds and coupons (04-rest-api.md, 07-integrations-jobs.md §1). Money rules follow
 * the browser (src/services/payments.ts, src/context/LMSContext.tsx) with what only a server can do:
 * - prices come from the course and the coupon here, never from the page;
 * - a payment counts only after Razorpay says it was captured, checked by signature *and* by asking Razorpay;
 * - "mark paid" is one idempotent transaction shared by the checkout return, the webhook and the reconcile job;
 * - every payment or refund on an enrolment bumps `feeVersion`, so two at once conflict and the second is
 *   checked again against the new totals (no overpaying, no refunding twice).
 * Amounts are whole rupees; only Razorpay calls use paise.
 */

const closed = () => fail("unavailable", "Online payments aren't open on this site yet.");

/** Payments that count: success, or older rows with no status (they were successful centre payments). */
const COUNTS = { status: { $nin: ["pending", "failed"] } } as const;

const MODE_FROM_METHOD: Record<string, PaymentMode> = { upi: "UPI", card: "Card", netbanking: "Net Banking", emi: "Card", wallet: "UPI" };

async function actorName(user: SessionUser) {
  const u = await col("users").findOne({ _id: user.userId }, { projection: { name: 1 } });
  return u?.name ?? "Staff";
}

/** Makes two payment or refund changes on one enrolment conflict, so the second re-checks the totals. */
async function lockEnrollment(enrollmentId: string | undefined, session: ClientSession) {
  if (enrollmentId) await col("enrollments").updateOne({ _id: enrollmentId }, { $inc: { feeVersion: 1 } }, { session });
}

export interface FeeState {
  enrollment: EnrollmentDoc | null;
  netFee: number;
  paid: number;
  due: number;
}

/** Same sums as the browser's getCourseFeeSummary: net fee minus successful payments, refunds taken off. */
export async function feeState(studentId: string, courseId: string, session?: ClientSession, course?: Pick<Course, "offerPrice"> | null): Promise<FeeState> {
  // One after the other: a transaction's session can't run two operations at once.
  const enrollment = await col("enrollments").findOne({ studentId, courseId }, { session });
  const payments = await col("fees").find({ studentId, courseId, ...COUNTS }, { session, projection: { amount: 1, refundedAmount: 1 } }).toArray();
  const price = course ?? (enrollment ? null : await col("courses").findOne({ _id: courseId }, { session, projection: { offerPrice: 1 } }));
  const netFee = enrollment?.netFee ?? price?.offerPrice ?? 0;
  const paid = payments.reduce((t, f) => t + f.amount - (f.refundedAmount ?? 0), 0);
  return { enrollment, netFee, paid, due: Math.max(0, netFee - paid) };
}

// ---------------------------------------------------------------------------------------------------------
// Coupons
// ---------------------------------------------------------------------------------------------------------

export const couponInput = couponSchema.extend({ expiresOn: isoDate.optional() });
export const couponCheckInput = z.object({ code: z.string().trim().toUpperCase().max(20), courseId: id });

/** What a buyer may know about a code: its discount. Never the usage count or the limit. */
export async function checkCoupon(input: z.infer<typeof couponCheckInput>, session?: ClientSession): Promise<Result<{ code: string; percent: number }>> {
  const coupon = await col("coupons").findOne({ code: input.code.trim().toUpperCase() }, { session });
  const problem = couponProblem(coupon ?? undefined, input.courseId, coupon?.usedCount ?? 0, indiaDate());
  if (problem || !coupon) return fail("invalid", problem ?? "This coupon code is not valid.", "coupon");
  return ok({ code: coupon.code, percent: coupon.percent });
}

export const listCoupons = async () => ok(await col("coupons").find({}).sort({ createdAt: -1 }).limit(500).toArray());

export async function addCoupon(user: SessionUser, input: z.infer<typeof couponInput>) {
  const coupon = { _id: newId(), ...input, createdAt: new Date().toISOString(), usedCount: 0 };
  try {
    await withTransaction(async (session) => {
      await col("coupons").insertOne(coupon, { session });
      await audit(user, { entity: "coupon", entityId: coupon._id, action: "created", summary: `Created coupon ${coupon.code} (${coupon.percent}% off)` }, session);
    });
  } catch (e) {
    if (isDuplicateKey(e)) return fail("conflict", "Another coupon already uses this code.", "code");
    throw e;
  }
  return ok(coupon);
}

export async function updateCoupon(user: SessionUser, couponId: string, input: z.infer<typeof couponInput>) {
  const unset: Record<string, ""> = {};
  for (const k of ["expiresOn", "usageLimit", "courseIds"] as const) if (input[k] === undefined) unset[k] = "";
  try {
    const next = await withTransaction(async (session) => {
      const doc = await col("coupons").findOneAndUpdate(
        { _id: couponId },
        { $set: input, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
        { session, returnDocument: "after" }
      );
      if (!doc) throw new HttpError("not_found", "Coupon not found.");
      await audit(user, { entity: "coupon", entityId: couponId, action: "updated", summary: `Updated coupon ${doc.code}${input.active === false ? " (switched off)" : ""}` }, session);
      return doc;
    });
    return ok(next);
  } catch (e) {
    if (e instanceof HttpError) return { ok: false as const, error: e.toAppError() };
    if (isDuplicateKey(e)) return fail("conflict", "Another coupon already uses this code.", "code");
    throw e;
  }
}

export async function deleteCoupon(user: SessionUser, couponId: string) {
  return withTransaction(async (session) => {
    const doc = await col("coupons").findOneAndDelete({ _id: couponId }, { session });
    if (!doc) return fail("not_found", "Coupon not found.");
    await audit(user, { entity: "coupon", entityId: couponId, action: "deleted", summary: `Deleted coupon ${doc.code}` }, session);
    return ok(true as const);
  });
}

/**
 * Counts one use. If the last use went to someone else while this student was paying, the use is still
 * honoured (the money is taken) and an admin can see it in the activity log (07 §1). A free order (100%
 * coupon) took no money, so there the limit holds: `strict` refuses and the transaction rolls back.
 */
async function useCoupon(code: string, session: ClientSession, strict = false) {
  const coupons = col("coupons");
  const counted = await coupons.updateOne(
    { code, $or: [{ usageLimit: { $exists: false } }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
    { $inc: { usedCount: 1 } },
    { session }
  );
  if (counted.modifiedCount === 1) return;
  if (strict) throw new HttpError("conflict", "This coupon has been fully used.", "couponCode");
  await coupons.updateOne({ code }, { $inc: { usedCount: 1 } }, { session });
  await col("activityLog").insertOne(
    { _id: newId(), at: new Date(), actorId: "system", actorRole: "system", entity: "coupon", action: "over_limit", summary: `Coupon ${code} was used past its limit by a payment made at the same moment` },
    { session }
  );
}

// ---------------------------------------------------------------------------------------------------------
// Online payments: order → checkout → verify (and the webhook, and the reconcile job)
// ---------------------------------------------------------------------------------------------------------

export const orderInput = z.object({
  kind: z.enum(["purchase", "due"]),
  courseId: id,
  couponCode: z.string().trim().toUpperCase().max(20).optional(),
});

export const verifyInput = z.object({
  orderId: z.string().regex(/^order_[A-Za-z0-9_]{6,40}$/),
  paymentId: z.string().regex(/^pay_[A-Za-z0-9_]{6,40}$/),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
});

export interface OrderAnswer {
  paymentId: string;
  /** Set when nothing has to be paid (a 100% coupon): the purchase is already done. */
  settled?: SettledPayment;
  orderId?: string;
  amountPaise?: number;
  currency?: "INR";
  keyId?: string;
  gateway?: "razorpay" | "fake";
  name?: string;
  description?: string;
  prefill?: { name: string; email: string; contact: string };
  /** Only from the pretend gateway: what its "checkout" would return, for a success and a decline. */
  fake?: { paymentId: string; signature: string; failPaymentId: string; failSignature: string };
}

export interface SettledPayment {
  payment: FeeDoc;
  enrollment: EnrollmentDoc | null;
}

const ORDER_REUSE_MS = 30 * 60_000;

/** POST /payments/order: prices the order on the server and opens a Razorpay order for it. */
export function createOrder(user: SessionUser, input: z.infer<typeof orderInput>): Promise<Result<OrderAnswer>> {
  return asResult(() => createOrderUnsafe(user, input));
}

async function createOrderUnsafe(user: SessionUser, input: z.infer<typeof orderInput>): Promise<Result<OrderAnswer>> {
  if (!apiPaymentsOn()) return closed();
  const studentId = user.studentId;
  if (!studentId) return fail("forbidden", "This is for students only.");
  const [student, course] = await Promise.all([
    col("students").findOne({ _id: studentId }, { projection: { name: 1, email: 1, phone: 1, status: 1 } }),
    col("courses").findOne({ _id: input.courseId }),
  ]);
  if (!student || student.status === "dropped") return fail("forbidden", "This enrolment is closed. Please contact the FETA front desk.");
  if (!course) return fail("not_found", "This course is not available.");

  let amount: number;
  let couponCode: string | undefined;
  let enrollmentId: string | undefined;
  if (input.kind === "purchase") {
    if (!course.published) return fail("not_found", "This course is not available.");
    if (await col("enrollments").findOne({ studentId, courseId: course._id }, { projection: { _id: 1 } })) return fail("conflict", "You already have this course.");
    amount = course.offerPrice;
    if (input.couponCode) {
      const c = await checkCoupon({ code: input.couponCode, courseId: course._id });
      if (!c.ok) return c;
      couponCode = c.data.code;
      amount = couponPrice(course.offerPrice, c.data.percent);
    }
  } else {
    const state = await feeState(studentId, course._id, undefined, course);
    if (!state.enrollment) return fail("not_found", "You aren't enrolled in this course.");
    if (state.due <= 0) return fail("conflict", "Nothing is due for this course.");
    // Online payment always clears the full remaining fee; part payments are taken at the centre.
    amount = state.due;
    enrollmentId = state.enrollment._id;
  }
  amount = Math.max(0, amount);

  const fees = col("fees");
  const nowIso = new Date().toISOString();
  const title = course.title;
  const note = input.kind === "purchase" ? `Course Purchase: ${title}` : `Full fee paid online — ${title}`;

  // A free purchase (100% coupon): nothing to charge, so it is enrolled at once.
  if (amount === 0) {
    const feeId = newId();
    await fees.insertOne({
      _id: feeId,
      receiptNo: await nextNumber("transaction", ""),
      studentId,
      courseId: course._id,
      category: "course_purchase",
      channel: "online",
      status: "pending",
      amount: 0,
      mode: "UPI",
      referenceId: "",
      note,
      paidAt: indiaDate(),
      createdAt: nowIso,
      orderKind: input.kind,
      ...(couponCode ? { couponCode } : {}),
      refundedAmount: 0,
    });
    try {
      return ok({ paymentId: feeId, settled: await settlePaid(feeId, null) });
    } catch (e) {
      // The coupon's last use went to someone else at the same moment: nothing is kept.
      await fees.deleteOne({ _id: feeId, status: "pending" });
      throw e;
    }
  }

  // Asking again for the same thing reuses the open order (a reload or a second click doesn't make another).
  const since = new Date(Date.now() - ORDER_REUSE_MS).toISOString();
  let fee = await fees.findOne({
    studentId,
    courseId: course._id,
    orderKind: input.kind,
    status: "pending",
    amount,
    couponCode: couponCode ?? { $exists: false },
    razorpayOrderId: { $exists: true },
    createdAt: { $gte: since },
  });
  const gw = gateway();
  if (!fee) {
    const feeId = newId();
    const order = await gw.createOrder({ amountPaise: amount * 100, receipt: feeId, notes: { feeId, studentId, courseId: course._id, kind: input.kind } });
    if (order.amount !== amount * 100) throw new Error("Razorpay order amount does not match");
    fee = {
      _id: feeId,
      receiptNo: await nextNumber("transaction", ""),
      studentId,
      courseId: course._id,
      ...(enrollmentId ? { enrollmentId } : {}),
      category: input.kind === "purchase" ? "course_purchase" : "full_payment",
      channel: "online",
      status: "pending",
      amount,
      mode: "UPI",
      referenceId: order.id,
      note,
      paidAt: indiaDate(),
      createdAt: nowIso,
      razorpayOrderId: order.id,
      orderKind: input.kind,
      ...(couponCode ? { couponCode } : {}),
      refundedAmount: 0,
    };
    await fees.insertOne(fee);
  }

  const academy = await col("settings").findOne({ _id: "academy" }, { projection: { name: 1, shortName: 1 } });
  const orderId = fee.razorpayOrderId!;
  const answer: OrderAnswer = {
    paymentId: fee._id,
    orderId,
    amountPaise: amount * 100,
    currency: "INR",
    keyId: gw.keyId,
    gateway: gw.kind,
    name: String(academy?.shortName ?? academy?.name ?? "FETA"),
    description: title,
    prefill: { name: student.name, email: student.email ?? "", contact: student.phone ?? "" },
  };
  if (gw.kind === "fake") {
    const tail = fee._id.slice(-12);
    const ok1 = `pay_fake_${tail}`;
    const bad = `pay_fake_fail_${tail}_${Date.now().toString(36)}`;
    answer.fake = { paymentId: ok1, signature: hmacHex(FAKE_SECRET, `${orderId}|${ok1}`), failPaymentId: bad, failSignature: hmacHex(FAKE_SECRET, `${orderId}|${bad}`) };
  }
  return ok(answer);
}

export type PaymentOutcome = { status: "success"; settled: SettledPayment } | { status: "failed"; payment: FeeDoc } | { status: "pending"; payment: FeeDoc };

/** POST /payments/verify: the browser says checkout succeeded; we check the signature and ask Razorpay. */
export function verifyPayment(user: SessionUser, input: z.infer<typeof verifyInput>): Promise<Result<PaymentOutcome>> {
  return asResult(() => verifyPaymentUnsafe(user, input));
}

async function verifyPaymentUnsafe(user: SessionUser, input: z.infer<typeof verifyInput>): Promise<Result<PaymentOutcome>> {
  if (!apiPaymentsOn()) return closed();
  const fee = await col("fees").findOne({ razorpayOrderId: input.orderId, studentId: user.studentId });
  if (!fee) return fail("not_found", "This payment wasn't started here.");
  if (fee.status === "success") return ok({ status: "success", settled: await settledView(fee._id) });
  const gw = gateway();
  if (!gw.checkoutSignatureValid(input.orderId, input.paymentId, input.signature)) {
    log.warn("payment_signature_invalid", { feeId: fee._id });
    await countBadSignature("checkout");
    return fail("invalid", "We couldn't confirm this payment. If money was taken, it will show here within an hour.");
  }
  return applyGatewayPayment(fee, await gw.fetchPayment(input.paymentId));
}

async function settledView(feeId: string): Promise<SettledPayment> {
  const payment = (await col("fees").findOne({ _id: feeId }))!;
  const enrollment = await col("enrollments").findOne(payment.enrollmentId ? { _id: payment.enrollmentId } : { studentId: payment.studentId, courseId: payment.courseId });
  return { payment, enrollment };
}

/** Razorpay's word on one payment, from checkout, the webhook or the reconcile job. */
export async function applyGatewayPayment(fee: FeeDoc, rzp: RzpPayment): Promise<Result<PaymentOutcome>> {
  if (rzp.order_id !== fee.razorpayOrderId) {
    log.warn("payment_order_mismatch", { feeId: fee._id });
    return fail("invalid", "This payment belongs to a different order.");
  }
  if (rzp.currency !== "INR" || rzp.amount !== fee.amount * 100) {
    log.error("payment_amount_mismatch", { feeId: fee._id, expected: fee.amount * 100, got: rzp.amount });
    return fail("invalid", "The amount paid doesn't match this order. Please contact the FETA front desk.");
  }
  if (rzp.status === "captured") return ok({ status: "success", settled: await settlePaid(fee._id, rzp) });
  if (rzp.status === "failed") return ok({ status: "failed", payment: await markFailed(fee._id, rzp.error_description ?? "The payment failed.") });
  // "authorized" or "created": auto-capture finishes it; the webhook or the reconcile job settles it then.
  return ok({ status: "pending", payment: fee });
}

/**
 * Marks an order paid: receipt number, enrolment (for a purchase), coupon use and the receipt email, in one
 * transaction. Safe to run any number of times and at the same moment from several places: the first wins,
 * the others find the payment already settled.
 */
export async function settlePaid(feeId: string, rzp: RzpPayment | null): Promise<SettledPayment> {
  const result = await withTransaction(async (session) => {
    const fee = await col("fees").findOne({ _id: feeId }, { session });
    if (!fee) throw new HttpError("not_found", "Payment not found.");
    if (fee.status === "success") return { settled: false, feeId };
    const now = new Date();
    // One at a time: a transaction's session must not run operations in parallel.
    const course = await col("courses").findOne({ _id: fee.courseId }, { session, projection: { title: 1, offerPrice: 1 } });
    const existing = await col("enrollments").findOne({ studentId: fee.studentId, courseId: fee.courseId! }, { session });
    const student = await col("students").findOne({ _id: fee.studentId }, { session, projection: { name: 1, email: 1, phone: 1 } });
    const mode: PaymentMode = (rzp?.method && MODE_FROM_METHOD[rzp.method]) || fee.mode;
    let enrollment = existing;
    if (fee.orderKind === "purchase" && enrollment) {
      // Paid twice for the same course (two tabs): the money is kept and shows for a refund.
      await col("activityLog").insertOne(
        { _id: newId(), at: now, actorId: "system", actorRole: "system", entity: "fee", entityId: fee._id, action: "duplicate_purchase", summary: `A second payment of ${formatINR(fee.amount)} was made for a course already bought. Refund it from Fees.` },
        { session }
      );
    }
    await lockEnrollment(enrollment?._id, session);
    if (fee.couponCode && fee.orderKind === "purchase") await useCoupon(fee.couponCode, session, !rzp && fee.amount === 0);

    // The receipt number comes last: every payment shares this one counter, and its lock lasts until the
    // transaction commits, so taking it late keeps a fee-deadline rush from queueing behind it. It stays in
    // the transaction so an aborted payment leaves no gap in the receipt numbers.
    const receiptNo = await nextNumber("receipt", shortFinancialYear(now), { session });
    if (fee.orderKind === "purchase" && !enrollment) {
      const offer = course?.offerPrice ?? fee.amount;
      enrollment = {
        _id: newId(),
        studentId: fee.studentId,
        courseId: fee.courseId!,
        enrolledAt: now.toISOString(),
        amountPaid: fee.amount,
        ...(fee.couponCode ? { couponUsed: fee.couponCode } : {}),
        paymentMode: mode,
        receiptNo,
        courseFee: offer,
        discount: Math.max(0, offer - fee.amount),
        netFee: fee.amount,
        feeVersion: 0,
      };
      await col("enrollments").insertOne(enrollment, { session });
    }

    const updated = await col("fees").findOneAndUpdate(
      { _id: fee._id, status: { $ne: "success" } },
      {
        $set: {
          status: "success",
          receiptNo,
          mode,
          paidAt: indiaDate(now),
          ...(rzp ? { razorpayPaymentId: rzp.id, referenceId: rzp.id } : { referenceId: `FREE-${fee.couponCode ?? ""}` }),
          ...(enrollment ? { enrollmentId: enrollment._id } : {}),
        },
        $unset: { failureReason: "" },
      },
      { session, returnDocument: "after" }
    );
    if (!updated) return { settled: false, feeId };
    if (student) await queueReceiptMessage(student, updated, course?.title ?? "your course", session);
    return { settled: true, feeId };
  }, { inLine: "numbers" });
  if (result.settled) sendQueuedSoon();
  return settledView(result.feeId);
}

/** A failed attempt keeps its transaction number (FETA-TXN-…) and Razorpay's reason. Never undoes a success. */
async function markFailed(feeId: string, reason: string): Promise<FeeDoc> {
  const fee = await col("fees").findOne({ _id: feeId });
  const course = fee?.courseId ? await col("courses").findOne({ _id: fee.courseId }, { projection: { title: 1 } }) : null;
  const doc = await col("fees").findOneAndUpdate(
    { _id: feeId, status: "pending" },
    { $set: { status: "failed", failureReason: reason.slice(0, 200), note: `Online payment failed — ${course?.title ?? "course"}` } },
    { returnDocument: "after" }
  );
  return doc ?? (await col("fees").findOne({ _id: feeId }))!;
}

// ---------------------------------------------------------------------------------------------------------
// Webhook and reconcile
// ---------------------------------------------------------------------------------------------------------

interface WebhookBody {
  event?: string;
  payload?: { payment?: { entity?: RzpPayment }; refund?: { entity?: { id: string; payment_id: string; amount: number; status: string; error_description?: string } } };
}

/**
 * POST /api/webhooks/razorpay (signature already checked by the route). Each event id is handled once; if
 * handling fails the id is released so Razorpay's retry can try again.
 */
export async function handleWebhook(eventId: string, body: WebhookBody): Promise<{ handled: boolean }> {
  const events = col("webhookEvents");
  try {
    await events.insertOne({ _id: eventId, type: String(body.event ?? "unknown").slice(0, 60), receivedAt: new Date() });
  } catch (e) {
    if (isDuplicateKey(e)) return { handled: false };
    throw e;
  }
  try {
    const payment = body.payload?.payment?.entity;
    const refund = body.payload?.refund?.entity;
    if ((body.event === "payment.captured" || body.event === "payment.failed" || body.event === "order.paid") && payment?.order_id) {
      const fee = await col("fees").findOne({ razorpayOrderId: payment.order_id });
      // Orders we didn't make (another app on the same account) are ignored.
      if (fee) await applyGatewayPayment(fee, payment);
    } else if (body.event === "refund.processed" && refund?.id) {
      await col("refunds").updateOne({ razorpayRefundId: refund.id, status: { $ne: "failed" } }, { $set: { status: "processed" } });
    } else if (body.event === "refund.failed" && refund?.id) {
      const doc = await col("refunds").findOne({ razorpayRefundId: refund.id });
      if (doc) await refundFailed(doc._id, refund.error_description ?? "Razorpay could not complete the refund.");
    }
    return { handled: true };
  } catch (e) {
    await events.deleteOne({ _id: eventId }).catch(() => undefined);
    throw e;
  }
}

/** Hourly: settles orders whose webhook never came, closes declined ones, removes abandoned ones. */
export async function reconcilePayments(now = new Date()) {
  const report = { checked: 0, settled: 0, failed: 0, removed: 0, errors: 0 };
  const older = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const pending = await col("fees")
    .find({ status: "pending", razorpayOrderId: { $exists: true }, createdAt: { $lte: older(15), $gte: older(7 * 24 * 60) } })
    .limit(100)
    .toArray();
  const gw = pending.length ? gateway() : null;
  for (const fee of pending) {
    report.checked += 1;
    try {
      const payments = await gw!.orderPayments(fee.razorpayOrderId!);
      const captured = payments.find((p) => p.status === "captured");
      if (captured) {
        const res = await applyGatewayPayment(fee, captured);
        if (res.ok && res.data.status === "success") report.settled += 1;
      } else if (payments.length && payments.every((p) => p.status === "failed") && fee.createdAt <= older(60)) {
        await markFailed(fee._id, payments.at(-1)?.error_description ?? "The payment failed.");
        report.failed += 1;
      } else if (!payments.length && fee.createdAt <= older(24 * 60)) {
        // Checkout was opened and closed: no money moved, so the attempt isn't kept.
        await col("fees").deleteOne({ _id: fee._id, status: "pending" });
        report.removed += 1;
      }
    } catch (e) {
      report.errors += 1;
      log.error("reconcile_failed", { feeId: fee._id, ...errorFields(e) });
    }
  }
  return report;
}

// ---------------------------------------------------------------------------------------------------------
// Centre payments, edits, deletes, reminders
// ---------------------------------------------------------------------------------------------------------

export const centreInput = centrePaymentSchema.extend({ referenceId: optionalText(80) });

/** POST /payments/centre: cash, UPI at the desk, bank transfer. Never more than is due. */
export function collectAtCentre(user: SessionUser, input: z.infer<typeof centreInput>): Promise<Result<FeeDoc>> {
  return asResult(() => collectAtCentreUnsafe(user, input));
}

async function collectAtCentreUnsafe(user: SessionUser, input: z.infer<typeof centreInput>): Promise<Result<FeeDoc>> {
  const course = await col("courses").findOne({ _id: input.courseId }, { projection: { title: 1, offerPrice: 1 } });
  if (!course) return fail("not_found", "Course not found.", "courseId");
  const payment = await withTransaction(async (session) => {
    const state = await feeState(input.studentId, input.courseId, session, course);
    if (!state.enrollment) throw new HttpError("invalid", "The student isn't enrolled in this course. Enrol them first.", "courseId");
    await lockEnrollment(state.enrollment._id, session);
    if (input.amount > state.due) throw new HttpError("invalid", `Only ${formatINR(state.due)} is due for this course.`, "amount");
    const now = new Date();
    const fee: FeeDoc = {
      _id: newId(),
      receiptNo: await nextNumber("receipt", shortFinancialYear(now), { session }),
      studentId: input.studentId,
      courseId: input.courseId,
      enrollmentId: state.enrollment._id,
      category: input.amount >= state.due && state.paid === 0 ? "full_payment" : "installment",
      channel: "centre",
      status: "success",
      amount: input.amount,
      mode: input.mode,
      referenceId: input.referenceId || paymentRef(input.mode),
      note: input.note || "Paid at the centre",
      paidAt: indiaDate(now),
      createdAt: now.toISOString(),
      refundedAmount: 0,
    };
    await col("fees").insertOne(fee, { session });
    const student = await col("students").findOne({ _id: input.studentId }, { session, projection: { name: 1, email: 1, phone: 1 } });
    if (student) await queueReceiptMessage(student, fee, course.title, session);
    await audit(user, { entity: "fee", entityId: fee._id, action: "collected", summary: `Collected ${formatINR(fee.amount)} (${fee.receiptNo}) from ${student?.name ?? "student"}` }, session);
    return fee;
  }, { inLine: "numbers" });
  sendQueuedSoon();
  return ok(payment);
}

export const paymentPatchInput = z
  .object({
    amount: rupees().positive("Enter an amount above ₹0.").optional(),
    mode: paymentMode.optional(),
    referenceId: z.string().trim().max(80).optional(),
    note: z.string().trim().max(200).optional(),
    paidAt: isoDate.optional(),
    status: z.enum(["success", "pending", "failed"]).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Change at least one field.");

/** PATCH /payments/:id. Online payments are Razorpay's record: only the note can change. */
export function updatePayment(user: SessionUser, feeId: string, patch: z.infer<typeof paymentPatchInput>): Promise<Result<FeeDoc>> {
  return asResult(() => updatePaymentUnsafe(user, feeId, patch));
}

async function updatePaymentUnsafe(user: SessionUser, feeId: string, patch: z.infer<typeof paymentPatchInput>): Promise<Result<FeeDoc>> {
  const fee = await col("fees").findOne({ _id: feeId });
  if (!fee) return fail("not_found", "Payment not found.");
  const online = fee.channel === "online";
  if (online && Object.keys(patch).some((k) => k !== "note" && patch[k as keyof typeof patch] !== undefined)) {
    return fail("invalid", "Online payments come from Razorpay: only the note can be changed.");
  }
  const updated = await withTransaction(async (session) => {
    const current = (await col("fees").findOne({ _id: feeId }, { session }))!;
    const next = { ...current, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as FeeDoc;
    const counts = (f: Pick<FeeDoc, "status">) => (f.status ?? "success") === "success";
    const refunded = current.refundedAmount ?? 0;
    if (refunded > 0 && (!counts(next) || next.amount < refunded)) {
      throw new HttpError("invalid", `${formatINR(refunded)} was refunded on this payment, so it must stay paid and at least that amount.`, "amount");
    }
    if (current.courseId) {
      const state = await feeState(current.studentId, current.courseId, session);
      await lockEnrollment(state.enrollment?._id, session);
      const others = state.paid - (counts(current) ? current.amount - refunded : 0);
      const total = others + (counts(next) ? next.amount - refunded : 0);
      if (total > state.netFee) {
        throw new HttpError("invalid", `This would make the paid total ${formatINR(total)}, more than the course fee of ${formatINR(state.netFee)}.`, "amount");
      }
    }
    const set: Partial<FeeDoc> = { ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
    // An attempt that turns out paid gets an official receipt number.
    if (counts(next) && current.receiptNo.startsWith("FETA-TXN-")) set.receiptNo = await nextNumber("receipt", shortFinancialYear(), { session });
    const doc = await col("fees").findOneAndUpdate({ _id: feeId }, { $set: set }, { session, returnDocument: "after" });
    await audit(user, { entity: "fee", entityId: feeId, action: "updated", summary: `Edited payment ${doc!.receiptNo}: ${Object.keys(patch).filter((k) => patch[k as keyof typeof patch] !== undefined).join(", ")}` }, session);
    return doc!;
  }, { inLine: "numbers" });
  return ok(updated);
}

/** DELETE /payments/:id: only centre entries (mistakes at the desk) with no refunds. */
export function deletePayment(user: SessionUser, feeId: string): Promise<Result<true>> {
  return asResult(() => deletePaymentUnsafe(user, feeId));
}

async function deletePaymentUnsafe(user: SessionUser, feeId: string): Promise<Result<true>> {
  const fee = await col("fees").findOne({ _id: feeId });
  if (!fee) return fail("not_found", "Payment not found.");
  if (fee.channel === "online") return fail("conflict", "Online payments can't be deleted. Refund them instead.");
  if ((fee.refundedAmount ?? 0) > 0 || (await col("refunds").findOne({ paymentId: feeId }, { projection: { _id: 1 } }))) {
    return fail("conflict", "This payment has refunds, so it can't be deleted. Edit it instead.");
  }
  await withTransaction(async (session) => {
    await lockEnrollment(fee.enrollmentId, session);
    await col("fees").deleteOne({ _id: feeId }, { session });
    await audit(user, { entity: "fee", entityId: feeId, action: "deleted", summary: `Deleted payment ${fee.receiptNo} of ${formatINR(fee.amount)}` }, session);
  });
  return ok(true);
}

export const reminderInput = z.object({ studentId: id, courseId: id, amount: z.number().optional() });

/** POST /payments/reminder: the amount is what is due now, worked out here. */
export async function logFeeReminder(user: SessionUser, input: z.infer<typeof reminderInput>, requestId: string) {
  const [student, course] = await Promise.all([
    col("students").findOne({ _id: input.studentId }, { projection: { name: 1, email: 1, phone: 1 } }),
    col("courses").findOne({ _id: input.courseId }, { projection: { title: 1, offerPrice: 1 } }),
  ]);
  if (!student || !course) return fail("not_found", "Student or course not found.");
  const state = await feeState(input.studentId, input.courseId, undefined, course);
  if (state.due <= 0) return fail("conflict", "Nothing is due for this course.");
  const reminder = { _id: newId(), studentId: input.studentId, courseId: input.courseId, amount: state.due, sentAt: new Date().toISOString() };
  await withTransaction(async (session) => {
    await col("feeReminders").insertOne(reminder, { session });
    await queueFeeReminder(student, state.due, course.title, `${reminder._id}:${requestId}`, session);
    await audit(user, { entity: "fee", entityId: reminder._id, action: "reminder", summary: `Sent a fee reminder of ${formatINR(state.due)} to ${student.name}` }, session);
  });
  sendQueuedSoon();
  return ok(reminder);
}

// ---------------------------------------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------------------------------------

export const refundInput = refundSchema;

export async function refundable(feeId: string): Promise<Result<number>> {
  const fee = await col("fees").findOne({ _id: feeId }, { projection: { amount: 1, refundedAmount: 1, status: 1 } });
  if (!fee) return fail("not_found", "Payment not found.");
  if ((fee.status ?? "success") !== "success") return ok(0);
  return ok(Math.max(0, fee.amount - (fee.refundedAmount ?? 0)));
}

/**
 * POST /refunds. The payment's `refundedAmount` goes up with a conditional update (never past the amount
 * paid) in the same transaction as the refund row, so two staff refunding at once can't pass the limit.
 * Online payments then go back through Razorpay; if Razorpay refuses, the refund is marked failed and the
 * money counts as paid again.
 */
export function recordRefund(user: SessionUser, input: z.infer<typeof refundInput>): Promise<Result<RefundDoc>> {
  return asResult(() => recordRefundUnsafe(user, input));
}

async function recordRefundUnsafe(user: SessionUser, input: z.infer<typeof refundInput>): Promise<Result<RefundDoc>> {
  const by = await actorName(user);
  const refund = await withTransaction(async (session) => {
    const fees = col("fees");
    const bumped = await fees.findOneAndUpdate(
      { _id: input.paymentId, ...COUNTS, $expr: { $lte: [{ $add: [{ $ifNull: ["$refundedAmount", 0] }, input.amount] }, "$amount"] } },
      { $inc: { refundedAmount: input.amount } },
      { session, returnDocument: "after" }
    );
    if (!bumped) {
      const fee = await fees.findOne({ _id: input.paymentId }, { session });
      if (!fee || (fee.status ?? "success") !== "success") throw new HttpError("invalid", "Only a successful payment can be refunded.");
      throw new HttpError("invalid", `At most ${formatINR(Math.max(0, fee.amount - (fee.refundedAmount ?? 0)))} can be refunded on this payment.`, "amount");
    }
    const now = new Date();
    const online = bumped.channel === "online" && Boolean(bumped.razorpayPaymentId);
    await lockEnrollment(bumped.enrollmentId, session);
    const doc: RefundDoc = {
      _id: newId(),
      refundNo: await nextNumber("refund", shortFinancialYear(now), { session }),
      paymentId: bumped._id,
      studentId: bumped.studentId,
      ...(bumped.courseId ? { courseId: bumped.courseId } : {}),
      amount: input.amount,
      // Razorpay returns the money the way it came.
      mode: online ? bumped.mode : input.mode,
      reason: input.reason,
      referenceId: input.referenceId ?? "",
      refundedAt: indiaDate(now),
      by,
      createdAt: now.toISOString(),
      status: online ? "pending" : "processed",
    };
    await col("refunds").insertOne(doc, { session });
    const student = await col("students").findOne({ _id: bumped.studentId }, { session, projection: { name: 1 } });
    await audit(user, { entity: "refund", entityId: doc._id, action: "created", summary: `Refunded ${formatINR(doc.amount)} to ${student?.name ?? "student"} (${doc.refundNo}) on ${bumped.receiptNo}` }, session);
    return { doc, razorpayPaymentId: online ? bumped.razorpayPaymentId : undefined };
  }, { inLine: "numbers" });

  if (!refund.razorpayPaymentId) return ok(refund.doc);
  try {
    const r = await gateway().refund(refund.razorpayPaymentId, { amountPaise: refund.doc.amount * 100, receipt: refund.doc._id, notes: { refundNo: refund.doc.refundNo } });
    const status = r.status === "processed" ? "processed" : "pending";
    await col("refunds").updateOne({ _id: refund.doc._id, status: { $ne: "failed" } }, { $set: { razorpayRefundId: r.id, referenceId: r.id, status } });
    return ok({ ...refund.doc, razorpayRefundId: r.id, referenceId: r.id, status });
  } catch (e) {
    const message = e instanceof HttpError ? e.message : "The payment gateway didn't answer.";
    await refundFailed(refund.doc._id, message);
    return fail("invalid", `Razorpay didn't accept the refund: ${message} Nothing was refunded.`);
  }
}

/** A refund that didn't go through: the money counts as paid again. Runs once per refund. */
export async function refundFailed(refundId: string, reason: string) {
  await withTransaction(async (session) => {
    const doc = await col("refunds").findOneAndUpdate(
      { _id: refundId, status: { $ne: "failed" } },
      { $set: { status: "failed", failureReason: reason.slice(0, 200) } },
      { session, returnDocument: "after" }
    );
    if (!doc) return;
    const fee = await col("fees").findOneAndUpdate({ _id: doc.paymentId }, { $inc: { refundedAmount: -doc.amount } }, { session, returnDocument: "after" });
    await lockEnrollment(fee?.enrollmentId, session);
    await col("activityLog").insertOne(
      { _id: newId(), at: new Date(), actorId: "system", actorRole: "system", entity: "refund", entityId: doc._id, action: "failed", summary: `Refund ${doc.refundNo} of ${formatINR(doc.amount)} failed: ${reason.slice(0, 120)}` },
      { session }
    );
  });
}

// ---------------------------------------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------------------------------------

export const paymentListInput = z.object({
  status: z.enum(["success", "pending", "failed"]).optional(),
  channel: z.enum(["online", "centre"]).optional(),
  courseId: id.optional(),
  studentId: id.optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\|[a-f0-9A-Za-z_]+$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/** GET /payments: newest first, 50 a page, by a cursor (createdAt|_id) so pages don't shift as payments arrive. */
export async function listPayments(input: z.infer<typeof paymentListInput>) {
  const filter: Record<string, unknown> = {};
  if (input.status === "success") Object.assign(filter, COUNTS);
  else if (input.status) filter.status = input.status;
  if (input.channel === "centre") filter.channel = { $ne: "online" };
  else if (input.channel) filter.channel = input.channel;
  if (input.courseId) filter.courseId = input.courseId;
  if (input.studentId) filter.studentId = input.studentId;
  if (input.q) {
    const rx = { $regex: escapeRegex(input.q), $options: "i" };
    const students = await col("students").find({ nameLower: { $regex: escapeRegex(input.q.toLowerCase()) } }, { projection: { _id: 1 } }).limit(50).toArray();
    filter.$or = [{ receiptNo: rx }, { referenceId: rx }, { note: rx }, { studentId: { $in: students.map((s) => s._id) } }];
  }
  if (input.cursor) {
    const [at, lastId] = input.cursor.split("|");
    filter.$and = [{ $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: lastId } }] }];
  }
  const items = await col("fees").find(filter).sort({ createdAt: -1, _id: -1 }).limit(input.limit + 1).toArray();
  const more = items.length > input.limit;
  const page = items.slice(0, input.limit);
  const last = page.at(-1);
  return ok({ items: page, nextCursor: more && last ? `${last.createdAt}|${last._id}` : null });
}

/** GET /payments/:id/receipt: the receipt the student or staff print, with GST worked out here. */
export async function receipt(user: SessionUser, feeId: string) {
  const fee = await col("fees").findOne({ _id: feeId });
  const mine = fee && user.studentId && fee.studentId === user.studentId;
  if (!fee || !(mine || can(user.role, "fees.view"))) return fail("not_found", "Receipt not found.");
  if ((fee.status ?? "success") !== "success") return fail("conflict", "Only a successful payment has a receipt.");
  const [student, course, billing, academy] = await Promise.all([
    col("students").findOne({ _id: fee.studentId }, { projection: { name: 1, rollNo: 1, email: 1, phone: 1, address: 1 } }),
    fee.courseId ? col("courses").findOne({ _id: fee.courseId }, { projection: { title: 1 } }) : null,
    col("settings").findOne({ _id: "billing" }),
    col("settings").findOne({ _id: "academy" }),
  ]);
  const b = billing as unknown as { gstEnabled?: boolean; ratePercent?: number; pricesIncludeGst?: boolean; splitType?: "cgst_sgst" | "igst"; gstin?: string; legalName?: string; hsnSac?: string } | null;
  const gst = b?.gstEnabled ? gstBreakup(fee.amount, { ratePercent: b.ratePercent ?? 18, pricesIncludeGst: b.pricesIncludeGst ?? true, splitType: b.splitType ?? "cgst_sgst" }) : null;
  return ok({
    payment: fee,
    student,
    course,
    gst,
    billing: b?.gstEnabled ? { gstin: b.gstin, legalName: b.legalName, hsnSac: b.hsnSac, ratePercent: b.ratePercent } : null,
    academy: academy ? { name: academy.name, shortName: academy.shortName, address: academy.address, phone: academy.phone, email: academy.email } : null,
  });
}

/** Every M3 route runs only with NEXT_PUBLIC_API_PAYMENTS on, so Production stays on browser data until launch. */
export function whenPaymentsOn<T>(fn: () => Promise<Result<T> | Response>): Promise<Result<T> | Response> {
  return apiPaymentsOn() ? fn() : Promise.resolve(fail("unavailable", "This isn't open on this site yet."));
}

export const ORDER_LIMIT = { name: "payment-order", limit: 20, windowSec: 60 * 60 } as const;
export const COUPON_CHECK_LIMIT = { name: "coupon-check", limit: 20, windowSec: 60 } as const;
