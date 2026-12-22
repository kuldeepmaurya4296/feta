"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLMS } from "@/context/LMSContext";
import { cn } from "@/lib/utils";

export function InteractiveMethodologySection() {
  const { methodology } = useLMS().landing;
  const [activeIdx, setActiveIdx] = useState(0);
  const pillars = methodology.pillars;
  const active = pillars[activeIdx] ?? pillars[0];
  if (!active) return null;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge>{methodology.badge}</Badge>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {methodology.title}
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-800">
          {pillars.map((p, idx) => {
            const selected = p === active;
            return (
              <button
                key={`${p.phase}-${idx}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={cn(
                  "relative rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer",
                  selected
                    ? "text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="landing-method-pill"
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-xl bg-teal-600 shadow-sm"
                  />
                )}
                <span className="relative z-10">
                  {p.phase} {p.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeIdx}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.22 }}
          className="mt-6 grid gap-6 lg:grid-cols-12 items-center rounded-2xl bg-teal-50/60 p-6 dark:bg-teal-950/30"
        >
          <div className="lg:col-span-7 space-y-2">
            <span className="text-3xl font-extrabold text-teal-600 dark:text-teal-400">
              {active.phase} {active.label}
            </span>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {active.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {active.text}
            </p>
          </div>
          <div className="lg:col-span-5 space-y-2.5">
            {active.points.map((pt) => (
              <div
                key={pt}
                className="flex items-center gap-2.5 rounded-xl bg-white p-3 text-xs font-semibold shadow-sm dark:bg-slate-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                <span>{pt}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function InteractiveFaqSection() {
  const { faqs } = useLMS();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const liveFaqs = [...faqs]
    .filter((f) => f.published)
    .sort((a, b) => a.order - b.order);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {liveFaqs.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={item._id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              aria-label={item.question}
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="flex w-full items-center justify-between gap-4 p-5 text-left text-sm font-bold cursor-pointer"
            >
              <span>{item.question}</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-teal-600 transition-transform duration-200",
                  isOpen && "rotate-180"
                )}
              />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <p className="border-t border-slate-100 px-5 py-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
                    {item.answer}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
