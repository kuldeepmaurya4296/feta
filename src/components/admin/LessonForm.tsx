"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, FileText, HelpCircle, ListChecks, NotebookPen, Plus, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { ThumbnailField } from "@/components/admin/ThumbnailField";
import { parseDayRange } from "@/components/admin/ModuleForm";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { DEFAULT_PRACTICAL_DUE_DAYS, getCourseFormat, Lesson, LessonResource, LessonStepType, MethodologyTag, nextOrder } from "@/data";
import { cn, safeUrl } from "@/lib/utils";

const STEP_META: Record<LessonStepType, { label: string; icon: typeof Video; help: string }> = {
  prequiz: { label: "Pre-quiz", icon: HelpCircle, help: "One quick question before the lesson" },
  video: { label: "Video", icon: Video, help: "Recorded video or class recording" },
  pdf: { label: "PDF workbook", icon: FileText, help: "Notes or worksheet to download" },
  notes: { label: "Reading & resources", icon: NotebookPen, help: "Rich-text notes, templates, links" },
  practical: { label: "Practical task", icon: ListChecks, help: "Students submit a link for review" },
};
const DEFAULT_ORDER: LessonStepType[] = ["prequiz", "video", "pdf", "notes", "practical"];

type StepRow = { type: LessonStepType; on: boolean };

function initialForm(l: Lesson | null | undefined, moduleId: string, day: number, videoDefault: boolean) {
  const order = l?.stepOrder?.length ? [...l.stepOrder, ...DEFAULT_ORDER.filter((s) => !l.stepOrder!.includes(s))] : DEFAULT_ORDER;
  const has: Record<LessonStepType, boolean> = l
    ? {
        prequiz: Boolean(l.preQuiz?.question),
        video: Boolean(l.videoUrl?.trim()),
        pdf: Boolean(l.pdfUrl?.trim()),
        notes: Boolean(l.content?.trim() || l.resources.length),
        practical: Boolean(l.practicalPrompt?.trim()),
      }
    : { prequiz: false, video: videoDefault, pdf: false, notes: true, practical: false };
  return {
    moduleId: l?.moduleId ?? moduleId,
    title: l?.title ?? "",
    dayNumber: l?.dayNumber ?? day,
    methodologyTag: (l?.methodologyTag ?? "theory") as MethodologyTag,
    durationMinutes: l?.durationMinutes ?? 30,
    isFreePreview: Boolean(l?.isFreePreview),
    status: (l?.status ?? "published") as "draft" | "published",
    steps: order.map((type) => ({ type, on: has[type] })) as StepRow[],
    videoUrl: l?.videoUrl ?? "",
    thumbnailUrl: l?.thumbnailUrl ?? "",
    pdfUrl: l?.pdfUrl ?? "",
    pdfTitle: l?.pdfTitle && l.pdfTitle !== "Attached_Resource.pdf" ? l.pdfTitle : "",
    content: l?.content ?? "",
    resources: (l?.resources ?? []) as LessonResource[],
    practicalPrompt: l?.practicalPrompt ?? "",
    practicalDueDays: l?.practicalDueDays !== undefined ? String(l.practicalDueDays) : "",
    quizQuestion: l?.preQuiz?.question ?? "",
    quizOptions: l?.preQuiz?.options?.length ? [...l.preQuiz.options] : ["", ""],
    quizCorrect: l?.preQuiz?.correctIndex ?? 0,
  };
}
type Form = ReturnType<typeof initialForm>;

/**
 * Add / edit a lesson. Steps builder sets which parts the lesson has and in what
 * order (stepOrder); each step shows only its own fields.
 */
