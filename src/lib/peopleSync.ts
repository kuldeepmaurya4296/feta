import type { Coupon, Enrollment, FeePayment, FeeReminder, Refund, Student, UserAccount } from "@/data/types";

/**
 * How the browser store takes in students, enrolments and money from the API (NEXT_PUBLIC_API_PAYMENTS=true).
 *
 * Staff get every record they may see, so those lists are replaced (a trainer's copy holds only their
 * batches' students, and keeps the rest of this browser's copy for screens not on the API yet). A student gets
 * only their own records, which replace their own and leave everyone else's alone.
 */

export interface PeopleSnapshot {
  students: Student[];
  enrollments: Enrollment[];
  fees?: FeePayment[];
  refunds?: Refund[];
  coupons?: (Coupon & { usedCount?: number })[];
  feeReminders?: FeeReminder[];
}

export type PeopleMode = "staff" | "trainer" | "student";

export interface PeopleSlice {
  students: Student[];
  enrollments: Enrollment[];
  fees: FeePayment[];
  refunds: Refund[];
  coupons: Coupon[];
  feeReminders: FeeReminder[];
  accounts: UserAccount[];
}

/** Server-only fields the browser doesn't keep. */
function clean<T extends object>(doc: T, drop: string[]): T {
  const out = { ...doc } as Record<string, unknown>;
  for (const k of drop) delete out[k];
  return out as T;
}
const FEE_EXTRA = ["refundedAmount", "razorpayOrderId", "razorpayPaymentId", "orderKind", "couponCode", "failureReason"];
const REFUND_EXTRA = ["status", "razorpayRefundId", "failureReason"];
const ENROL_EXTRA = ["feeVersion"];

const byId = <T extends { _id: string }>(items: T[]) => new Map(items.map((i) => [i._id, i]));

/** Student logins the server made (website registration) get a matching account here, so names and roles show. */
function accountsFor(prev: UserAccount[], students: Student[]): UserAccount[] {
  const known = new Set(prev.filter((a) => a.studentId).map((a) => a.studentId));
  const added = students
    .filter((s) => !known.has(s._id))
    .map(
      (s): UserAccount => ({
        _id: `acc_${s._id}`,
        role: "student",
        name: s.name,
        email: s.email,
        phone: s.phone,
        studentId: s._id,
        status: s.status === "dropped" ? "disabled" : "active",
        createdAt: s.createdAt,
      })
    );
  return added.length ? [...prev, ...added] : prev;
}

export function applyPeople<S extends PeopleSlice>(prev: S, snap: PeopleSnapshot, mode: PeopleMode): S {
  const students = snap.students;
  const enrollments = snap.enrollments.map((e) => clean(e, ENROL_EXTRA));
  const fees = snap.fees?.map((f) => clean(f, FEE_EXTRA));
  const refunds = snap.refunds?.map((r) => clean(r, REFUND_EXTRA));
  const coupons = snap.coupons?.map((c) => clean(c, ["usedCount"]));

  if (mode === "staff") {
    return {
      ...prev,
      students,
      enrollments,
      ...(fees ? { fees } : {}),
      ...(refunds ? { refunds } : {}),
      ...(coupons ? { coupons } : {}),
      ...(snap.feeReminders ? { feeReminders: snap.feeReminders } : {}),
      accounts: accountsFor(prev.accounts, students),
    };
  }

  // Trainer or student: only these people's records change.
  const ids = new Set(students.map((s) => s._id));
  const incoming = byId(students);
  const merged = prev.students.map((s) => incoming.get(s._id) ?? s);
  for (const s of students) if (!merged.some((m) => m._id === s._id)) merged.unshift(s);
  const keep = <T extends { studentId: string }>(list: T[]) => list.filter((x) => !ids.has(x.studentId));
  return {
    ...prev,
    students: merged,
    enrollments: [...enrollments, ...keep(prev.enrollments)],
    ...(fees ? { fees: [...fees, ...keep(prev.fees)] } : {}),
    ...(refunds ? { refunds: [...refunds, ...keep(prev.refunds)] } : {}),
    ...(snap.feeReminders ? { feeReminders: [...snap.feeReminders, ...keep(prev.feeReminders)] } : {}),
    accounts: accountsFor(prev.accounts, students),
  };
}

/** After a save: puts the records the server sent back in place (by id), newest first. */
export function upsertPeople<S extends PeopleSlice>(prev: S, recs: Partial<PeopleSnapshot> & { removeFeeIds?: string[] }): S {
  const put = <T extends { _id: string }>(list: T[], items: T[] | undefined, drop: string[] = []): T[] => {
    if (!items?.length) return list;
    const cleaned = items.map((i) => clean(i, drop));
    const ids = new Set(cleaned.map((i) => i._id));
    return [...cleaned, ...list.filter((x) => !ids.has(x._id))];
  };
  const fees = put(prev.fees, recs.fees, FEE_EXTRA).filter((f) => !recs.removeFeeIds?.includes(f._id));
  const students = put(prev.students, recs.students);
  return {
    ...prev,
    students,
    enrollments: put(prev.enrollments, recs.enrollments, ENROL_EXTRA),
    fees,
    refunds: put(prev.refunds, recs.refunds, REFUND_EXTRA),
    coupons: put(prev.coupons, recs.coupons, ["usedCount"]),
    feeReminders: put(prev.feeReminders, recs.feeReminders),
    accounts: recs.students ? accountsFor(prev.accounts, recs.students) : prev.accounts,
  };
}
