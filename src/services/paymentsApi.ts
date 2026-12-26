import { signIn } from "next-auth/react";
import type { Coupon, Enrollment, FeePayment, FeeReminder, PaymentMode, Refund, Student } from "@/data/types";
import type { PeopleMode, PeopleSnapshot } from "@/lib/peopleSync";
import { can } from "@/lib/permissions";
import { openCheckout, type CheckoutOrder } from "@/lib/razorpayCheckout";
import { fail, ok, type Result } from "@/lib/result";
import { centrePaymentSchema, couponSchema, parseInput, purchaseSchema, refundSchema, registrationSchema, type RegistrationInput } from "@/lib/schemas";
import { denied, type Store } from "./core";
import type { EnrollmentService } from "./enrollment";
import { api } from "./http";
import type { PaymentsService } from "./payments";

/**
 * Registration, enrolment and payments through the API (NEXT_PUBLIC_API_PAYMENTS=true). Same names, inputs and
 * Result outputs as the browser versions in ./enrollment.ts and ./payments.ts, so pages don't change.
 *
 * Money and registration POSTs carry an Idempotency-Key, so a double click or a retry after a dropped
 * connection never registers or charges twice. After each save the store takes the records the server sent
 * back; a full reload of the lists happens when the person or their role changes (ApiDataSync).
 */

const key = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const enc = encodeURIComponent;

/** Who gets which copy of the people lists. */
export function peopleMode(store: Store): PeopleMode | null {
  const user = store.currentUser;
  if (!user || store.secondStepPending) return null;
  if (user.role === "student") return "student";
  if (!can(user.role, "students.view")) return null;
  return user.role === "trainer" ? "trainer" : "staff";
}

/** Loads students, enrolments and money for whoever is signed in, and puts them in the store. */
export async function syncPeople(store: Store): Promise<Result<true>> {
  const mode = peopleMode(store);
  if (!mode) return ok(true);
  const res = await api<PeopleSnapshot>(mode === "student" ? "/api/v1/me/account" : "/api/v1/admin/people");
  if (!res.ok) return res;
  store.applyServerPeople(res.data, mode);
  return ok(true);
}

interface RegistrationAnswer {
  student: Student;
  enrollment?: Enrollment;
  payment?: FeePayment;
  receiptNo?: string;
  signInToken?: string;
  paymentPending?: boolean;
}

export function createApiEnrollmentService(store: Store, browser: EnrollmentService): EnrollmentService {
  // Every enrolment action has an API version; the browser one is kept only for the type.
  void browser;
  return {
    register: async (input: RegistrationInput) => {
      const centre = input.channel === "centre";
      const no = denied(store, centre ? "students.register" : "public");
      if (no) return no;
      const v = parseInput(registrationSchema, input);
      if (!v.ok) return v;
      const res = await api<RegistrationAnswer>(centre ? "/api/v1/students" : "/api/v1/registrations", {
        method: "POST",
        body: { ...v.data, channel: centre ? "centre" : "online" },
        idempotencyKey: key(),
      });
      if (!res.ok) return res;
      const { student, enrollment, payment, signInToken } = res.data;
      store.upsertServerPeople({ students: [student], enrollments: enrollment ? [enrollment] : [], fees: payment ? [payment] : [] });
      // A website registration signs the new student in at once with the one-time token.
      if (signInToken) {
        const signed = await signIn("registration", { token: signInToken, redirect: false });
        if (signed && !signed.error) {
          const meRes = await api<{ userId: string; role: "student"; secondStepPending: boolean; name: string; studentId?: string }>("/api/v1/auth/me");
          if (meRes.ok) store.adoptServerSession(meRes.data);
        }
      }
      return ok({ student, receiptNo: res.data.receiptNo, paymentPending: res.data.paymentPending === true });
    },

    enrollStudent: async (studentId: string, courseId: string, netFee: number) => {
      const no = denied(store, "students.register");
      if (no) return no;
      const res = await api<Enrollment>("/api/v1/enrollments", { method: "POST", body: { studentId, courseId, netFee } });
      if (res.ok) store.upsertServerPeople({ enrollments: [res.data] });
      return res;
    },

    /** Same choice of enrolment as the browser: the given course, else the course this batch teaches. */
    assignBatch: async (studentId: string, batchId: string, courseId?: string) => {
      const no = denied(store, "students.edit");
      if (no) return no;
      const batch = store.batches.find((b) => b._id === batchId);
      const mine = store.enrollments.filter((e) => e.studentId === studentId);
      const enrolment = courseId ? mine.find((e) => e.courseId === courseId) : batch ? mine.find((e) => batch.assignedCourseIds.includes(e.courseId)) : undefined;
      if (!enrolment) {
        return fail("invalid", batch ? "The student isn't enrolled in a course this batch teaches. Enrol them in the course first." : "Pick a course.");
      }
      const res = await api<Enrollment>(`/api/v1/enrollments/${enc(enrolment._id)}/batch`, { method: "PATCH", body: { batchId } });
      if (!res.ok) return res;
      store.upsertServerPeople({ enrollments: [res.data] });
      return ok(true as const);
    },
  } as EnrollmentService;
}

