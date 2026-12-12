"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Lock,
  PlayCircle,
  Shield,
  Sparkles,
  Unlock,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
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

const STUDENT_ICONS = [PlayCircle, Award, CheckCircle2];

export function InteractiveQuizUnlockDemo() {
  const { demoQuiz, portals } = useLMS().landing;
  const [unlocked, setUnlocked] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [portalTab, setPortalTab] = useState<"student" | "admin">("student");
  const correct = demoQuiz.correctIndex;

  const handleCheck = (idx: number) => {
    setSelected(idx);
    if (idx === correct && !unlocked) {
      setUnlocked(true);
      confetti({
        particleCount: 55,
        spread: 60,
        origin: { y: 0.7 },
        colors: ["#0d9488", "#14b8a6", "#10b981", "#f59e0b"],
      });
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Live Mini Quiz Unlock Demo */}
      <div className="lg:col-span-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <Badge>
            <Sparkles className="h-3 w-3" /> {demoQuiz.badge}
          </Badge>
          <Badge variant={unlocked ? "success" : "warning"}>
            {unlocked ? (
              <><Unlock className="h-3 w-3" /> Unlocked!</>
            ) : (
              <><Lock className="h-3 w-3" /> Locked</>
            )}
          </Badge>
        </div>

        <h3 className="text-lg font-extrabold">
          {demoQuiz.title}
        </h3>
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {demoQuiz.question}
        </p>

        <div className="space-y-2">
          {demoQuiz.options.map((opt, idx) => (
            <button
              key={`${idx}-${opt}`}
              type="button"
              onClick={() => handleCheck(idx)}
              className={cn(
                "w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer",
                selected === idx && idx === correct
                  ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : selected === idx
                  ? "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-950/40"
                  : "border-slate-200 hover:border-teal-400 dark:border-slate-800"
              )}
            >
              <span>{opt}</span>
              {selected === idx && idx === correct && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </button>
          ))}
        </div>

        <motion.div
          animate={unlocked ? { scale: [0.97, 1.02, 1] } : {}}
          className={cn(
            "rounded-2xl border p-4 text-xs transition-all",
            unlocked
              ? "border-teal-500 bg-teal-50/80 dark:bg-teal-950/40"
              : "border-slate-200 bg-slate-50 opacity-75 dark:border-slate-800 dark:bg-slate-950"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold">
              {unlocked ? "🔓" : "🔒"} {demoQuiz.moduleName}
            </span>
            {unlocked && (
              <Link
                href="/student/courses"
                className={buttonVariants({ size: "sm" })}
              >
                Open Lesson
              </Link>
            )}
          </div>
        </motion.div>
      </div>

      {/* Interactive Student vs Admin Preview Switcher */}
      <div className="lg:col-span-6 rounded-3xl border border-slate-200 bg-slate-900 p-6 text-white shadow-xl dark:border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-400">
            {portals.label}
          </span>
          <div className="inline-flex rounded-xl bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setPortalTab("student")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer",
                portalTab === "student" ? "bg-teal-600 text-white" : "text-slate-300"
              )}
            >
              <GraduationCap className="h-3.5 w-3.5" /> Student
            </button>
            <button
              type="button"
              onClick={() => setPortalTab("admin")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer",
                portalTab === "admin" ? "bg-white text-slate-900" : "text-slate-300"
              )}
            >
              <Shield className="h-3.5 w-3.5" /> Admin
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {portalTab === "student" ? (
            <motion.div
              key="student"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-4"
            >
              <h3 className="text-xl font-extrabold">
                {portals.studentTitle}
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                {portals.studentPoints.map((pt, i) => {
                  const Icon = STUDENT_ICONS[i % STUDENT_ICONS.length];
                  return (
                    <li key={`${i}-${pt}`} className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-teal-400" /> {pt}
                    </li>
                  );
                })}
              </ul>
              <Link
                href="/student"
                className={cn(buttonVariants({ size: "lg" }), "mt-1")}
              >
                {portals.studentCta} <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>
          ) : (
            <motion.div
              key="admin"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-4"
            >
              <h3 className="text-xl font-extrabold">
                {portals.adminTitle}
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                {portals.adminPoints.map((pt, i) => (
                  <li key={`${i}-${pt}`} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" /> {pt}
                  </li>
                ))}
              </ul>
              <Link
                href="/admin"
                className={cn(buttonVariants({ size: "lg" }), "mt-1")}
              >
                {portals.adminCta} <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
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