export function LessonForm({
  open,
  onOpenChange,
  courseId,
  lesson,
  defaultModuleId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  courseId: string;
  lesson?: Lesson | null;
  defaultModuleId?: string;
}) {
  const { courses, modules, lessons } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();
  const course = courses.find((c) => c._id === courseId);
  const courseModules = modules.filter((m) => m.courseId === courseId).sort((a, b) => a.order - b.order);
  const videoDefault = course ? getCourseFormat(course) !== "offline" : true;

  const nextDayFor = (moduleId: string) => {
    const mod = courseModules.find((m) => m._id === moduleId);
    const used = lessons.filter((l) => l.moduleId === moduleId).map((l) => l.dayNumber);
    const start = mod ? parseDayRange(mod.dayRange).start : 1;
    return used.length ? Math.max(...used) + 1 : start;
  };

  const [tab, setTab] = useState<"basics" | "content">("basics");
  const [form, setForm] = useState<Form>(() =>
    initialForm(lesson, defaultModuleId ?? courseModules[0]?._id ?? "", 1, videoDefault)
  );
  const [prevKey, setPrevKey] = useState<string | null>(null);
  // The lesson being edited; "Save & add next day" switches the form to a new lesson.
  const [editingId, setEditingId] = useState<string | null>(null);
  const key = open ? lesson?._id ?? `new_${defaultModuleId ?? ""}` : null;
  if (key !== prevKey) {
    setPrevKey(key);
    setEditingId(lesson?._id ?? null);
    if (key) {
      const modId = lesson?.moduleId ?? defaultModuleId ?? courseModules[0]?._id ?? "";
      setForm(initialForm(lesson, modId, nextDayFor(modId), videoDefault));
      setTab("basics");
    }
  }

  const editing = editingId ? lessons.find((l) => l._id === editingId) : undefined;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const mod = courseModules.find((m) => m._id === form.moduleId);
  const range = mod ? parseDayRange(mod.dayRange) : { start: 1, end: 999 };
  const sameDay = lessons.filter(
    (l) => l.moduleId === form.moduleId && l.dayNumber === form.dayNumber && l._id !== editing?._id
  );
  const on = (t: LessonStepType) => form.steps.some((s) => s.type === t && s.on);

  const moveStep = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= form.steps.length) return;
    const next = [...form.steps];
    [next[i], next[j]] = [next[j], next[i]];
    set("steps", next);
  };

  const validate = (): string | null => {
    if (!form.moduleId) return "Add a module first.";
    if (!form.title.trim()) return "Add a lesson title.";
    if (form.dayNumber < range.start || form.dayNumber > range.end)
      return `Day must be within the module (${mod?.dayRange}).`;
    if (!form.steps.some((s) => s.on)) return "Turn on at least one step.";
    if (on("video")) {
      if (!form.videoUrl.trim()) return "Add the video link, or turn the video step off.";
      if (!safeUrl(form.videoUrl, { allowBlob: true, allowRelative: true })) return "Enter a valid http(s) video URL.";
    }
    if (on("pdf")) {
      if (!form.pdfUrl.trim()) return "Add the PDF, or turn the PDF step off.";
      if (!safeUrl(form.pdfUrl, { allowBlob: true, allowRelative: true })) return "Enter a valid http(s) PDF URL.";
    }
    if (on("practical") && !form.practicalPrompt.trim()) return "Write the practical task, or turn it off.";
    if (on("practical") && form.practicalDueDays !== "" && !(Number.isInteger(Number(form.practicalDueDays)) && Number(form.practicalDueDays) >= 0 && Number(form.practicalDueDays) <= 60))
      return "Days to submit must be a whole number from 0 to 60.";
    if (on("prequiz")) {
      const opts = form.quizOptions.map((o) => o.trim());
      if (!form.quizQuestion.trim()) return "Write the pre-quiz question.";
      if (opts.filter(Boolean).length < 2 || opts.some((o) => !o)) return "Fill every pre-quiz option (at least 2).";
    }
    if (form.resources.some((r) => !r.label.trim() || !r.url.trim())) return "Each resource needs a label and a link.";
    if (form.resources.some((r) => !safeUrl(r.url, { allowBlob: true, allowRelative: true }))) return "Each resource link must be a valid http(s) or / path.";
    return null;
  };

  const save = async (addNext: boolean) => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    const payload = {
      moduleId: form.moduleId,
      dayNumber: Number(form.dayNumber),
      title: form.title.trim(),
      methodologyTag: form.methodologyTag,
      durationMinutes: Number(form.durationMinutes) || 0,
      isFreePreview: form.isFreePreview,
      status: form.status,
      stepOrder: form.steps.filter((s) => s.on).map((s) => s.type),
      videoUrl: on("video") ? form.videoUrl.trim() : "",
      thumbnailUrl: on("video") && form.thumbnailUrl ? form.thumbnailUrl : undefined,
      pdfUrl: on("pdf") ? form.pdfUrl.trim() : undefined,
      pdfTitle: on("pdf") ? form.pdfTitle.trim() || `${form.title.trim()} – workbook` : undefined,
      content: on("notes") ? form.content.trim() : "",
      resources: on("notes") ? form.resources.map((r) => ({ ...r, label: r.label.trim(), url: r.url.trim() })) : [],
      practicalPrompt: on("practical") ? form.practicalPrompt.trim() : undefined,
      practicalDueDays: on("practical") && form.practicalDueDays !== "" ? Number(form.practicalDueDays) : undefined,
      preQuiz: on("prequiz")
        ? {
            question: form.quizQuestion.trim(),
            options: form.quizOptions.map((o) => o.trim()),
            correctIndex: Math.min(form.quizCorrect, form.quizOptions.length - 1),
          }
        : undefined,
    };
    if (editing) {
      // Moving to another module puts the lesson at the end of it.
      const moved = editing.moduleId !== form.moduleId;
      const res = await perform(
        () =>
          catalogue.updateLesson(editing._id, {
            ...payload,
            ...(moved ? { order: nextOrder(lessons.filter((l) => l.moduleId === form.moduleId)) } : {}),
          }),
        "Lesson saved"
      );
      if (!res.ok) return;
    } else {
      const res = await perform(
        () => catalogue.addLesson({ ...payload, courseId, order: nextOrder(lessons.filter((l) => l.moduleId === form.moduleId)) }),
        `Lesson added${form.status === "draft" ? " as a draft" : ""}`
      );
      if (!res.ok) return;
    }
    if (addNext) {
      const next = initialForm(null, form.moduleId, Math.min(range.end, Number(form.dayNumber) + 1), videoDefault);
      setForm({ ...next, methodologyTag: form.methodologyTag, steps: form.steps.map((s) => ({ ...s })) });
      setTab("basics");
      setEditingId(null);
    } else onOpenChange(false);
  };

  const label = "text-xs font-semibold";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit lesson" : `Add a lesson to ${course?.title ?? "course"}`}</DialogTitle>
          <DialogDescription>Draft lessons stay hidden from students until you publish them.</DialogDescription>
        </DialogHeader>

        <div className="mb-3 flex gap-1 border-b border-slate-200 dark:border-slate-800" role="tablist">
          {(
            [
              ["basics", "1. Basics & steps"],
              ["content", "2. Step content"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                "border-b-2 px-3 py-2 text-sm font-semibold cursor-pointer",
                tab === k ? "border-teal-600 text-teal-700 dark:text-teal-300" : "border-transparent text-slate-500"
              )}
            >
              {l}
            </button>
          ))}
        </div>

        {tab === "basics" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="lf-mod">
                  Module
                </label>
                <Select
                  id="lf-mod"
                  value={form.moduleId}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      moduleId: e.target.value,
                      dayNumber: editing ? f.dayNumber : nextDayFor(e.target.value),
                    }))
                  }
                >
                  {courseModules.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.title} ({m.dayRange})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className={label} htmlFor="lf-title">
                  Lesson title *
                </label>
                <Input
                  id="lf-title"
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. Writing a product title"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className={label} htmlFor="lf-day">
                  Day ({range.start}–{range.end})
                </label>
                <Input
                  id="lf-day"
                  type="number"
                  min={range.start}
                  max={range.end}
                  value={form.dayNumber}
                  onChange={(e) => set("dayNumber", Number(e.target.value))}
                />
              </div>
              <div>
                <label className={label} htmlFor="lf-type">
                  Type
                </label>
                <Select
                  id="lf-type"
                  value={form.methodologyTag}
                  onChange={(e) => set("methodologyTag", e.target.value as MethodologyTag)}
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                  <option value="live">Live / guest</option>
                </Select>
              </div>
              <div>
                <label className={label} htmlFor="lf-min">
                  Minutes
                </label>
                <Input
                  id="lf-min"
                  type="number"
                  min={0}
                  value={form.durationMinutes}
                  onChange={(e) => set("durationMinutes", Number(e.target.value))}
                />
              </div>
              <div>
                <label className={label} htmlFor="lf-status">
                  Status
                </label>
                <Select
                  id="lf-status"
                  value={form.status}
                  onChange={(e) => set("status", e.target.value as "draft" | "published")}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </Select>
              </div>
            </div>
            {sameDay.length > 0 && (
              <p className="text-[11px] font-semibold text-amber-600">
                Day {form.dayNumber} already has: {sameDay.map((l) => l.title).join(", ")}
              </p>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFreePreview}
                onChange={(e) => set("isFreePreview", e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              Free preview on the public course page
            </label>

            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="mb-2 text-xs font-bold">Lesson steps (students go through them in this order)</p>
              <ul className="space-y-1.5">
                {form.steps.map((s, i) => {
                  const meta = STEP_META[s.type];
                  return (
                    <li
                      key={s.type}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-2.5 py-1.5",
                        s.on ? "border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/30" : "border-slate-200 dark:border-slate-800"
                      )}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Use ${meta.label}`}
                        checked={s.on}
                        onChange={(e) =>
                          set(
                            "steps",
                            form.steps.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x))
                          )
                        }
                        className="h-4 w-4 rounded accent-teal-600"
                      />
                      <meta.icon className="h-4 w-4 text-teal-600" aria-hidden />
                      <span className="flex-1 text-xs">
                        <span className="font-semibold">{meta.label}</span>
                        <span className="text-slate-500"> · {meta.help}</span>
                      </span>
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => moveStep(i, -1)} aria-label="Move up">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={i === form.steps.length - 1}
                        onClick={() => moveStep(i, 1)}
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {tab === "content" && (
          <div className="space-y-4">
            {!form.steps.some((s) => s.on) && <p className="text-sm text-slate-500">Turn on at least one step first.</p>}
            {form.steps
              .filter((s) => s.on)
              .map(({ type }) => (
                <section key={type} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="flex items-center gap-1.5 text-xs font-bold">
                    {(() => {
                      const Icon = STEP_META[type].icon;
                      return <Icon className="h-4 w-4 text-teal-600" />;
                    })()}
                    {STEP_META[type].label}
                  </p>
                  {type === "video" && (
                    <>
                      <MediaUploader kind="video" label="Video (YouTube, Vimeo, Drive or upload)" value={form.videoUrl} onChange={(u) => set("videoUrl", u)} />
                      <ThumbnailField label="Video poster" value={form.thumbnailUrl} onChange={(u) => set("thumbnailUrl", u)} title={form.title} />
                    </>
                  )}
                  {type === "pdf" && (
                    <>
                      <Input
                        aria-label="PDF title"
                        value={form.pdfTitle}
                        onChange={(e) => set("pdfTitle", e.target.value)}
                        placeholder="Title students see, e.g. Day 5 – Listing checklist"
                      />
                      <MediaUploader kind="pdf" label="PDF file" value={form.pdfUrl} onChange={(u) => set("pdfUrl", u)} />
                    </>
                  )}
                  {type === "notes" && (
                    <>
                      <RichTextEditor value={form.content} onChange={(html) => set("content", html)} />
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs font-semibold">Resources</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => set("resources", [...form.resources, { label: "", url: "", type: "link" }])}
                        >
                          <Plus className="h-3.5 w-3.5" /> Add resource
                        </Button>
                      </div>
                      {form.resources.map((r, i) => (
                        <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_100px_auto]">
                          <Input
                            aria-label="Resource label"
                            placeholder="Label"
                            value={r.label}
                            onChange={(e) =>
                              set("resources", form.resources.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
                            }
                          />
                          <Input
                            aria-label="Resource link"
                            placeholder="https://…"
                            value={r.url}
                            onChange={(e) =>
                              set("resources", form.resources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))
                            }
                          />
                          <Select
                            aria-label="Resource type"
                            value={r.type}
                            onChange={(e) =>
                              set(
                                "resources",
                                form.resources.map((x, j) => (j === i ? { ...x, type: e.target.value as LessonResource["type"] } : x))
                              )
                            }
                          >
                            <option value="link">Link</option>
                            <option value="pdf">PDF</option>
                            <option value="template">Template</option>
                            <option value="sheet">Sheet</option>
                          </Select>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Remove resource"
                            onClick={() => set("resources", form.resources.filter((_, j) => j !== i))}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      ))}
                    </>
                  )}
                  {type === "practical" && (
                    <>
                      <Textarea
                        aria-label="Practical task"
                        rows={3}
                        value={form.practicalPrompt}
                        onChange={(e) => set("practicalPrompt", e.target.value)}
                        placeholder="e.g. Make a Canva infographic for your product and submit the share link."
                      />
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label htmlFor="lf-due-days" className="font-semibold">Days to submit after the class day</label>
                        <Input
                          id="lf-due-days"
                          type="number"
                          min={0}
                          max={60}
                          className="h-8 w-20"
                          placeholder={String(DEFAULT_PRACTICAL_DUE_DAYS)}
                          value={form.practicalDueDays}
                          onChange={(e) => set("practicalDueDays", e.target.value)}
                        />
                        <span className="text-slate-500">Empty = {DEFAULT_PRACTICAL_DUE_DAYS} days. Later work is marked late.</span>
                      </div>
                    </>
                  )}
                  {type === "prequiz" && (
                    <>
                      <Input
                        aria-label="Pre-quiz question"
                        value={form.quizQuestion}
                        onChange={(e) => set("quizQuestion", e.target.value)}
                        placeholder="Question"
                      />
                      <div className="space-y-1.5" role="radiogroup" aria-label="Correct option">
                        {form.quizOptions.map((o, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="lf-correct"
                              aria-label={`Option ${i + 1} is correct`}
                              checked={form.quizCorrect === i}
                              onChange={() => set("quizCorrect", i)}
                              className="h-4 w-4 accent-teal-600"
                            />
                            <Input
                              aria-label={`Option ${i + 1}`}
                              value={o}
                              placeholder={`Option ${String.fromCharCode(65 + i)}`}
                              onChange={(e) =>
                                set("quizOptions", form.quizOptions.map((x, j) => (j === i ? e.target.value : x)))
                              }
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={form.quizOptions.length <= 2}
                              aria-label="Remove option"
                              onClick={() => {
                                set("quizOptions", form.quizOptions.filter((_, j) => j !== i));
                                if (form.quizCorrect >= i && form.quizCorrect > 0) set("quizCorrect", form.quizCorrect - 1);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                      {form.quizOptions.length < 5 && (
                        <Button type="button" size="sm" variant="ghost" onClick={() => set("quizOptions", [...form.quizOptions, ""])}>
                          <Plus className="h-3.5 w-3.5" /> Add option
                        </Button>
                      )}
                      <p className="text-[11px] text-slate-500">Pick the correct answer with the round button.</p>
                    </>
                  )}
                </section>
              ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {tab === "basics" ? (
            <Button type="button" variant="ghost" onClick={() => setTab("content")}>
              Next: step content
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={() => setTab("basics")}>
              Back
            </Button>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => save(true)}>
              Save &amp; add next day
            </Button>
            <Button type="button" disabled={pending} onClick={() => save(false)}>
              <Check className="h-4 w-4" /> Save lesson
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
