"use client";

import { useState } from "react";
import { BookOpenCheck } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { CourseModule, UnlockRule } from "@/data";

/** "Days 8 – 30" → { start: 8, end: 30 }. A single "Day 5" gives start = end = 5. */
export function parseDayRange(label: string): { start: number; end: number } {
  const nums = (label.match(/\d+/g) ?? []).map(Number);
  const start = nums[0] ?? 1;
  return { start, end: nums[1] ?? start };
}

export const dayRangeLabel = (start: number, end: number) => (start === end ? `Day ${start}` : `Days ${start} – ${end}`);

const RULE_HELP: Record<UnlockRule, string> = {
  open: "Students can open this module any time.",
  quiz_gated: "Opens after the student passes the previous module's quiz.",
  completion_gated: "Opens after every lesson of the previous module is done.",
  manual_locked: "Stays locked until an admin unlocks it for a student.",
};

/** Add / edit a module: day numbers instead of free text, overlap check, syllabus fill. */
export function ModuleForm({
  open,
  onOpenChange,
  courseId,
  module,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  courseId: string;
  module?: CourseModule | null;
}) {
  const { courses, modules, syllabi, addModule, updateModule } = useLMS();
  const course = courses.find((c) => c._id === courseId);
  const siblings = modules.filter((m) => m.courseId === courseId && m._id !== module?._id).sort((a, b) => a.order - b.order);
  const syllabus = syllabi.find((s) => s.courseId === courseId);
  const totalDays = course?.durationDays ?? syllabus?.totalDays;

  const blank = () => {
    const lastEnd = siblings.reduce((m, s) => Math.max(m, parseDayRange(s.dayRange).end), 0);
    return {
      title: "",
      description: "",
      start: lastEnd + 1,
      end: lastEnd + 7,
      unlockRule: "quiz_gated" as UnlockRule,
      passingScore: 70,
    };
  };
  const [form, setForm] = useState(blank);
  const [prevKey, setPrevKey] = useState<string | null>(null);
  const key = open ? module?._id ?? `new_${courseId}` : null;
  if (key !== prevKey) {
    setPrevKey(key);
    if (key) {
      if (module) {
        const r = parseDayRange(module.dayRange);
        setForm({
          title: module.title,
          description: module.description,
          start: r.start,
          end: r.end,
          unlockRule: module.unlockRule,
          passingScore: module.passingScore,
        });
      } else setForm(blank());
    }
  }

  const overlap = siblings.find((s) => {
    const r = parseDayRange(s.dayRange);
    return form.start <= r.end && form.end >= r.start;
  });
  const syllabusDays = syllabus?.days.filter((d) => d.day >= form.start && d.day <= form.end) ?? [];

  const fillFromSyllabus = () => {
    if (syllabusDays.length === 0) return toast.error("The syllabus has no days in this range.");
    setForm((f) => ({
      ...f,
      title: f.title || syllabusDays[0].title,
      description: syllabusDays.map((d) => `Day ${d.day}${d.dayEnd ? `–${d.dayEnd}` : ""}: ${d.title}`).join(" · "),
    }));
    toast.success(`Filled from ${syllabusDays.length} syllabus day(s)`);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error("Add a module title.");
    if (form.start < 1 || form.end < form.start) return toast.error("End day must be on or after the start day.");
    if (totalDays && form.end > totalDays) return toast.error(`This course has ${totalDays} days.`);
    if (overlap) return toast.error(`Days overlap with "${overlap.title}" (${overlap.dayRange}).`);
    const patch = {
      title: form.title.trim(),
      description: form.description.trim() || "Module topics and hands-on tasks.",
      dayRange: dayRangeLabel(form.start, form.end),
      unlockRule: form.unlockRule,
      passingScore: Number(form.passingScore) || 70,
    };
    if (module) {
      updateModule(module._id, patch);
      toast.success("Module updated");
    } else {
      const prev = siblings[siblings.length - 1];
      addModule({ ...patch, courseId, order: siblings.length + 1, prerequisiteModuleId: prev?._id });
      toast.success("Module added");
    }
    onOpenChange(false);
  };

  const label = "text-xs font-semibold";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{module ? "Edit module" : `Add a module to ${course?.title ?? "course"}`}</DialogTitle>
          <DialogDescription>
            {siblings.length > 0
              ? `Other modules: ${siblings.map((s) => s.dayRange).join(", ")}`
              : "This is the first module of the course."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="mf-start">
                Start day
              </label>
              <Input
                id="mf-start"
                type="number"
                min={1}
                value={form.start}
                onChange={(e) => setForm({ ...form, start: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={label} htmlFor="mf-end">
                End day {totalDays ? `(of ${totalDays})` : ""}
              </label>
              <Input
                id="mf-end"
                type="number"
                min={form.start}
                value={form.end}
                onChange={(e) => setForm({ ...form, end: Number(e.target.value) })}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Shown as <strong>{dayRangeLabel(form.start, form.end)}</strong>
            {overlap && <span className="ml-1 font-semibold text-rose-600">· overlaps {overlap.title}</span>}
          </p>
          {syllabus && (
            <Button type="button" size="sm" variant="mint" onClick={fillFromSyllabus}>
              <BookOpenCheck className="h-3.5 w-3.5" /> Fill from official syllabus ({syllabusDays.length} days)
            </Button>
          )}
          <div>
            <label className={label} htmlFor="mf-title">
              Module title *
            </label>
            <Input
              id="mf-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Amazon Ads & Scaling"
            />
          </div>
          <div>
            <label className={label} htmlFor="mf-desc">
              Description
            </label>
            <Textarea
              id="mf-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="mf-rule">
                Unlock rule
              </label>
              <Select
                id="mf-rule"
                value={form.unlockRule}
                onChange={(e) => setForm({ ...form, unlockRule: e.target.value as UnlockRule })}
              >
                <option value="open">Open</option>
                <option value="quiz_gated">After quiz pass</option>
                <option value="completion_gated">After previous module</option>
                <option value="manual_locked">Admin unlocks</option>
              </Select>
            </div>
            {form.unlockRule === "quiz_gated" && (
              <div>
                <label className={label} htmlFor="mf-pass">
                  Pass mark (%)
                </label>
                <Input
                  id="mf-pass"
                  type="number"
                  min={1}
                  max={100}
                  value={form.passingScore}
                  onChange={(e) => setForm({ ...form, passingScore: Number(e.target.value) })}
                />
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500">{RULE_HELP[form.unlockRule]}</p>
          <Button type="submit" className="w-full">
            {module ? "Save module" : "Add module"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
