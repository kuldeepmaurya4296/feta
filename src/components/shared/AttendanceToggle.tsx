"use client";

import { motion, useReducedMotion } from "framer-motion";
import { AttendanceStatus } from "@/data";
import { cn } from "@/lib/utils";

const options: { value: AttendanceStatus; label: string; activeBg: string }[] = [
  { value: "present", label: "Present", activeBg: "bg-emerald-600 text-white" },
  { value: "late", label: "Late", activeBg: "bg-amber-500 text-slate-950" },
  { value: "absent", label: "Absent", activeBg: "bg-rose-600 text-white" },
];

export function AttendanceToggle({
  id,
  value,
  onChange,
}: {
  id: string;
  value?: AttendanceStatus;
  onChange: (status: AttendanceStatus) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <div
      className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
      role="group"
      aria-label="Attendance status"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer",
              active
                ? "text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            {active && (
              <motion.span
                layoutId={prefersReducedMotion ? undefined : `att-pill-${id}`}
                transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 28 }}
                className={cn("absolute inset-0 rounded-lg shadow-sm", opt.activeBg)}
              />
            )}
            <span className={cn("relative z-10", active && opt.value === "late" && "text-slate-950")}>
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
