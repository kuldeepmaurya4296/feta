"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CreditCard, ShieldCheck, Tag } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Course, ONLINE_PAYMENT_MODES, PaymentMode, requiresAttendance } from "@/data";
import { useLMS } from "@/context/LMSContext";
import { useAction } from "@/hooks/useAction";
import { useServices } from "@/services";
import { formatINR } from "@/lib/utils";
import { toast } from "sonner";
import { useCategoryName } from "@/hooks/useCategoryName";

export function CheckoutModal({
  open,
  onOpenChange,
  course,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  course: Course | null;
  onSuccess?: (receiptNo: string) => void;
}) {
  const { activeStudent, isStudentEnrolledInCourse, checkCoupon, coupons } = useLMS();
  const { payments } = useServices();
  const buy = useAction(payments.purchaseCourse);
  const categoryOf = useCategoryName();
  const [coupon, setCoupon] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState(0);
  // The code that was actually applied (the text box may be edited afterwards).
  const [appliedCode, setAppliedCode] = useState("");
  const [mode, setMode] = useState<PaymentMode>("UPI");
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!course) return null;

  const basePrice = course.offerPrice;
  const discountAmount = Math.round((basePrice * appliedDiscount) / 100);
  const finalAmount = Math.max(0, basePrice - discountAmount);

  // A code the student can try: the first coupon that works on this course now.
  const suggested = coupons.find((c) => checkCoupon(c.code, course._id).ok);

  const applyCoupon = async () => {
    const code = coupon.trim().toUpperCase();
    if (!code) return toast.error("Enter a coupon code first.");
    const res = await payments.checkCoupon(code, course._id);
    setAppliedDiscount(res.ok ? res.data.percent : 0);
    setAppliedCode(res.ok ? res.data.code : "");
    if (res.ok) toast.success(`Coupon ${res.data.code} applied! ${res.data.percent}% instant discount.`);
    else toast.error(res.error.message);
  };

  const resetForm = () => {
    setCoupon("");
    setAppliedDiscount(0);
    setAppliedCode("");
    setConfirmOpen(false);
  };

  const handleCheckout = async () => {
    if (isStudentEnrolledInCourse(activeStudent._id, course._id)) {
      toast.info(`${activeStudent.name} is already enrolled in ${course.title}.`);
      resetForm();
      onOpenChange(false);
      return;
    }
    // The amount is worked out again from the course and coupon, never taken from this page.
    const res = await buy.run({
      courseId: course._id,
      paymentMode: mode,
      couponCode: appliedDiscount > 0 ? appliedCode : undefined,
    });
    if (!res.ok) return setConfirmOpen(false);
    const { payment } = res.data;
    resetForm();
    onOpenChange(false);
    onSuccess?.(payment?.receiptNo ?? "");
  };

  return (
    <Dialog
      open={open}
      // While paying, Razorpay's own window sits on top; a modal dialog would keep focus away from it.
      modal={!buy.pending}
      onOpenChange={(v) => {
        if (buy.pending) return;
        if (!v) resetForm();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Enroll & Unlock Course</DialogTitle>
          <DialogDescription>
            Enrolling as <strong>{activeStudent.name}</strong> ({activeStudent.rollNo}) ·{" "}
            <Link
              href={`/register?program=${course._id}`}
              onClick={() => onOpenChange(false)}
              className="font-semibold text-teal-600 hover:underline"
            >
              New Student? Register instead →
            </Link>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/30">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              {categoryOf(course)} · {course.duration}
            </p>
            <h4 className="mt-1 font-bold text-slate-900 dark:text-white">
              {course.title}
            </h4>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-xl font-extrabold text-teal-700 dark:text-teal-300">
                {formatINR(finalAmount)}
              </span>
              {course.price > finalAmount && (
                <span className="text-xs line-through text-slate-400">
                  {formatINR(course.price)}
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Promo / Coupon Code
              {suggested && (
                <>
                  {" "}
                  (Try <code className="text-teal-600">{suggested.code}</code>)
                </>
              )}
            </label>
            <div className="mt-1.5 flex gap-2">
              <div className="relative flex-1">
                <Tag className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                  placeholder="Enter coupon code"
                  className="pl-9 uppercase"
                />
              </div>
              <Button type="button" variant="outline" onClick={applyCoupon}>
                Apply
              </Button>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Select Payment Method
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ONLINE_PAYMENT_MODES.map(({ mode: pm }) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setMode(pm)}
                  className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    mode === pm
                      ? "border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <CreditCard className="h-3.5 w-3.5" /> {pm}
                  </span>
                  {mode === pm && <Check className="h-3.5 w-3.5 text-teal-600" />}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-teal-600" />
            <span>
              {requiresAttendance(course)
                ? "Full fee paid online. The FETA centre will confirm your batch timing by phone. To pay in parts, enrol at the centre."
                : "Full fee paid online. You get a receipt and the course opens immediately."}
            </span>
          </div>

          <Button className="w-full" size="lg" onClick={() => setConfirmOpen(true)}>
            {finalAmount === 0 ? "Enroll for Free" : `Complete Purchase · ${formatINR(finalAmount)}`}
          </Button>
        </div>
      </DialogContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm Course Purchase?"
        description={
          finalAmount === 0
            ? `Add "${course.title}" to ${activeStudent.name}'s courses for free.`
            : `Pay ${formatINR(finalAmount)} via ${mode} to unlock "${course.title}" for ${activeStudent.name}.`
        }
        confirmLabel={finalAmount === 0 ? "Enroll" : "Pay & Unlock"}
        destructive={false}
        onConfirm={() => {
          setConfirmOpen(false);
          handleCheckout();
        }}
      />
    </Dialog>
  );
}
