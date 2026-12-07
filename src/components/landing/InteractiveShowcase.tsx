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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLMS } from "@/context/LMSContext";
import { cn } from "@/lib/utils";

const methodologyPillars = [
  {
    id: "theory",
    pct: "Phase 1",
    label: "Theory Foundation",
    title: "Structured eCommerce, GST & Marketplace Foundations",
    desc: "Build rock-solid fundamentals across business models, GST & Trademark compliance, product research, SEO, and Amazon pricing & ad rules.",
    points: [
      "Online vs Offline Models & Amazon Ecosystem",
      "GSTIN, HSN Codes & Trademark / Brand Protection",
      "Product Research, SEO, Policies & Pricing Formulas",
    ],
  },
  {
    id: "practical",
    pct: "Phase 2",
    label: "Hands-On Practical",
    title: "Computer Basics, Canva + AI & Amazon Seller Central Labs",
    desc: "Work directly on MS Excel, Canva AI Brand Kits, and real Amazon Seller Central accounts — listings, Sponsored Ads, APOB, FBA & POA.",
    points: [
      "Canva Designing with AI: Product Infographics & A+ Content",
      "Single, Bulk Flat-File & ASIN Mapping Listings",
      "Sponsored Products/Brands/Display Ads, APOB & FBA Shipments",
    ],
  },
  {
    id: "live",
    pct: "Phase 3",
    label: "Marketing & Support",
    title: "Digital Marketing, Guest Lectures & 8-Day Extended Support",
    desc: "Go beyond marketplaces with Meta Ads, 4 personality & communication guest lectures, freelancing/scaling SOPs, and 8 days of 1-on-1 extended support.",
    points: [
      "Digital Marketing Workshop & Meta Ads Basics",
      "4 Guest Lectures on Communication & Entrepreneurship",
      "8-Day Extended Mentor Support & FETA Certification",
    ],
  },
];

const faqs = [
  {
    q: "Can I register for the Offline 30 / 60 / 90-Day Batches with ₹0 upfront fee?",
    a: "Yes! For FETA Offline Classroom programs, you can reserve your seat with ₹0 registration fee on the /register page and pay your course fees later when your batch starts.",
  },
  {
    q: "What is the difference between Offline and Online courses?",
    a: "Offline classroom programs (30-Day ₹14,500, 60-Day ₹17,500, 90-Day ₹19,500) support ₹0 initial registration + pay-later installments. Online self-paced courses require full fee payment upfront and unlock all videos, PDFs, and quizzes immediately.",
  },
  {
    q: "How does the Module Lock/Unlock & Quiz system work?",
    a: "Modules unlock sequentially as you complete lessons and pass each module's checkpoint quiz. Passing triggers a celebration and automatically unlocks the next module!",
  },
  {
    q: "What is required to earn the official FETA Certificate?",
    a: "Students need 75%+ attendance, completed module quizzes, and cleared course fees. Both Admin and Students can preview and print the official certificate directly from the LMS.",
  },
];

export function InteractiveMethodologySection() {
  const [activeId, setActiveId] = useState("theory");
  const active =
    methodologyPillars.find((p) => p.id === activeId) || methodologyPillars[0];

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge>Interactive 30 / 40 / 30 Model</Badge>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Click Each Pillar to Explore How You Learn
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-800">
          {methodologyPillars.map((p) => {
            const selected = p.id === activeId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveId(p.id)}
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
                  {p.pct} {p.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.22 }}
          className="mt-6 grid gap-6 lg:grid-cols-12 items-center rounded-2xl bg-teal-50/60 p-6 dark:bg-teal-950/30"
        >
          <div className="lg:col-span-7 space-y-2">
            <span className="text-3xl font-extrabold text-teal-600 dark:text-teal-400">
              {active.pct} {active.label}
            </span>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {active.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {active.desc}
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

export function InteractiveQuizUnlockDemo() {
  const [unlocked, setUnlocked] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [portalTab, setPortalTab] = useState<"student" | "admin">("student");

  const handleCheck = (idx: number) => {
    setSelected(idx);
    if (idx === 1 && !unlocked) {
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
            <Sparkles className="h-3 w-3" /> Try Live Unlock Demo
          </Badge>
          <Badge variant={unlocked ? "success" : "warning"}>
            {unlocked ? (
              <><Unlock className="h-3 w-3" /> Module 2 Unlocked!</>
            ) : (
              <><Lock className="h-3 w-3" /> Module 2 Locked</>
            )}
          </Badge>
        </div>

        <h3 className="text-lg font-extrabold">
          Answer 1 Quick Question to Unlock Module 2
        </h3>
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          What is the structure of FETA&apos;s 90-Day Flagship Expert Program?
        </p>

        <div className="space-y-2">
          {[
            "100% Theory Lectures Only",
            "24 Theory + 58 Practical + 8 Extended Support Days",
            "10 Days Self-Study",
          ].map((opt, idx) => (
            <button
              key={opt}
              type="button"
              onClick={() => handleCheck(idx)}
              className={cn(
                "w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer",
                selected === idx && idx === 1
                  ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : selected === idx
                  ? "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-950/40"
                  : "border-slate-200 hover:border-teal-400 dark:border-slate-800"
              )}
            >
              <span>{opt}</span>
              {selected === idx && idx === 1 && (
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
              {unlocked ? "🔓 Module 2: Canva Designing with AI" : "🔒 Module 2: Canva Designing with AI"}
            </span>
            {unlocked && (
              <Link href="/student/learn/course_03_expert">
                <Button size="sm">Open Lesson</Button>
              </Link>
            )}
          </div>
        </motion.div>
      </div>

      {/* Interactive Student vs Admin Preview Switcher */}
      <div className="lg:col-span-6 rounded-3xl border border-slate-200 bg-slate-900 p-6 text-white shadow-xl dark:border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-400">
            Dual-Portal Experience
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
                Student Portal: Sequential & Guided
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <PlayCircle className="h-4 w-4 text-teal-400" /> Dynamic Sub-Sidebar (Pre-Quiz, Video, PDF, Notes, Practical)
                </li>
                <li className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-teal-400" /> Timed Quiz Arena with Answer Explanations & Confetti
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400" /> Pay-Later Fee Portal, Official Receipts & Printable Certificate
                </li>
              </ul>
              <Link href="/student" className="inline-block pt-1">
                <Button size="lg">
                  Explore Student Portal <ArrowRight className="h-4 w-4" />
                </Button>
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
                Admin Studio: Complete Academy Control
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400" /> 360° Student Profiles, Batch Content Manager & CSV Exports
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400" /> One-Click Attendance Toggles & Pending Dues Collection
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400" /> Course Studio: Offline/Online Modes, Quiz Builder & Lock Rules
                </li>
              </ul>
              <Link href="/admin" className="inline-block pt-1">
                <Button size="lg">
                  Open Admin Panel <ArrowRight className="h-4 w-4" />
                </Button>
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
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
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
