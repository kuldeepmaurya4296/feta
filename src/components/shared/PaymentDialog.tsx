"use client";

import { useEffect, useState } from "react";
import { Building2, CheckCircle2, CreditCard, Loader2, ShieldCheck, Smartphone, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { toast } from "sonner";
import { Course, FeePayment, ONLINE_PAYMENT_MODES, PaymentMode } from "@/data";
import { cn, formatINR } from "@/lib/utils";
import { DEMO_MODE } from "@/lib/demo";

const MODE_ICON: Partial<Record<PaymentMode, typeof CreditCard>> = {
  UPI: Smartphone,
  Card: CreditCard,
  "Net Banking": Building2,
};

type Step = "review" | "method" | "processing" | "done";

/**
 * Demo payment gateway: Review → Method → Processing → Success / Failed.
 * Always charges the full due for one course (decision D-1).
 */
export function PaymentDialog({
  open,
  onOpenChange,
  course,
  onPaid,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  course: Course | null;
  onPaid?: (payment: FeePayment) => void;
}) {
  const { activeStudent, getCourseFeeSummary } = useLMS();
  const { payments } = useServices();
  const [step, setStep] = useState<Step>("review");
  const [mode, setMode] = useState<PaymentMode>("UPI");
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [result, setResult] = useState<FeePayment | null>(null);

  // Fresh start every time the dialog opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep("review");
      setMode("UPI");
      setSimulateFailure(false);
      setResult(null);
    }
  }

  useEffect(() => {
    if (step !== "processing" || !course) return;
    const t = setTimeout(async () => {
      const res = await payments.payFullOnline({ courseId: course._id, mode, simulateFailure });
      if (!res.ok) {
        toast.error(res.error.message);
        setStep("review");
        return;
      }
      setResult(res.data);
      setStep("done");
      if (res.data.status !== "failed") onPaid?.(res.data);
    }, 1200);
    return () => clearTimeout(t);
    // Runs once per "processing" step; the payment inputs are fixed by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (!course) return null;
  const fee = getCourseFeeSummary(activeStudent._id, course._id);
  const failed = result?.status === "failed";

  return (
    // While paying, Razorpay's own window sits on top; a modal dialog would keep focus away from it.
    <Dialog open={open} modal={step !== "processing"} onOpenChange={(v) => step !== "processing" && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === "done" ? (failed ? "Payment failed" : "Payment successful") : "Pay full fee online"}
          </DialogTitle>
          <DialogDescription>{course.title}</DialogDescription>
        </DialogHeader>

        {step === "review" && (
          <div className="space-y-4">
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-slate-500">Course fee</dt>
                <dd className="font-semibold">{formatINR(fee.netFee)}</dd>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-slate-500">Already paid</dt>
                <dd className="font-semibold text-emerald-600">− {formatINR(fee.paid)}</dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="font-bold">Amount to pay now</dt>
                <dd className="text-lg font-extrabold text-teal-600">{formatINR(fee.due)}</dd>
              </div>
            </dl>
            <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              Online payment clears the full remaining fee. To pay in parts or by cash, visit the FETA centre.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={() => setStep("method")} disabled={fee.due <= 0}>
                Continue
              </Button>
            </div>
          </div>
        )}

        {step === "method" && (
          <div className="space-y-4">
            <fieldset>
              <legend className="text-xs font-semibold text-slate-600 dark:text-slate-300">Payment method</legend>
              <div className="mt-2 grid gap-2">
                {ONLINE_PAYMENT_MODES.map(({ mode: m, hint }) => {
                  const Icon = MODE_ICON[m] ?? CreditCard;
                  return (
                  <label
                    key={m}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm",
                      mode === m
                        ? "border-teal-600 bg-teal-50 dark:bg-teal-950/50"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                    )}
                  >
                    <input
                      type="radio"
                      name="pay-mode"
                      value={m}
                      checked={mode === m}
                      onChange={() => setMode(m)}
                      className="accent-teal-600"
                    />
                    <Icon className="h-4 w-4 text-teal-600" aria-hidden />
                    <span className="flex-1 font-semibold">{m}</span>
                    <span className="text-xs text-slate-500">{hint}</span>
                  </label>
                  );
                })}
              </div>
            </fieldset>
            {DEMO_MODE && <label className="flex items-center gap-2 text-xs text-slate-500">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
                className="accent-rose-600"
              />
              Demo: simulate a failed payment
            </label>}
            {DEMO_MODE && <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden /> Demo gateway — no real money is charged.
            </div>}
            <div className="flex justify-between gap-2">
              <Button variant="outline" onClick={() => setStep("review")}>
                Back
              </Button>
              <Button onClick={() => setStep("processing")}>Pay {formatINR(fee.due)}</Button>
            </div>
          </div>
        )}

        {step === "processing" && (
          <div className="flex flex-col items-center gap-3 py-8 text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
            <Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none text-teal-600" aria-hidden />
            Processing {mode} payment…
          </div>
        )}

        {step === "done" && (
          <div className="space-y-4" aria-live="polite">
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              {failed || !result ? (
                <XCircle className="h-10 w-10 text-rose-500" aria-hidden />
              ) : (
                <CheckCircle2 className="h-10 w-10 text-emerald-500" aria-hidden />
              )}
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {!result
                  ? "Nothing is due for this course."
                  : failed
                  ? "The bank declined this payment. No money was taken — you can try again."
                  : `${formatINR(result.amount)} paid by ${result.mode}. Your fee for this course is cleared.`}
              </p>
              {result && <p className="font-mono text-xs text-slate-500">{result.receiptNo}</p>}
            </div>
            <div className="flex justify-end gap-2">
              {failed && (
                <Button variant="outline" onClick={() => setStep("method")}>
                  Try again
                </Button>
              )}
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
