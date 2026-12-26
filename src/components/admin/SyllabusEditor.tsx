"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { parseDayRange } from "@/components/admin/ModuleForm";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { Course, CourseSyllabus, CurriculumDay, CurriculumDayKind, formatDayRange } from "@/data";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<CurriculumDayKind, string> = { theory: "Theory", practical: "Practical", support: "Support" };
const KIND_VARIANT = { theory: "secondary", practical: "default", support: "warning" } as const;

/** "Days 3–5, 9" style list of the days nothing is planned for. */
function gapsLabel(days: CurriculumDay[], total: number): string {
  const covered = new Array(total + 1).fill(false);
  for (const d of days) for (let i = d.day; i <= Math.min(total, d.dayEnd ?? d.day); i++) covered[i] = true;
  const gaps: string[] = [];
  for (let i = 1; i <= total; i++) {
    if (covered[i]) continue;
    let j = i;
    while (j + 1 <= total && !covered[j + 1]) j++;
    gaps.push(i === j ? `${i}` : `${i}–${j}`);
    i = j;
  }
  return gaps.join(", ");
}

function overviewForm(s: CourseSyllabus | undefined) {
  return {
    tagline: s?.tagline ?? "",
    format: s?.format ?? "",
    syllabusPdfUrl: s?.syllabusPdfUrl ?? "",
    theoryDays: s?.theoryDays ?? 0,
    practicalDays: s?.practicalDays ?? 0,
    supportDays: s?.supportDays ?? 0,
    outcomesText: (s?.outcomes ?? []).join("\n"),
    portfolioText: (s?.portfolio ?? []).map((p) => (p.detail ? `${p.title} — ${p.detail}` : p.title)).join("\n"),
    eligibilityNote: s?.eligibilityNote ?? "",
  };
}

const blankDay = (day: number, moduleId: string) => ({
  day,
  dayEnd: day,
  moduleId,
  kind: "practical" as CurriculumDayKind,
  label: "",
  title: "",
  summary: "",
});

