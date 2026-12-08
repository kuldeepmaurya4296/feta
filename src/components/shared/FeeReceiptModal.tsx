"use client";

import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FeePayment, Student } from "@/data";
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
  if (!payment) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Official Fee Receipt</DialogTitle>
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
          </div>

          <div className="rounded-xl bg-teal-600 p-4 text-white flex items-center justify-between">
            <div>
              <p className="text-xs text-teal-100">Amount Received</p>
              <p className="text-xs text-teal-100/90 mt-0.5">{payment.note}</p>
            </div>
            <p className="text-2xl font-extrabold">{formatINR(payment.amount)}</p>
          </div>

          <p className="mt-4 text-[11px] text-slate-500 text-center">
            Fakhri eCommerce Training Academy (FETA) · Bhopal · Helpline: +91 89826 75004
          </p>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Receipt
          </Button>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
