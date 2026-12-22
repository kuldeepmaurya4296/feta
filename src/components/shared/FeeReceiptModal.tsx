"use client";

import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { FeePayment, gstBreakup, paymentCategory, paymentChannel, paymentStatus, Student } from "@/data";
import { formatDate, formatINR, formatPaise } from "@/lib/utils";
import { FetaLogo } from "./FetaLogo";
import { useCategoryName } from "@/hooks/useCategoryName";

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
  const { courses, academy, billing, refunds, getStudentCourseIds, getStudentBatch } = useLMS();
  const categoryOf = useCategoryName();
  if (!payment) return null;
  // Older rows have no courseId: they belong to the student's classroom course.
  const course =
    courses.find((c) => c._id === payment.courseId) ??
    (student
      ? courses.find(
          (c) =>
            getStudentCourseIds(student._id).includes(c._id) &&
            Boolean(getStudentBatch(student._id, c._id))
        )
      : undefined);
  const status = paymentStatus(payment);
  const ok = status === "success";
  const paymentRefunds = refunds.filter((r) => r.paymentId === payment._id);
  // The amount paid always includes GST, so the receipt splits it out of the total.
  const gst = ok && billing.gstEnabled ? gstBreakup(payment.amount, { ...billing, pricesIncludeGst: true }) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{ok ? (gst ? "Tax Invoice / Fee Receipt" : "Official Fee Receipt") : "Transaction Details"}</DialogTitle>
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
            {course && <p className="text-slate-500">{course.duration} · {categoryOf(course)}</p>}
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
              ok ? "bg-teal-600" : "bg-rose-600"
            }`}
          >
            <div>
              <p className="text-xs text-teal-100">
                {ok ? "Amount Received" : status === "pending" ? "Payment Pending" : "Payment Failed — not charged"}
              </p>
              <p className="text-xs text-teal-100/90 mt-0.5">{payment.note}</p>
            </div>
            <p className="text-2xl font-extrabold">{formatINR(payment.amount)}</p>
          </div>

          {gst && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
              <p className="font-bold text-slate-900 dark:text-white">{billing.legalName || academy.name}</p>
              <p className="text-slate-500">
                GSTIN {billing.gstin || "—"} · SAC {billing.hsnSac}
              </p>
              <dl className="mt-2 space-y-1">
                <div className="flex justify-between"><dt className="text-slate-500">Taxable value</dt><dd>{formatPaise(gst.taxable)}</dd></div>
                {gst.igst > 0 ? (
                  <div className="flex justify-between"><dt className="text-slate-500">IGST {billing.ratePercent}%</dt><dd>{formatPaise(gst.igst)}</dd></div>
                ) : (
                  <>
                    <div className="flex justify-between"><dt className="text-slate-500">CGST {billing.ratePercent / 2}%</dt><dd>{formatPaise(gst.cgst)}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">SGST {billing.ratePercent / 2}%</dt><dd>{formatPaise(gst.sgst)}</dd></div>
                  </>
                )}
                <div className="flex justify-between font-bold"><dt>Total</dt><dd>{formatPaise(gst.total)}</dd></div>
              </dl>
            </div>
          )}

          {paymentRefunds.map((r) => (
            <p key={r._id} className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
              <span className="font-bold">{formatINR(r.amount)} refunded</span> on {formatDate(r.refundedAt)} by {r.mode} ({r.refundNo}) · {r.reason}
            </p>
          ))}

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
