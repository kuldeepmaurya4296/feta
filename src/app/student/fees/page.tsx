"use client";

import { useState } from "react";
import { CreditCard, Receipt } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { FeeReceiptModal } from "@/components/shared/FeeReceiptModal";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { FeePayment, PaymentMode } from "@/data";
import { formatDate, formatINR } from "@/lib/utils";

export default function StudentFeesPage() {
  const { activeStudent, fees, getStudentFeeSummary, addFeePayment } = useLMS();
  const [selected, setSelected] = useState<FeePayment | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [paidReceipt, setPaidReceipt] = useState<string | null>(null);

  const myFees = fees.filter((f) => f.studentId === activeStudent._id);
  const { totalCourseFee, paidFee: paid, pendingDue: pending } = getStudentFeeSummary(
    activeStudent._id
  );
  const [payAmount, setPayAmount] = useState(pending || 5000);
  const [payMode, setPayMode] = useState<PaymentMode>("UPI");
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);

  return (
    <AppShell portal="student">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              My Fees & Official Receipts
            </h1>
            <p className="text-sm text-slate-500">
              View your installment history and download official FETA receipts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={pending === 0 ? "success" : "warning"} className="text-sm px-4 py-1.5">
              {pending === 0 ? "All Fees Cleared" : `Balance Due: ${formatINR(pending)}`}
            </Badge>
            {pending > 0 && (
              <Button
                onClick={() => {
                  setPayAmount(pending);
                  setPayOpen(true);
                }}
              >
                <CreditCard className="h-4 w-4" /> Pay Course Fee Now
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase text-slate-400">Program Fee</p>
            <p className="mt-1 text-2xl font-extrabold">{formatINR(totalCourseFee)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase text-slate-400">Total Paid</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600">
              {formatINR(paid)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase text-slate-400">Pay-Later Balance</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-500">
              {formatINR(pending)}
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Installment Schedule</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {[
              {
                label: "1st Installment (50% at Batch Start)",
                target: Math.round(totalCourseFee * 0.5),
                cleared: paid >= Math.round(totalCourseFee * 0.5),
              },
              {
                label: "Final Installment (Remaining 50% Mid-Course)",
                target: totalCourseFee,
                cleared: pending === 0,
              },
            ].map((inst) => (
              <div
                key={inst.label}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{inst.label}</p>
                  <p className="text-slate-500">Cumulative: {formatINR(inst.target)}</p>
                </div>
                <Badge variant={inst.cleared ? "success" : "warning"}>
                  {inst.cleared ? "Cleared" : "Upcoming / Due"}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Receipts ({myFees.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {myFees.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
                Registered with ₹0 upfront fee. Click <strong>Pay Course Fee Now</strong> above when your batch starts!
              </div>
            ) : (
              myFees.map((f) => (
              <div
                key={f._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-teal-600">
                    {f.receiptNo}
                  </p>
                  <p className="font-bold text-sm mt-0.5">{f.note}</p>
                  <p className="text-xs text-slate-500">
                    {formatDate(f.paidAt)} · {f.mode} ({f.referenceId})
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-extrabold text-emerald-600">
                    {formatINR(f.amount)}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected(f)}
                  >
                    <Receipt className="h-3.5 w-3.5" /> Receipt
                  </Button>
                </div>
              </div>
            ))
            )}
          </CardContent>
        </Card>
      </div>

      <FeeReceiptModal
        open={!!selected}
        onOpenChange={(v) => !v && setSelected(null)}
        payment={selected}
        student={activeStudent}
      />

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay Course Fee</DialogTitle>
            <DialogDescription>
              Pending Balance: {formatINR(pending)} · Pay full amount or partial installment.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(payAmount);
              if (Number.isNaN(amt) || amt < 100 || amt > pending) {
                toast.error(`Enter an amount between ₹100 and ${formatINR(pending)}.`);
                return;
              }
              setConfirmPayOpen(true);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold">Amount (₹)</label>
              <Input
                type="number"
                required
                min={100}
                max={pending}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Payment Method</label>
              <Select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value as PaymentMode)}
              >
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash at Center</option>
              </Select>
            </div>
            <Button type="submit" size="lg" className="w-full">
              Pay {formatINR(Number(payAmount) || 0)}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <CelebrationModal
        open={!!paidReceipt}
        onOpenChange={(v) => !v && setPaidReceipt(null)}
        title="Fee Payment Received!"
        subtitle="Your official FETA fee receipt has been generated."
        badgeText="Payment Confirmed"
        variant="check"
        details={[{ label: "Receipt No", value: paidReceipt || "" }]}
      />

      <ConfirmDialog
        open={confirmPayOpen}
        onOpenChange={setConfirmPayOpen}
        title="Confirm Fee Payment?"
        description={`Pay ${formatINR(Number(payAmount) || 0)} via ${payMode}. A new official FETA receipt will be generated immediately.`}
        confirmLabel="Pay Now"
        onConfirm={() => {
          const payment = addFeePayment({
            studentId: activeStudent._id,
            amount: Number(payAmount),
            mode: payMode,
            referenceId: `${payMode.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
            note: Number(payAmount) >= pending ? "Full Course Fee Cleared" : "Course Installment",
          });
          setConfirmPayOpen(false);
          setPayOpen(false);
          toast.success(`Payment recorded! Receipt: ${payment.receiptNo}`);
          setPaidReceipt(payment.receiptNo);
        }}
      />
    </AppShell>
  );
}
