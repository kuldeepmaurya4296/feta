"use client";

import { useEffect } from "react";
import { Award, Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { triggerCelebrationConfetti } from "@/components/shared/CelebrationModal";
import { Student } from "@/data";

export function CertificateModal({
  open,
  onOpenChange,
  student,
  courseTitle = "45-Day Career & Entrepreneurship Certification in eCommerce",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student: Student;
  courseTitle?: string;
}) {
  useEffect(() => {
    if (open) {
      triggerCelebrationConfetti();
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Official FETA Certificate Preview</DialogTitle>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-2xl border-4 border-teal-600/30 bg-gradient-to-br from-white via-teal-50/40 to-white p-8 text-center shadow-inner dark:from-slate-900 dark:via-teal-950/30 dark:to-slate-900">
          <div className="flex justify-center">
            <FetaLogo size="md" />
          </div>

          <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.26em] text-teal-600">
            Certificate of Completion
          </p>
          <p className="mt-3 text-xs text-slate-500">This is proudly presented to</p>

          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {student.name}
          </h2>
          <p className="mt-1 font-mono text-xs font-semibold text-slate-500">
            Roll No: {student.rollNo}
          </p>

          <p className="mx-auto mt-4 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            for successfully completing the{" "}
            <span className="font-bold text-slate-900 dark:text-white">
              {courseTitle}
            </span>{" "}
            covering 30% Theory, 40% Practical, and 30% Live Implementation.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 text-xs dark:border-slate-800">
            <div className="text-left">
              <p className="font-bold text-slate-900 dark:text-white">
                Abdul Quadir & Hamza Saify
              </p>
              <p className="text-[11px] text-slate-500">
                Founders, Fakhri IT Services & FETA
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3.5 py-1.5 text-[11px] font-bold text-white">
              <Award className="h-3.5 w-3.5" /> Verified FETA Graduate
            </div>
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print / Save PDF
          </Button>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
