"use client";

import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { FeePayment, paymentCategory, paymentChannel, paymentStatus, Student } from "@/data";
import { formatDate, formatINR } from "@/lib/utils";
import { FetaLogo } from "./FetaLogo";

export function FeeReceiptModal({
  open,
  onOpenChange,
  payment,
  student,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  payment: FeePayment | null;
  student?: Student;
}) {
  const { courses, batches, academy, getStudentCourseIds } = useLMS();
  if (!payment) return null;
  // Older rows have no courseId: they belong to the student's classroom course.
  const course =
    courses.find((c) => c._id === payment.courseId) ??
    (student
      ? courses.find(
          (c) =>
            getStudentCourseIds(student._id).includes(c._id) &&
            (batches.find((b) => b._id === student.batchId)?.assignedCourseIds ?? []).includes(c._id)
        )
      : undefined);
  const status = paymentStatus(payment);
  const ok = status === "success";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{ok ? "Official Fee Receipt" : status === "refunded" ? "Refund Receipt" : "Transaction Details"}</DialogTitle>
        </DialogHeader>

        <div className="print-target rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <FetaLogo size="sm" />
            <div className="text-right">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-600">
                Receipt No
              </p>
              <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {payment.receiptNo}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
            <p className="text-slate-500">Course</p>
            <p className="font-bold text-slate-900 dark:text-white">{course?.title ?? `${academy.shortName} Program`}</p>
            {course && <p className="text-slate-500">{course.duration} · {course.category}</p>}
          </div>

          <div className="my-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-slate-500">Student Name</p>
              <p className="font-bold text-slate-900 dark:text-white">
                {student?.name || "Student"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Roll Number</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white">
                {student?.rollNo || "—"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Payment Date</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {formatDate(payment.paidAt)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Payment Mode</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {payment.mode} ({payment.referenceId})
              </p>
            </div>
            <div>
              <p className="text-slate-500">Payment Type</p>
              <p className="font-semibold capitalize text-slate-900 dark:text-white">
                {PAYMENT_CATEGORY_LABEL[paymentCategory(payment)]}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Paid Via</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {paymentChannel(payment) === "online" ? "Online (student portal)" : `${academy.shortName} centre`}
              </p>
            </div>
          </div>

          <div
            className={`rounded-xl p-4 text-white flex items-center justify-between ${
              ok ? "bg-teal-600" : status === "refunded" ? "bg-slate-700" : "bg-rose-600"
            }`}
          >
            <div>
              <p className="text-xs text-teal-100">
                {ok ? "Amount Received" : status === "refunded" ? "Amount Refunded" : status === "pending" ? "Payment Pending" : "Payment Failed — not charged"}
              </p>
              <p className="text-xs text-teal-100/90 mt-0.5">{payment.note}</p>
            </div>
            <p className="text-2xl font-extrabold">{formatINR(payment.amount)}</p>
          </div>

          <p className="mt-4 text-[11px] text-slate-500 text-center">
            {academy.name} ({academy.shortName}) · {academy.address || academy.city}
            {academy.helpline ? ` · Helpline: ${academy.helpline}` : ""}
          </p>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" onClick={() => window.print()} disabled={status === "failed" || status === "pending"}>
            <Printer className="h-4 w-4" /> Print Receipt
          </Button>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export const PAYMENT_CATEGORY_LABEL: Record<ReturnType<typeof paymentCategory>, string> = {
  registration: "Registration",
  installment: "Installment",
  full_payment: "Full payment",
  course_purchase: "Course purchase",
};