/** Courses → Syllabus: overview (outcomes, portfolio, PDF) and the day-by-day plan. */
export function SyllabusEditor({
  open,
  onOpenChange,
  course,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  course: Course;
}) {
  const { modules, getSyllabus } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();
  const syllabus = getSyllabus(course._id);
  const totalDays = course.durationDays ?? syllabus?.totalDays ?? 30;
  const days = syllabus?.days ?? [];
  const courseModules = modules.filter((m) => m.courseId === course._id).sort((a, b) => a.order - b.order);
  const moduleTitle = (id: string) => courseModules.find((m) => m._id === id)?.title ?? "No module";

  const [tab, setTab] = useState<"days" | "overview">("days");
  const [form, setForm] = useState(() => overviewForm(syllabus));
  // Day being edited: null = closed, 0 = new topic, otherwise the start day it had.
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [dayForm, setDayForm] = useState(() => blankDay(1, courseModules[0]?._id ?? ""));

  const [prevKey, setPrevKey] = useState<string | null>(null);
  const key = open ? course._id : null;
  if (key !== prevKey) {
    setPrevKey(key);
    if (key) {
      setForm(overviewForm(syllabus));
      setEditingDay(null);
      setTab("days");
    }
  }

  const nextFreeDay = () => {
    const covered = new Set<number>();
    for (const d of days) for (let i = d.day; i <= (d.dayEnd ?? d.day); i++) covered.add(i);
    for (let i = 1; i <= totalDays; i++) if (!covered.has(i)) return i;
    return totalDays;
  };
  const moduleForDay = (day: number) =>
    courseModules.find((m) => {
      const r = parseDayRange(m.dayRange);
      return day >= r.start && day <= r.end;
    })?._id ?? courseModules[0]?._id ?? "";

  const openNewDay = () => {
    const day = nextFreeDay();
    setDayForm(blankDay(day, moduleForDay(day)));
    setEditingDay(0);
  };
  const openEditDay = (d: CurriculumDay) => {
    setDayForm({
      day: d.day,
      dayEnd: d.dayEnd ?? d.day,
      moduleId: d.moduleId,
      kind: d.kind,
      label: d.label ?? "",
      title: d.title,
      summary: d.summary,
    });
    setEditingDay(d.day);
  };

  const saveDay = async () => {
    const start = Math.round(dayForm.day);
    const end = Math.max(start, Math.round(dayForm.dayEnd || start));
    if (!dayForm.title.trim()) return toast.error("Add a topic title.");
    if (!dayForm.moduleId) return toast.error("Pick the module this topic belongs to.");
    if (start < 1 || end > totalDays) return toast.error(`Days must be between 1 and ${totalDays}.`);
    const clash = days.find(
      (d) => d.day !== editingDay && start <= (d.dayEnd ?? d.day) && end >= d.day
    );
    if (clash) return toast.error(`${formatDayRange(clash)} already has "${clash.title}".`);
    const res = await perform(() => catalogue.saveCurriculumDay(
      course._id,
      {
        day: start,
        ...(end > start ? { dayEnd: end } : {}),
        moduleId: dayForm.moduleId,
        kind: dayForm.kind,
        ...(dayForm.label.trim() ? { label: dayForm.label.trim() } : {}),
        title: dayForm.title.trim(),
        summary: dayForm.summary.trim(),
      },
      editingDay || undefined
    ), editingDay ? "Topic updated" : "Topic added");
    if (res.ok) setEditingDay(null);
  };

  const saveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    await perform(() => catalogue.updateSyllabus(course._id, {
      tagline: form.tagline.trim(),
      format: form.format.trim(),
      syllabusPdfUrl: form.syllabusPdfUrl.trim(),
      theoryDays: Math.max(0, Number(form.theoryDays) || 0),
      practicalDays: Math.max(0, Number(form.practicalDays) || 0),
      supportDays: Math.max(0, Number(form.supportDays) || 0),
      outcomes: form.outcomesText.split("\n").map((l) => l.trim()).filter(Boolean),
      portfolio: form.portfolioText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [title, ...rest] = l.split(/\s+[—-]\s+/);
          return { title: title.trim(), detail: rest.join(" — ").trim() };
        }),
      eligibilityNote: form.eligibilityNote.trim(),
    }), "Syllabus saved");
  };

  const counted = days.reduce(
    (acc, d) => ({ ...acc, [d.kind]: acc[d.kind] + (d.dayEnd ?? d.day) - d.day + 1 }),
    { theory: 0, practical: 0, support: 0 } as Record<CurriculumDayKind, number>
  );
  const gaps = gapsLabel(days, totalDays);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Syllabus — {course.title}</DialogTitle>
          <DialogDescription>
            {totalDays}-day program (change the length in course details). The day plan drives “Day X of {totalDays}”,
            today&apos;s topic, attendance topics and the course page.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          {(["days", "overview"] as const).map((t) => (
            <Button key={t} size="sm" variant={tab === t ? "default" : "ghost"} onClick={() => setTab(t)}>
              {t === "days" ? `Day plan (${days.length})` : "Overview"}
            </Button>
          ))}
        </div>

        {tab === "days" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {counted.theory} theory · {counted.practical} practical · {counted.support} support days planned
                {gaps ? (
                  <span className="text-amber-600"> · No topic yet for day {gaps}</span>
                ) : (
                  <span className="text-emerald-600"> · Every day has a topic</span>
                )}
              </span>
              {editingDay === null && (
                <Button size="sm" onClick={openNewDay} disabled={courseModules.length === 0}>
                  <Plus className="h-3.5 w-3.5" /> Add topic
                </Button>
              )}
            </div>
            {courseModules.length === 0 && (
              <p className="text-xs text-amber-600">Add a module first; every topic belongs to a module.</p>
            )}

            {editingDay !== null && (
              <div className="grid gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:grid-cols-6 dark:border-teal-900 dark:bg-teal-950/30">
                <div>
                  <label className="text-xs font-semibold">From day</label>
                  <Input aria-label="From day"
                    type="number"
                    min={1}
                    max={totalDays}
                    value={dayForm.day}
                    onChange={(e) => {
                      const day = Number(e.target.value) || 1;
                      setDayForm({ ...dayForm, day, dayEnd: Math.max(day, dayForm.dayEnd) });
                    }}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold">To day</label>
                  <Input aria-label="To day"
                    type="number"
                    min={dayForm.day}
                    max={totalDays}
                    value={dayForm.dayEnd}
                    onChange={(e) => setDayForm({ ...dayForm, dayEnd: Number(e.target.value) || dayForm.day })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold">Module</label>
                  <Select aria-label="Module" value={dayForm.moduleId} onChange={(e) => setDayForm({ ...dayForm, moduleId: e.target.value })}>
                    {courseModules.map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.title} ({m.dayRange})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold">Type</label>
                  <Select aria-label="Type"
                    value={dayForm.kind}
                    onChange={(e) => setDayForm({ ...dayForm, kind: e.target.value as CurriculumDayKind })}
                  >
                    {(Object.keys(KIND_LABEL) as CurriculumDayKind[]).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABEL[k]}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold">Tag (optional)</label>
                  <Input aria-label="Tag (optional)"
                    value={dayForm.label}
                    onChange={(e) => setDayForm({ ...dayForm, label: e.target.value })}
                    placeholder="Assessment"
                  />
                </div>
                <div className="sm:col-span-6">
                  <label className="text-xs font-semibold">Topic title</label>
                  <Input aria-label="Topic title" value={dayForm.title} onChange={(e) => setDayForm({ ...dayForm, title: e.target.value })} />
                </div>
                <div className="sm:col-span-6">
                  <label className="text-xs font-semibold">What is covered</label>
                  <Textarea aria-label="What is covered"
                    rows={2}
                    value={dayForm.summary}
                    onChange={(e) => setDayForm({ ...dayForm, summary: e.target.value })}
                  />
                </div>
                <div className="flex justify-end gap-2 sm:col-span-6">
                  <Button size="sm" variant="ghost" onClick={() => setEditingDay(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" disabled={pending} onClick={saveDay}>
                    {editingDay ? "Save topic" : "Add topic"}
                  </Button>
                </div>
              </div>
            )}

            <div className="max-h-[50vh] space-y-1.5 overflow-y-auto pr-1">
              {days.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No topics planned yet.</p>}
              {days.map((d) => (
                <div
                  key={d.day}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800",
                    editingDay === d.day && "border-teal-400"
                  )}
                >
                  <span className="w-20 shrink-0 text-xs font-bold text-teal-700 dark:text-teal-300">{formatDayRange(d)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {d.title}{" "}
                      <Badge variant={KIND_VARIANT[d.kind]} className="ml-1 align-middle text-[10px]">
                        {KIND_LABEL[d.kind]}
                      </Badge>
                      {d.label && (
                        <Badge variant="outline" className="ml-1 align-middle text-[10px]">
                          {d.label}
                        </Badge>
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {moduleTitle(d.moduleId)}
                      {d.summary ? ` · ${d.summary}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Edit topic" onClick={() => openEditDay(d)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-rose-600"
                      aria-label="Delete topic"
                      disabled={pending}
                      onClick={async () => {
                        const res = await perform(() => catalogue.deleteCurriculumDay(course._id, d.day), "Topic removed");
                        if (res.ok && editingDay === d.day) setEditingDay(null);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={saveOverview} className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            <div>
              <label className="text-xs font-semibold">Tagline</label>
              <Input aria-label="Tagline" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Format label</label>
                <Input aria-label="Format label"
                  value={form.format}
                  onChange={(e) => setForm({ ...form, format: e.target.value })}
                  placeholder="Offline Classroom + Guided Practical"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Syllabus PDF link</label>
                <Input aria-label="Syllabus PDF link"
                  value={form.syllabusPdfUrl}
                  onChange={(e) => setForm({ ...form, syllabusPdfUrl: e.target.value })}
                  placeholder="/syllabus/my-course.pdf or https://…"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(["theoryDays", "practicalDays", "supportDays"] as const).map((k) => (
                <div key={k}>
                  <label className="text-xs font-semibold">
                    {k === "theoryDays" ? "Theory" : k === "practicalDays" ? "Practical" : "Support"} days
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })}
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
              onClick={() =>
                setForm({ ...form, theoryDays: counted.theory, practicalDays: counted.practical, supportDays: counted.support })
              }
            >
              Use counts from the day plan ({counted.theory} / {counted.practical} / {counted.support})
            </button>
            <div>
              <label className="text-xs font-semibold">Outcomes (one per line)</label>
              <Textarea aria-label="Outcomes (one per line)" rows={4} value={form.outcomesText} onChange={(e) => setForm({ ...form, outcomesText: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold">Portfolio items (one per line: Title — detail)</label>
              <Textarea aria-label="Portfolio items (one per line: Title — detail)"
                rows={4}
                value={form.portfolioText}
                onChange={(e) => setForm({ ...form, portfolioText: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Certificate eligibility note</label>
              <Textarea aria-label="Certificate eligibility note"
                rows={2}
                value={form.eligibilityNote}
                onChange={(e) => setForm({ ...form, eligibilityNote: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              Save overview
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
