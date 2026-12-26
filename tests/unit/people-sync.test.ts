import { describe, expect, test } from "vitest";
import type { Enrollment, FeePayment, Student, UserAccount } from "@/data/types";
import { applyPeople, upsertPeople, type PeopleSlice } from "@/lib/peopleSync";

const student = (id: string, name = id): Student =>
  ({ _id: id, rollNo: `R-${id}`, name, email: "", phone: "", city: "", education: "", status: "active", joinedAt: "2026-12-01", avatarColor: "", createdAt: "2026-12-01T00:00:00Z" }) as Student;
const enrol = (id: string, studentId: string): Enrollment =>
  ({ _id: id, studentId, courseId: "c1", enrolledAt: "", amountPaid: 0, paymentMode: "Pay Later", receiptNo: "", feeVersion: 3 }) as Enrollment;
const fee = (id: string, studentId: string): FeePayment =>
  ({ _id: id, receiptNo: id, studentId, amount: 100, mode: "UPI", referenceId: "", note: "", paidAt: "", createdAt: "", razorpayOrderId: "order_x", refundedAmount: 0 }) as FeePayment;

const base = (): PeopleSlice => ({
  students: [student("s1"), student("s2")],
  enrollments: [enrol("e1", "s1"), enrol("e2", "s2")],
  fees: [fee("f1", "s1"), fee("f2", "s2")],
  refunds: [],
  coupons: [],
  feeReminders: [],
  accounts: [{ _id: "acc_s1", role: "student", name: "s1", email: "", phone: "", studentId: "s1", status: "active", createdAt: "" } as UserAccount],
});

describe("people sync", () => {
  test("staff copies replace the lists and drop server-only fields", () => {
    const next = applyPeople(base(), { students: [student("s9")], enrollments: [enrol("e9", "s9")], fees: [fee("f9", "s9")] }, "staff");
    expect(next.students.map((s) => s._id)).toEqual(["s9"]);
    expect(next.enrollments[0]).not.toHaveProperty("feeVersion");
    expect(next.fees[0]).not.toHaveProperty("razorpayOrderId");
    expect(next.fees[0]).not.toHaveProperty("refundedAmount");
    // A login the server made gets an account here.
    expect(next.accounts.some((a) => a.studentId === "s9")).toBe(true);
  });

  test("a student's copy replaces only their own records", () => {
    const next = applyPeople(base(), { students: [student("s1", "New Name")], enrollments: [enrol("e1b", "s1")], fees: [] }, "student");
    expect(next.students.find((s) => s._id === "s1")?.name).toBe("New Name");
    expect(next.students.some((s) => s._id === "s2")).toBe(true);
    expect(next.enrollments.map((e) => e._id).sort()).toEqual(["e1b", "e2"]);
    expect(next.fees.map((f) => f._id)).toEqual(["f2"]);
  });

  test("saved records go in by id, newest first, and removed payments go", () => {
    const next = upsertPeople(base(), { fees: [fee("f1", "s1"), fee("f3", "s1")], removeFeeIds: ["f2"] });
    expect(next.fees.map((f) => f._id)).toEqual(["f1", "f3"]);
  });
});
