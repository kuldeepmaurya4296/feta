"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Download, Signal, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryChip, FormatBadge } from "@/components/shared/CourseCard";
import { TrainersRow } from "@/components/shared/TrainersRow";
import { Course, CourseCategory, CourseSyllabus, getCourseFormat } from "@/data";
import { findCategory } from "@/lib/courseFilters";
import { cn, safeUrl } from "@/lib/utils";

/** Course banner shared by the enrolled course page and the Explore preview. */
export function CourseHero({
  course,
  categories,
  backHref,
  backLabel,
  children,
}: {
  course: Course;
  categories: CourseCategory[];
  backHref: string;
  backLabel: string;
  /** Right-side actions / progress block. */
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <Link href={backHref} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-teal-600">
        <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
      </Link>
      <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${course.thumbnailGradient} p-6 text-white sm:p-8`}>
        <div className="absolute inset-0 bg-slate-950/55" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryChip category={findCategory(course, categories)} />
              <FormatBadge format={getCourseFormat(course)} />
            </div>
            <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">{course.title}</h1>
            <p className="mt-1 text-sm text-slate-200">{course.subtitle}</p>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden /> {course.duration}
              </span>
              <span className="inline-flex items-center gap-1">
                <Signal className="h-3.5 w-3.5" aria-hidden /> {course.level}
              </span>
            </div>
          </div>
          {children && <div className="w-full sm:w-auto">{children}</div>}
        </div>
      </div>
    </div>
  );
}

/** Highlights, outcomes, theory/practical split, portfolio and syllabus PDF. */
export function CourseOverview({ course, syllabus }: { course: Course; syllabus?: CourseSyllabus }) {
  const split = course.methodologySplit;
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>What you will learn</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {syllabus?.tagline && <p className="text-sm text-slate-600 dark:text-slate-300">{syllabus.tagline}</p>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {(syllabus?.outcomes.length ? syllabus.outcomes : course.highlights).map((o, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden /> {o}
              </li>
            ))}
          </ul>
          {syllabus && syllabus.portfolio.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Portfolio you take home</p>
              <ul className="space-y-1.5">
                {syllabus.portfolio.map((p) => (
                  <li key={p.title} className="text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">{p.title}</span>
                    <span className="text-slate-500"> — {p.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <TrainersRow course={course} />
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Course format</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {/* Admin decides whether the split is shown (Course form → Delivery split). */}
          {course.showSplitOnPage !== false && (
          <div>
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden>
              <div className="bg-teal-600" style={{ width: `${split.theory}%` }} />
              <div className="bg-amber-500" style={{ width: `${split.practical}%` }} />
              <div className="bg-cyan-500" style={{ width: `${split.live}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-slate-600 dark:text-slate-300">
              <span>Theory {split.theory}%</span>
              <span>Practical {split.practical}%</span>
              {split.live > 0 && <span>Live {split.live}%</span>}
            </div>
          </div>
          )}
          {syllabus && (
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Total days" value={syllabus.totalDays} />
              <Stat label="Theory days" value={syllabus.theoryDays} />
              <Stat label="Practical days" value={syllabus.practicalDays} />
              {syllabus.supportDays > 0 && <Stat label="Support days" value={syllabus.supportDays} />}
            </dl>
          )}
          {syllabus?.eligibilityNote && (
            <p className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden /> {syllabus.eligibilityNote}
            </p>
          )}
          {syllabus?.syllabusPdfUrl && safeUrl(syllabus.syllabusPdfUrl, { allowRelative: true }) && (
            <a
              href={safeUrl(syllabus.syllabusPdfUrl, { allowRelative: true })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded font-semibold text-teal-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:text-teal-300"
            >
              <Download className="h-3.5 w-3.5" aria-hidden /> Download official syllabus (PDF)
            </a>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="text-base font-extrabold text-slate-900 dark:text-white">{value}</dd>
    </div>
  );
}

/** Day-by-day plan of one module (from the official syllabus). */
export function DayPlan({ syllabus, moduleId, currentDay }: { syllabus?: CourseSyllabus; moduleId: string; currentDay?: number | null }) {
  const days = syllabus?.days.filter((d) => d.moduleId === moduleId) ?? [];
  if (days.length === 0) return null;
  return (
    <details className="group rounded-xl border border-slate-200 text-xs dark:border-slate-800">
      <summary className="cursor-pointer select-none px-3 py-2 font-semibold text-slate-700 dark:text-slate-200">
        Day-by-day plan ({days.length} topics)
      </summary>
      <ol className="divide-y divide-slate-100 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {days.map((d) => {
          const isToday = currentDay != null && currentDay >= d.day && currentDay <= (d.dayEnd ?? d.day);
          return (
            <li key={d.day} className={cn("flex items-start gap-3 px-3 py-2", isToday && "bg-teal-50 dark:bg-teal-950/40")}>
              <span className="w-14 shrink-0 font-mono text-[11px] font-bold text-teal-700 dark:text-teal-300">
                Day {d.day}
                {d.dayEnd && d.dayEnd !== d.day ? `–${d.dayEnd}` : ""}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-slate-900 dark:text-white">{d.title}</span>
                <span className="block text-slate-500">{d.summary}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <Badge variant={d.kind === "practical" ? "warning" : d.kind === "support" ? "secondary" : "default"} className="text-[10px] capitalize">
                  {d.kind}
                </Badge>
                {d.label && <span className="text-[10px] font-semibold text-slate-500">{d.label}</span>}
                {isToday && <span className="text-[10px] font-bold text-teal-700">Today</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

/** Accessible tab strip (tabs are kept in the URL by the caller). */
export function TabStrip<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="-mx-1 overflow-x-auto" role="tablist" aria-label={label}>
      <div className="flex min-w-max gap-1 border-b border-slate-200 px-1 dark:border-slate-800">
        {tabs.map((t) => {
          const selected = t.value === value;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(t.value)}
              className={cn(
                "-mb-px border-b-2 px-3.5 py-2.5 text-sm font-semibold cursor-pointer",
                selected
                  ? "border-teal-600 text-teal-700 dark:text-teal-300"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              {t.label}
              {typeof t.count === "number" && <span className="ml-1.5 text-xs opacity-70">{t.count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
