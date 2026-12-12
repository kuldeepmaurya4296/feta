"use client";

import { useEffect } from "react";
import confetti from "canvas-confetti";
import { motion, AnimatePresence } from "framer-motion";
import { Award, CheckCircle2, Sparkles, Unlock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function triggerCelebrationConfetti() {
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const colors = ["#0d9488", "#14b8a6", "#10b981", "#f59e0b", "#0f172a"];
  confetti({
    particleCount: 85,
    spread: 75,
    origin: { y: 0.6 },
    colors,
    disableForReducedMotion: true,
  });
  setTimeout(() => {
    confetti({
      particleCount: 50,
      angle: 60,
      spread: 55,
      origin: { x: 0.1, y: 0.65 },
      colors,
    });
    confetti({
      particleCount: 50,
      angle: 120,
      spread: 55,
      origin: { x: 0.9, y: 0.65 },
      colors,
    });
  }, 220);
}

export function CelebrationModal({
  open,
  onOpenChange,
  title,
  subtitle,
  badgeText,
  variant = "trophy",
  ctaLabel = "Continue",
  onCtaClick,
  details,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  subtitle: string;
  badgeText?: string;
  variant?: "trophy" | "unlock" | "check";
  ctaLabel?: string;
  onCtaClick?: () => void;
  details?: { label: string; value: string }[];
}) {
  useEffect(() => {
    if (open) {
      triggerCelebrationConfetti();
    }
  }, [open]);

  const Icon = variant === "unlock" ? Unlock : variant === "check" ? CheckCircle2 : Award;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md text-center overflow-hidden">
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="flex flex-col items-center py-2"
            >
              <motion.div
                initial={{ rotate: -15, scale: 0.6 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 240, damping: 14, delay: 0.1 }}
                className="relative mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-xl shadow-teal-500/30"
              >
                <Icon className="h-10 w-10" />
                <motion.span
                  animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute -right-1 -top-1 rounded-full bg-amber-400 p-1.5 text-slate-950 shadow"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </motion.span>
              </motion.div>

              {badgeText && (
                <span className="mb-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                  {badgeText}
                </span>
              )}

              <DialogHeader className="items-center text-center mb-2">
                <DialogTitle className="text-2xl">{title}</DialogTitle>
                <DialogDescription className="text-sm mt-1">
                  {subtitle}
                </DialogDescription>
              </DialogHeader>

              {details && details.length > 0 && (
                <div className="my-4 w-full rounded-xl border border-teal-200/70 bg-teal-50/60 p-3.5 text-left dark:border-teal-900 dark:bg-teal-950/40 space-y-2">
                  {details.map((d) => (
                    <div key={d.label} className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{d.label}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{d.value}</span>
                    </div>
                  ))}
                </div>
              )}

              <Button
                className="mt-2 w-full"
                size="lg"
                onClick={() => {
                  onCtaClick?.();
                  onOpenChange(false);
                }}
              >
                {ctaLabel}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
