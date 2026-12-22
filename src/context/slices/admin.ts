import type {
  BillingSettings,
  Coupon,
  Enquiry,
  NotificationSettings,
  PaymentMode,
  PrivacyRequest,
  Refund,
  StudentConsent,
  StudentDocument,
} from "@/data/types";
import { countsAsPaid, couponProblem, refundedAmount } from "@/data/lookup";
import { formatINR } from "@/lib/utils";
import { nextSequence, timeId } from "@/lib/ids";
import { fail, ok, type Result } from "@/lib/result";
import type { SliceContext } from "./types";

/** Settings, coupons, refunds, enquiry follow-up, documents, privacy requests and reminders. */
export function createAdminActions(ctx: SliceContext) {
  const { state, setState, actor, log, send } = ctx;

  // ---------------- Settings ----------------
  const updateNotificationSettings = (patch: Partial<NotificationSettings>) => {
    setState((prev) => ({ ...prev, notificationSettings: { ...prev.notificationSettings, ...patch } }));
    log("settings", "notifications", "updated", "Changed message settings");
  };

  const updateBilling = (patch: Partial<BillingSettings>): Result<true> => {
    const next = { ...state.billing, ...patch };
    if (next.gstEnabled && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(next.gstin.trim().toUpperCase()))
      return fail("invalid", "Enter a valid 15-character GSTIN, e.g. 23ABCDE1234F1Z5.", "gstin");
    if (!(next.ratePercent >= 0 && next.ratePercent <= 28)) return fail("invalid", "GST rate must be between 0 and 28%.", "ratePercent");
    setState((prev) => ({ ...prev, billing: { ...next, gstin: next.gstin.trim().toUpperCase() } }));
    log("settings", "billing", "updated", next.gstEnabled ? `GST receipts on (${next.ratePercent}%)` : "GST receipts off");
    return ok(true);
  };

  // ---------------- Coupons ----------------
  const couponUses = (code: string) =>
    state.enrollments.filter((e) => e.couponUsed?.toUpperCase() === code.toUpperCase()).length;

  /** The coupon for a code if it can be used on this course now. */
  const checkCoupon = (code: string, courseId: string): Result<Coupon> => {
    const coupon = state.coupons.find((c) => c.code.toUpperCase() === code.trim().toUpperCase());
    const problem = couponProblem(coupon, courseId, coupon ? couponUses(coupon.code) : 0);
    return problem || !coupon ? fail("invalid", problem ?? "This coupon code is not valid.", "coupon") : ok(coupon);
  };

  const couponInputProblem = (input: Pick<Coupon, "code" | "percent">, exceptId?: string) => {
    if (!/^[A-Z0-9]{3,20}$/.test(input.code)) return "Use 3–20 capital letters or numbers for the code.";
    if (!(input.percent >= 1 && input.percent <= 100)) return "Discount must be between 1 and 100%.";
    if (state.coupons.some((c) => c._id !== exceptId && c.code === input.code)) return "Another coupon already uses this code.";
    return null;
  };

  const addCoupon = (input: Omit<Coupon, "_id" | "createdAt">): Result<Coupon> => {
    const coupon: Coupon = { ...input, code: input.code.trim().toUpperCase(), _id: timeId("cpn"), createdAt: new Date().toISOString() };
    const problem = couponInputProblem(coupon);
    if (problem) return fail("invalid", problem);
    setState((prev) => ({ ...prev, coupons: [coupon, ...prev.coupons] }));
    log("coupon", coupon._id, "created", `Created coupon ${coupon.code} (${coupon.percent}% off)`);
    return ok(coupon);
  };

  const updateCoupon = (couponId: string, patch: Partial<Omit<Coupon, "_id" | "createdAt">>): Result<true> => {
    const current = state.coupons.find((c) => c._id === couponId);
    if (!current) return fail("not_found", "Coupon not found.");
    const next = { ...current, ...patch, code: (patch.code ?? current.code).trim().toUpperCase() };
    const problem = couponInputProblem(next, couponId);
    if (problem) return fail("invalid", problem);
    setState((prev) => ({ ...prev, coupons: prev.coupons.map((c) => (c._id === couponId ? next : c)) }));
    log("coupon", couponId, "updated", `Updated coupon ${next.code}${patch.active === false ? " (switched off)" : ""}`);
    return ok(true);
  };

  const deleteCoupon = (couponId: string) => {
    const current = state.coupons.find((c) => c._id === couponId);
    setState((prev) => ({ ...prev, coupons: prev.coupons.filter((c) => c._id !== couponId) }));
    if (current) log("coupon", couponId, "deleted", `Deleted coupon ${current.code}`);
  };

  // ---------------- Refunds ----------------
  const refundableAmount = (paymentId: string) => {
    const payment = state.fees.find((f) => f._id === paymentId);
    if (!payment || !countsAsPaid(payment)) return 0;
    return Math.max(0, payment.amount - refundedAmount(state.refunds, new Set([paymentId])));
  };

  const recordRefund = (input: {
    paymentId: string;
    amount: number;
    mode: PaymentMode;
    reason: string;
    referenceId?: string;
  }): Result<Refund> => {
    const payment = state.fees.find((f) => f._id === input.paymentId);
    if (!payment || !countsAsPaid(payment)) return fail("invalid", "Only a successful payment can be refunded.");
    const max = refundableAmount(input.paymentId);
    if (!(input.amount > 0)) return fail("invalid", "Enter the refund amount.", "amount");
    if (input.amount > max) return fail("invalid", `At most ${formatINR(max)} can be refunded on this payment.`, "amount");
    if (!input.reason.trim()) return fail("invalid", "Write why the money is being refunded.", "reason");
    const refund: Refund = {
      _id: timeId("rfd"),
      refundNo: nextSequence(state.refunds.map((r) => r.refundNo), "FETA-RFD-", 100),
      paymentId: payment._id,
      studentId: payment.studentId,
      courseId: payment.courseId,
      amount: input.amount,
      mode: input.mode,
      reason: input.reason.trim(),
      referenceId: input.referenceId?.trim() || "",
      refundedAt: new Date().toISOString().slice(0, 10),
      by: actor.name,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, refunds: [refund, ...prev.refunds] }));
    const student = state.students.find((s) => s._id === payment.studentId);
    log("refund", refund._id, "created", `Refunded ${formatINR(refund.amount)} to ${student?.name ?? "student"} (${refund.refundNo}) on ${payment.receiptNo}`);
    return ok(refund);
  };

  // ---------------- Enquiries ----------------
  const addEnquiryNote = (enquiryId: string, text: string) => {
    if (!text.trim()) return;
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) =>
        e._id === enquiryId
          ? {
              ...e,
              status: e.status === "new" ? "contacted" : e.status,
              notes: [{ _id: timeId("enote"), text: text.trim(), by: actor.name, at: new Date().toISOString() }, ...(e.notes ?? [])],
            }
          : e
      ),
    }));
  };

  const updateEnquiryDetails = (enquiryId: string, patch: Partial<Pick<Enquiry, "status" | "nextFollowUpOn" | "courseId" | "studentId">>) =>
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e._id === enquiryId ? { ...e, ...patch } : e)),
    }));

  // ---------------- Student documents & consent ----------------
  const addStudentDocument = (studentId: string, doc: Omit<StudentDocument, "_id" | "uploadedAt">) => {
    const item: StudentDocument = { ...doc, _id: timeId("doc"), uploadedAt: new Date().toISOString() };
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s._id === studentId
          ? {
              ...s,
              // One ID proof at a time: a new one replaces the old.
              documents: [...(s.documents ?? []).filter((d) => !(doc.kind === "id_proof" && d.kind === "id_proof")), item],
            }
          : s
      ),
    }));
    const student = state.students.find((s) => s._id === studentId);
    log("student", studentId, "document_added", `Added ${item.label} for ${student?.name ?? "student"}`);
    return item;
  };

  const removeStudentDocument = (studentId: string, docId: string) =>
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s._id === studentId ? { ...s, documents: (s.documents ?? []).filter((d) => d._id !== docId) } : s
      ),
    }));

  const verifyStudentDocument = (studentId: string, docId: string) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s._id === studentId
          ? {
              ...s,
              documents: (s.documents ?? []).map((d) =>
                d._id === docId ? { ...d, verifiedAt: new Date().toISOString(), verifiedBy: actor.name } : d
              ),
            }
          : s
      ),
    }));
    const student = state.students.find((s) => s._id === studentId);
    log("student", studentId, "document_verified", `Checked the ID proof of ${student?.name ?? "student"}`);
  };

  const recordConsent = (studentId: string, consent: StudentConsent) =>
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s._id === studentId ? { ...s, consent } : s)),
    }));

  // ---------------- Privacy requests (DPDP Act) ----------------
  const createPrivacyRequest = (studentId: string, type: PrivacyRequest["type"], reason?: string): Result<PrivacyRequest> => {
    if (state.privacyRequests.some((r) => r.studentId === studentId && r.type === type && r.status === "open"))
      return fail("conflict", "You already have an open request of this kind. The centre will reply soon.");
    const request: PrivacyRequest = {
      _id: timeId("prv"),
      studentId,
      type,
      reason: reason?.trim() || undefined,
      status: "open",
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, privacyRequests: [request, ...prev.privacyRequests] }));
    return ok(request);
  };

  const resolvePrivacyRequest = (requestId: string, status: "completed" | "rejected", resolution: string) => {
    const request = state.privacyRequests.find((r) => r._id === requestId);
    setState((prev) => ({
      ...prev,
      privacyRequests: prev.privacyRequests.map((r) =>
        r._id === requestId
          ? { ...r, status, resolution: resolution.trim(), resolvedAt: new Date().toISOString(), resolvedBy: actor.name }
          : r
      ),
    }));
    if (request) log("privacy", requestId, status, `${status === "completed" ? "Completed" : "Rejected"} a data ${request.type} request`);
  };

  /** Everything the academy holds about one student, as one JSON-ready object (DPDP data request). */
  const exportStudentData = (studentId: string) => {
    const mine = <T extends { studentId: string }>(rows: T[]) => rows.filter((r) => r.studentId === studentId);
    const student = state.students.find((s) => s._id === studentId);
    const account = state.accounts.find((a) => a.studentId === studentId);
    return {
      exportedAt: new Date().toISOString(),
      academy: state.academy.name,
      student: student ? { ...student, adminNotes: undefined } : null,
      account: account ? { email: account.email, phone: account.phone, lastLoginAt: account.lastLoginAt, createdAt: account.createdAt } : null,
      enrollments: mine(state.enrollments),
      payments: mine(state.fees),
      refunds: mine(state.refunds),
      attendance: mine(state.attendance),
      lessonProgress: mine(state.lessonProgress),
      quizAttempts: mine(state.quizAttempts),
      practicalSubmissions: mine(state.submissions),
      assessmentResults: mine(state.assessmentResults),
      certificates: mine(state.certificates),
      supportTickets: mine(state.supportTickets),
      bookmarks: mine(state.bookmarks),
      lessonNotes: mine(state.lessonNotes),
      privacyRequests: mine(state.privacyRequests),
    };
  };

  // ---------------- Reminders ----------------
  const sendLiveReminder = (sessionId: string): number => {
    const session = state.liveSessions.find((s) => s._id === sessionId);
    if (!session) return 0;
    const ids = new Set(state.enrollments.filter((e) => e.batchId === session.batchId).map((e) => e.studentId));
    const students = state.students.filter((s) => ids.has(s._id) && s.status === "active");
    const when = new Date(session.startAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    students.forEach((s) =>
      send(
        "live_reminder",
        { name: s.name, email: s.email, phone: s.phone, studentId: s._id },
        {
          subject: `Live class: ${session.title}`,
          body: `Hi ${s.name}, your live class "${session.title}" starts ${when}. Join from the FETA LMS home page. — ${state.academy.shortName}`,
        }
      )
    );
    log("batch", session.batchId, "live_reminder", `Sent live class reminder for "${session.title}" to ${students.length} students`);
    return students.length;
  };

  const sendPracticalReminder = (studentId: string, lessonId: string, dueDate?: string) => {
    const student = state.students.find((s) => s._id === studentId);
    const lesson = state.lessons.find((l) => l._id === lessonId);
    if (!student || !lesson) return 0;
    return send(
      "practical_due",
      { name: student.name, email: student.email, phone: student.phone, studentId },
      {
        subject: `Practical due: ${lesson.title}`,
        body: `Hi ${student.name}, your practical for "${lesson.title}" is ${dueDate ? `due on ${dueDate}` : "waiting"}. Submit it from the lesson page. — ${state.academy.shortName}`,
      }
    ).length;
  };

  return {
    updateNotificationSettings,
    updateBilling,
    couponUses,
    checkCoupon,
    addCoupon,
    updateCoupon,
    deleteCoupon,
    refundableAmount,
    recordRefund,
    addEnquiryNote,
    updateEnquiryDetails,
    addStudentDocument,
    removeStudentDocument,
    verifyStudentDocument,
    recordConsent,
    createPrivacyRequest,
    resolvePrivacyRequest,
    exportStudentData,
    sendLiveReminder,
    sendPracticalReminder,
  };
}

export type AdminActions = ReturnType<typeof createAdminActions>;
