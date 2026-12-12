"use client";

import { Calculator, Eye, EyeOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CourseFormat, CourseSyllabus } from "@/data";

export type Split = { theory: number; practical: number; live: number };
type Key = keyof Split;

const LABEL: Record<Key, string> = { theory: "Theory", practical: "Practical", live: "Live implementation" };
const BAR: Record<Key, string> = { theory: "bg-sky-500", practical: "bg-teal-600", live: "bg-orange-500" };

/**
 * Moves one share and spreads the difference over the other active shares so the
 * total stays 100. Recorded courses have no live share.
 */
function rebalance(split: Split, key: Key, value: number, keys: Key[]): Split {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const others = keys.filter((k) => k !== key);
  const rest = 100 - v;
  const otherTotal = others.reduce((s, k) => s + split[k], 0);
  const next: Split = { theory: 0, practical: 0, live: 0, [key]: v } as Split;
  let assigned = 0;
  others.forEach((k, i) => {
    const share =
      i === others.length - 1
        ? rest - assigned
        : Math.round(otherTotal > 0 ? (split[k] / otherTotal) * rest : rest / others.length);
    next[k] = share;
    assigned += share;
  });
  return next;
}

/** Shares for the format: recorded drops live and gives it to practical. */
export function normaliseSplit(split: Split, format: CourseFormat): Split {
  if (format !== "recorded" || split.live === 0) return split;
  return { theory: split.theory, practical: 100 - split.theory, live: 0 };
}

export function SplitSliders({
  value,
  onChange,
  format,
  showOnPage,
  onShowOnPageChange,
  syllabus,
}: {
  value: Split;
  onChange: (s: Split) => void;
  format: CourseFormat;
  showOnPage: boolean;
  onShowOnPageChange: (v: boolean) => void;
  syllabus?: CourseSyllabus;
}) {
  const keys: Key[] = format === "recorded" ? ["theory", "practical"] : ["theory", "practical", "live"];
  const total = keys.reduce((s, k) => s + value[k], 0);

  const fromSyllabus = () => {
    if (!syllabus) return;
    const days = syllabus.theoryDays + syllabus.practicalDays + syllabus.supportDays;
    if (!days) return;
    const theory = Math.round((syllabus.theoryDays / days) * 100);
    if (format === "recorded") return onChange({ theory, practical: 100 - theory, live: 0 });
    const practical = Math.round((syllabus.practicalDays / days) * 100);
    onChange({ theory, practical, live: 100 - theory - practical });
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold">Delivery split</p>
        <div className="flex items-center gap-2">
          {syllabus && (
            <Button type="button" size="sm" variant="ghost" onClick={fromSyllabus}>
              <Calculator className="h-3.5 w-3.5" /> From syllabus
            </Button>
          )}
          <Badge variant={showOnPage ? "success" : "secondary"}>{showOnPage ? "Shown publicly" : "Hidden"}</Badge>
        </div>
      </div>

      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
        {keys.map((k) => (
          <div key={k} className={BAR[k]} style={{ width: `${value[k]}%` }} />
        ))}
      </div>

      {keys.map((k) => (
        <div key={k} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[130px_1fr_64px] sm:gap-3">
          <label htmlFor={`split-${k}`} className="flex items-center gap-1.5 text-xs font-semibold">
            <span className={`h-2.5 w-2.5 rounded-full ${BAR[k]}`} aria-hidden /> {LABEL[k]}
          </label>
          <input
            id={`split-${k}`}
            type="range"
            min={0}
            max={100}
            value={value[k]}
            onChange={(e) => onChange(rebalance(value, k, Number(e.target.value), keys))}
            className="w-full accent-teal-600"
          />
          <span className="text-right text-sm font-bold tabular-nums">{value[k]}%</span>
        </div>
      ))}

      {format === "recorded" && (
        <p className="text-[11px] text-slate-500">Recorded courses have no live classes, so the live share is 0.</p>
      )}
      {total !== 100 && <p className="text-xs font-semibold text-rose-600">Shares add up to {total}%. They must total 100%.</p>}

      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
        <input
          type="checkbox"
          checked={showOnPage}
          onChange={(e) => onShowOnPageChange(e.target.checked)}
          className="h-4 w-4 rounded accent-teal-600"
        />
        {showOnPage ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        Show this split on the course page (public site and student portal)
      </label>
    </div>
  );
}
