import type { FeePayment, PaymentChannel, PaymentMode, PaymentStatus } from "@/data/types";
import { paymentChannel, paymentStatus } from "@/data/lookup";
import { API_PAYMENTS, DEMO_MODE } from "@/lib/demo";
import { fail, ok } from "@/lib/result";
import { centrePaymentSchema, couponSchema, parseInput, purchaseSchema, refundSchema } from "@/lib/schemas";
import { matches, me, paginate, run, wrap, type Store } from "./core";
import { createApiPaymentsService } from "./paymentsApi";

export interface PaymentQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: PaymentStatus;
  channel?: PaymentChannel;
  courseId?: string;
  studentId?: string;
}

/**
 * Fees, online payments, refunds and coupons. API: /api/payments, /api/payments/order and
 * /api/payments/webhook (Razorpay), /api/refunds, /api/coupons. Amounts are whole rupees;
 * only the Razorpay order is in paise.
 */
export function createBrowserPaymentsService(store: Store) {
  return {
    listPayments: (q: PaymentQuery = {}) =>
      run(store, "fees.view", () => {
        const name = (id: string) => store.students.find((s) => s._id === id)?.name ?? "";
        const items = store.fees
          .filter(
            (f: FeePayment) =>
              (!q.status || paymentStatus(f) === q.status) &&
              (!q.channel || paymentChannel(f) === q.channel) &&
              (!q.courseId || f.courseId === q.courseId) &&
              (!q.studentId || f.studentId === q.studentId) &&
              matches(q.search ?? "", f.receiptNo, f.referenceId, f.note, name(f.studentId))
          )
          .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
        return ok(paginate(items, q.page, q.pageSize));
      }),

    /** Student buys an online course. The price comes from the course and a valid coupon, not from the page. */
    purchaseCourse: (input: { courseId: string; paymentMode: PaymentMode; couponCode?: string }) =>
      run(store, "student", () => {
        const v = parseInput(purchaseSchema, input);
        if (!v.ok) return v;
        const who = me(store);
        if (!who.ok) return who;
        const course = store.courses.find((c) => c._id === v.data.courseId && c.published);
        if (!course) return fail("not_found", "This course is not available.");
        if (store.isStudentEnrolledInCourse(who.data.student._id, course._id)) return fail("conflict", "You already have this course.");
        if (v.data.couponCode) {
          const c = store.checkCoupon(v.data.couponCode, course._id);
          if (!c.ok) return c;
        }
        return ok(
          store.purchaseCourse({
            studentId: who.data.student._id,
            courseId: course._id,
            amount: course.offerPrice,
            paymentMode: v.data.paymentMode,
            couponUsed: v.data.couponCode,
          })
        );
      }),

    /** Student pays the full due for one course online (part payments are taken at the centre only). */
    payFullOnline: (input: { courseId: string; mode: PaymentMode; simulateFailure?: boolean }) =>
      run(store, "student", () => {
        const who = me(store);
        if (!who.ok) return who;
        const due = store.getCourseFeeSummary(who.data.student._id, input.courseId).due;
        if (due <= 0) return fail("conflict", "Nothing is due for this course.");
        const payment = store.payFullOnline({
          studentId: who.data.student._id,
          courseId: input.courseId,
          mode: input.mode,
          simulateFailure: DEMO_MODE && input.simulateFailure,
        });
        return payment ? ok(payment) : fail("unknown", "The payment could not be started.");
      }),

    /** Staff record a payment taken at the centre. */
    collectAtCentre: (input: { studentId: string; courseId: string; amount: number; mode: PaymentMode; note?: string; referenceId?: string }) =>
      run(store, "fees.collect", () => {
        const v = parseInput(centrePaymentSchema, input);
        if (!v.ok) return v;
        const fee = store.getCourseFeeSummary(v.data.studentId, v.data.courseId);
        if (v.data.amount > fee.due) return fail("invalid", `Only ₹${fee.due.toLocaleString("en-IN")} is due for this course.`, "amount");
        return ok(
          store.addFeePayment({
            studentId: v.data.studentId,
            courseId: v.data.courseId,
            enrollmentId: fee.enrollmentId,
            amount: v.data.amount,
            mode: v.data.mode,
            referenceId: input.referenceId?.trim() || "",
            note: v.data.note || "Paid at the centre",
            channel: "centre",
            category: v.data.amount >= fee.due && fee.paid === 0 ? "full_payment" : "installment",
          })
        );
      }),

    updatePayment: wrap(store, "fees.edit", "updateFeePayment"),
    deletePayment: wrap(store, "fees.edit", "deleteFeePayment"),
    logFeeReminder: wrap(store, "fees.collect", "logFeeReminder"),

    refundableAmount: (paymentId: string) => store.refundableAmount(paymentId),
    recordRefund: (input: { paymentId: string; amount: number; mode: PaymentMode; reason: string; referenceId?: string }) =>
      run(store, "fees.refund", () => {
        const v = parseInput(refundSchema, input);
        return v.ok ? store.recordRefund(v.data) : v;
      }),

    /** Anyone at checkout can test a code; the price is checked again when paying. */
    checkCoupon: (code: string, courseId: string) => run(store, "public", () => store.checkCoupon(code, courseId)),
    addCoupon: (input: { code: string; percent: number; active: boolean; expiresOn?: string; usageLimit?: number; courseIds?: string[] }) =>
      run(store, "coupons.manage", () => {
        const v = parseInput(couponSchema, input);
        return v.ok ? store.addCoupon(v.data) : v;
      }),
    updateCoupon: (couponId: string, input: { code: string; percent: number; active: boolean; expiresOn?: string; usageLimit?: number; courseIds?: string[] }) =>
      run(store, "coupons.manage", () => {
        const v = parseInput(couponSchema, input);
        return v.ok ? store.updateCoupon(couponId, v.data) : v;
      }),
    deleteCoupon: wrap(store, "coupons.manage", "deleteCoupon"),
  };
}

export type PaymentsService = ReturnType<typeof createBrowserPaymentsService>;

export function createPaymentsService(store: Store): PaymentsService {
  const browser = createBrowserPaymentsService(store);
  return API_PAYMENTS ? createApiPaymentsService(store, browser) : browser;
}