type OrderAnswer = Partial<CheckoutOrder> & { paymentId: string; settled?: { payment: FeePayment; enrollment: Enrollment | null } };
type Outcome =
  | { status: "success"; settled: { payment: FeePayment; enrollment: Enrollment | null } }
  | { status: "failed"; payment: FeePayment }
  | { status: "pending"; payment: FeePayment };

const NOT_CHARGED = "You have not been charged.";

export function createApiPaymentsService(store: Store, browser: PaymentsService): PaymentsService {
  const put = store.upsertServerPeople;

  /**
   * Stops staff early; the server checks the session itself. Right after a website registration the page
   * still holds the store from before the sign-in, so a missing user here is left to the server (401 if
   * nobody is signed in).
   */
  const notStudent = () => {
    const user = store.currentUser;
    return user && user.role !== "student" ? fail("forbidden", "Only students can do this.") : null;
  };

  /** Order → checkout → verify. Gives back what Razorpay and the server decided. */
  async function pay(body: { kind: "purchase" | "due"; courseId: string; couponCode?: string }, simulateFailure?: boolean): Promise<Result<Outcome>> {
    const order = await api<OrderAnswer>("/api/v1/payments/order", { method: "POST", body });
    if (!order.ok) return order;
    if (order.data.settled) return ok({ status: "success", settled: order.data.settled });
    const checkout = await openCheckout(order.data as CheckoutOrder, { simulateFailure });
    if (checkout.kind === "cancelled") return fail("conflict", `Payment cancelled. ${NOT_CHARGED}`);
    if (checkout.kind === "error") return fail("unavailable", checkout.message);
    return api<Outcome>("/api/v1/payments/verify", { method: "POST", body: { orderId: checkout.orderId, paymentId: checkout.paymentId, signature: checkout.signature } });
  }

  const keep = (o: Outcome) => {
    if (o.status === "success") put({ fees: [o.settled.payment], enrollments: o.settled.enrollment ? [o.settled.enrollment] : [] });
    else put({ fees: [o.payment] });
  };

  return {
    ...browser,

    purchaseCourse: async (input: { courseId: string; paymentMode: PaymentMode; couponCode?: string }) => {
      const no = notStudent();
      if (no) return no;
      const v = parseInput(purchaseSchema, input);
      if (!v.ok) return v;
      const res = await pay({ kind: "purchase", courseId: v.data.courseId, ...(v.data.couponCode ? { couponCode: v.data.couponCode } : {}) });
      if (!res.ok) return res;
      keep(res.data);
      if (res.data.status === "success") return ok({ enrollment: res.data.settled.enrollment as Enrollment, payment: res.data.settled.payment });
      if (res.data.status === "failed") return fail("invalid", `The payment failed. ${NOT_CHARGED} Try again or use another method.`);
      return fail("unavailable", "Your payment is being confirmed. The course will open here within an hour.");
    },

    payFullOnline: async (input: { courseId: string; mode: PaymentMode; simulateFailure?: boolean }) => {
      const no = notStudent();
      if (no) return no;
      const res = await pay({ kind: "due", courseId: input.courseId }, input.simulateFailure);
      if (!res.ok) return res;
      keep(res.data);
      if (res.data.status === "success") return ok(res.data.settled.payment);
      if (res.data.status === "failed") return ok(res.data.payment);
      return fail("unavailable", "Your payment is being confirmed. It will show here within an hour.");
    },

    collectAtCentre: async (input: { studentId: string; courseId: string; amount: number; mode: PaymentMode; note?: string; referenceId?: string }) => {
      const no = denied(store, "fees.collect");
      if (no) return no;
      const v = parseInput(centrePaymentSchema, input);
      if (!v.ok) return v;
      const res = await api<FeePayment>("/api/v1/payments/centre", {
        method: "POST",
        body: { ...v.data, ...(input.referenceId?.trim() ? { referenceId: input.referenceId.trim() } : {}) },
        idempotencyKey: key(),
      });
      if (res.ok) put({ fees: [res.data] });
      return res;
    },

    updatePayment: async (feeId: string, patch: Partial<Pick<FeePayment, "amount" | "mode" | "referenceId" | "note" | "paidAt" | "status">>) => {
      const no = denied(store, "fees.edit");
      if (no) return no;
      const body = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      const res = await api<FeePayment>(`/api/v1/payments/${enc(feeId)}`, { method: "PATCH", body });
      if (!res.ok) return res;
      put({ fees: [res.data] });
      return ok(undefined);
    },

    deletePayment: async (feeId: string) => {
      const no = denied(store, "fees.edit");
      if (no) return no;
      const res = await api<true>(`/api/v1/payments/${enc(feeId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      put({ removeFeeIds: [feeId] });
      return ok(undefined);
    },

    logFeeReminder: async (input: { studentId: string; courseId: string; amount: number }) => {
      const no = denied(store, "fees.collect");
      if (no) return no;
      const res = await api<FeeReminder>("/api/v1/payments/reminders", { method: "POST", body: { studentId: input.studentId, courseId: input.courseId } });
      if (!res.ok) return res;
      put({ feeReminders: [res.data] });
      return ok(undefined);
    },

    recordRefund: async (input: { paymentId: string; amount: number; mode: PaymentMode; reason: string; referenceId?: string }) => {
      const no = denied(store, "fees.refund");
      if (no) return no;
      const v = parseInput(refundSchema, input);
      if (!v.ok) return v;
      const res = await api<Refund>("/api/v1/refunds", { method: "POST", body: v.data, idempotencyKey: key() });
      if (res.ok) put({ refunds: [res.data] });
      return res;
    },

    checkCoupon: async (code: string, courseId: string) => {
      const res = await api<{ code: string; percent: number }>("/api/v1/coupons/check", { method: "POST", body: { code: code.trim().toUpperCase(), courseId } });
      if (!res.ok) return res;
      const known = store.coupons.find((c) => c.code === res.data.code);
      return ok({ ...(known ?? { _id: res.data.code, active: true, createdAt: "" }), code: res.data.code, percent: res.data.percent } as Coupon);
    },

    addCoupon: async (input: { code: string; percent: number; active: boolean; expiresOn?: string; usageLimit?: number; courseIds?: string[] }) => {
      const no = denied(store, "coupons.manage");
      if (no) return no;
      const v = parseInput(couponSchema, input);
      if (!v.ok) return v;
      const res = await api<Coupon>("/api/v1/coupons", { method: "POST", body: v.data });
      if (res.ok) put({ coupons: [res.data] });
      return res;
    },

    updateCoupon: async (couponId: string, input: { code: string; percent: number; active: boolean; expiresOn?: string; usageLimit?: number; courseIds?: string[] }) => {
      const no = denied(store, "coupons.manage");
      if (no) return no;
      const v = parseInput(couponSchema, input);
      if (!v.ok) return v;
      const res = await api<Coupon>(`/api/v1/coupons/${enc(couponId)}`, { method: "PATCH", body: v.data });
      if (!res.ok) return res;
      put({ coupons: [res.data] });
      return ok(true as const);
    },

    deleteCoupon: async (couponId: string) => {
      const no = denied(store, "coupons.manage");
      if (no) return no;
      const res = await api<true>(`/api/v1/coupons/${enc(couponId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteCoupon(couponId);
      return ok(undefined);
    },
  } as PaymentsService;
}
