"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { CourseCard } from "@/components/shared/CourseCard";
import { AvatarStack } from "@/components/shared/Avatar";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { LevelManager } from "@/components/admin/LevelManager";
import { FacultyPicker } from "@/components/admin/FacultyPicker";
import { SplitSliders, Split, normaliseSplit } from "@/components/admin/SplitSliders";
import { ThumbnailField } from "@/components/admin/ThumbnailField";
import { useLMS } from "@/context/LMSContext";
import { Course, CourseDeliveryMode, CourseFormat, CourseProgressionMode, getCourseFormat } from "@/data";
import { levelNames } from "@/lib/courseFilters";
import { cn, formatINR } from "@/lib/utils";

const STEPS = ["Basics", "Category & team", "Format & price", "Delivery & media", "Outcomes & publish"] as const;

const GRADIENT: Record<CourseFormat, string> = {
  offline: "from-teal-500 via-emerald-600 to-slate-900",
  live: "from-orange-500 via-rose-600 to-slate-900",
  recorded: "from-cyan-500 via-teal-600 to-slate-900",
};

const list = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function initialForm(c: Course | null | undefined, defaults: { categoryId: string; level: string }) {
  return {
    title: c?.title ?? "",
    subtitle: c?.subtitle ?? "",
    language: c?.language ?? "Hindi + English",
    audienceText: (c?.targetAudience ?? []).join(", "),
    prerequisitesText: (c?.prerequisites ?? []).join(", "),
    categoryId: c?.categoryId ?? defaults.categoryId,
    level: c?.level ?? defaults.level,
    facultyIds: c?.facultyIds ?? [],
    tagsText: (c?.tags ?? []).join(", "),
    format: (c ? getCourseFormat(c) : "offline") as CourseFormat,
    durationDays: c?.durationDays ?? (c ? Number.parseInt(c.duration, 10) || 30 : 30),
    duration: c?.duration ?? "30 Days",
    progressionMode: (c?.progressionMode ?? "sequential") as CourseProgressionMode,
    maxSeats: c?.maxSeats ?? 0,
    price: c?.price ?? 9999,
    offerPrice: c?.offerPrice ?? 6999,
    split: (c?.methodologySplit ?? { theory: 30, practical: 40, live: 30 }) as Split,
    showSplitOnPage: c?.showSplitOnPage ?? true,
    thumbnailUrl: c?.thumbnailUrl ?? "",
    badgeText: c?.badgeText ?? "New Program",
    highlights: c?.highlights?.length ? c.highlights : ["Day-by-day practical training", "Certificate on completion"],
    certificateEnabled: c?.certificateEnabled ?? true,
    isFlagship: c?.isFlagship ?? false,
    published: c?.published ?? false,
  };
}

type Form = ReturnType<typeof initialForm>;

/** Create / edit a course in five short steps, with a live card preview. */
export function CourseForm({
  open,
  onOpenChange,
  course,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  course?: Course | null;
  onSaved?: (c: Course) => void;
}) {
  const { categories, levels, modules, lessons, syllabi, faculty, addCourse, updateCourse } = useLMS();
  const sortedCats = [...categories].sort((a, b) => a.order - b.order);
  const levelList = levelNames(levels);
  const defaults = { categoryId: sortedCats[0]?._id ?? "", level: levelList[0] ?? "Beginner" };

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(() => initialForm(course, defaults));
  const [catOpen, setCatOpen] = useState(false);
  const [levelOpen, setLevelOpen] = useState(false);
  const [prevKey, setPrevKey] = useState<string | null>(null);

  const key = open ? course?._id ?? "new" : null;
  if (key !== prevKey) {
    setPrevKey(key);
    if (key) {
      setForm(initialForm(course, defaults));
      setStep(0);
    }
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const syllabus = course ? syllabi.find((s) => s.courseId === course._id) : undefined;
  const courseModules = course ? modules.filter((m) => m.courseId === course._id) : [];
  const courseLessons = course ? lessons.filter((l) => l.courseId === course._id) : [];
  const split = normaliseSplit(form.split, form.format);
  const splitTotal = split.theory + split.practical + split.live;
  const discount = form.price > 0 ? Math.round(((form.price - form.offerPrice) / form.price) * 100) : 0;

  const stepError = (i: number): string | null => {
    if (i === 0) {
      if (!form.title.trim()) return "Add a course title.";
      if (form.title.length > 80) return "Keep the title under 80 characters.";
      if (!form.subtitle.trim()) return "Add a short description.";
    }
    if (i === 1 && !form.categoryId) return "Choose a category.";
    if (i === 2) {
      if (!(form.durationDays > 0)) return "Duration must be at least 1 day.";
      if (form.offerPrice < 0 || form.price < 0) return "Prices can't be negative.";
      if (form.offerPrice > form.price) return "Offer price can't be more than the MRP.";
    }
    if (i === 3 && splitTotal !== 100) return "Delivery split must add up to 100%.";
    return null;
  };

  const checklist = [
    { label: "Thumbnail added", ok: Boolean(form.thumbnailUrl) },
    { label: "At least one trainer", ok: form.facultyIds.length > 0 },
    { label: "Price set", ok: form.offerPrice > 0 },
    { label: "At least one module", ok: courseModules.length > 0 },
    { label: "At least one lesson", ok: courseLessons.length > 0 },
  ];

  const goTo = (i: number) => {
    for (let s = 0; s < i; s++) {
      const err = stepError(s);
      if (err) {
        setStep(s);
        return toast.error(err);
      }
    }
    setStep(i);
  };

  const save = () => {
    for (let s = 0; s < STEPS.length; s++) {
      const err = stepError(s);
      if (err) {
        setStep(s);
        return toast.error(err);
      }
    }
    const cat = categories.find((c) => c._id === form.categoryId);
    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      category: cat?.name ?? course?.category ?? "",
      categoryId: cat?._id,
      format: form.format,
      tags: list(form.tagsText),
      durationDays: Number(form.durationDays) || undefined,
      // Recorded and live are both delivered online.
      deliveryMode: (form.format === "offline" ? "offline" : "online") as CourseDeliveryMode,
      progressionMode: form.progressionMode,
      duration: form.duration || `${form.durationDays} Days`,
      level: form.level,
      price: Number(form.price),
      offerPrice: Number(form.offerPrice),
      thumbnailUrl: form.thumbnailUrl || undefined,
      thumbnailGradient: course?.thumbnailGradient ?? GRADIENT[form.format],
      badgeText: form.badgeText || (form.format === "offline" ? "Classroom" : "Online Track"),
      facultyIds: form.facultyIds,
      language: form.language || undefined,
      targetAudience: list(form.audienceText),
      prerequisites: list(form.prerequisitesText),
      maxSeats: form.format === "recorded" ? undefined : Number(form.maxSeats) || undefined,
      certificateEnabled: form.certificateEnabled,
      isFlagship: form.isFlagship,
      showSplitOnPage: form.showSplitOnPage,
      published: form.published,
      highlights: form.highlights.map((h) => h.trim()).filter(Boolean),
      methodologySplit: split,
    };
    if (course) {
      updateCourse(course._id, payload);
      toast.success(`Saved "${payload.title}"`);
      onSaved?.({ ...course, ...payload });
    } else {
      const created = addCourse(payload);
      toast.success(`Course "${created.title}" created${payload.published ? "" : " as a draft"}`);
      onSaved?.(created);
    }
    onOpenChange(false);
  };

  const preview: Course = {
    ...(course ?? ({} as Course)),
    _id: course?._id ?? "preview",
    slug: "",
    title: form.title || "Course title",
    subtitle: form.subtitle || "Short description shows here.",
    category: "",
    categoryId: form.categoryId,
    format: form.format,
    deliveryMode: form.format === "offline" ? "offline" : "online",
    progressionMode: form.progressionMode,
    duration: form.duration,
    level: form.level,
    price: form.price,
    offerPrice: form.offerPrice,
    thumbnailUrl: form.thumbnailUrl || undefined,
    thumbnailGradient: course?.thumbnailGradient ?? GRADIENT[form.format],
    badgeText: form.badgeText,
    published: form.published,
    highlights: form.highlights,
    methodologySplit: split,
    createdAt: course?.createdAt ?? "",
  };
  const trainers = faculty.filter((f) => form.facultyIds.includes(f._id));
  const label = "text-xs font-semibold";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{course ? `Edit ${course.title}` : "Create a course"}</DialogTitle>
            <DialogDescription>Save as a draft any time. Students only see published courses.</DialogDescription>
          </DialogHeader>

          <ol className="mb-4 grid grid-cols-2 gap-1.5 text-[11px] font-semibold sm:grid-cols-3 lg:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  className={cn(
                    "w-full truncate rounded-lg border px-2 py-1.5 text-left cursor-pointer",
                    i === step
                      ? "border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
                      : "border-slate-200 text-slate-500 dark:border-slate-800"
                  )}
                >
                  {i + 1}. {s}
                </button>
              </li>
            ))}
          </ol>

          <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
            <div className="min-w-0 space-y-4">
              {step === 0 && (
                <>
                  <div>
                    <div className="flex justify-between">
                      <label className={label} htmlFor="cf-title">
                        Course title *
                      </label>
                      <span className={cn("text-[11px]", form.title.length > 80 ? "text-rose-600" : "text-slate-400")}>
                        {form.title.length}/80
                      </span>
                    </div>
                    <Input
                      id="cf-title"
                      value={form.title}
                      onChange={(e) => set("title", e.target.value)}
                      placeholder="e.g. Amazon Business Launchpad"
                    />
                  </div>
                  <div>
                    <label className={label} htmlFor="cf-sub">
                      Short description *
                    </label>
                    <Textarea
                      id="cf-sub"
                      rows={3}
                      value={form.subtitle}
                      onChange={(e) => set("subtitle", e.target.value)}
                      placeholder="Outcomes, tools covered and who it suits."
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={label} htmlFor="cf-lang">
                        Teaching language
                      </label>
                      <Input id="cf-lang" value={form.language} onChange={(e) => set("language", e.target.value)} />
                    </div>
                    <div>
                      <label className={label} htmlFor="cf-aud">
                        Who it&apos;s for (comma separated)
                      </label>
                      <Input
                        id="cf-aud"
                        value={form.audienceText}
                        onChange={(e) => set("audienceText", e.target.value)}
                        placeholder="Students, Job seekers, Shop owners"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={label} htmlFor="cf-pre">
                        Prerequisites (comma separated)
                      </label>
                      <Input
                        id="cf-pre"
                        value={form.prerequisitesText}
                        onChange={(e) => set("prerequisitesText", e.target.value)}
                        placeholder="Basic computer use, a smartphone"
                      />
                    </div>
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <label className={label} htmlFor="cf-cat">
                          Category *
                        </label>
                        <button
                          type="button"
                          onClick={() => setCatOpen(true)}
                          className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                        >
                          Manage
                        </button>
                      </div>
                      <Select id="cf-cat" value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                        <option value="" disabled>
                          Choose a category
                        </option>
                        {sortedCats.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name}
                            {c.published ? "" : " (hidden)"}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <label className={label} htmlFor="cf-level">
                          Level
                        </label>
                        <button
                          type="button"
                          onClick={() => setLevelOpen(true)}
                          className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                        >
                          Manage
                        </button>
                      </div>
                      <Select id="cf-level" value={form.level} onChange={(e) => set("level", e.target.value)}>
                        {!levelList.includes(form.level) && <option value={form.level}>{form.level}</option>}
                        {levelList.map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div>
                    <label className={label}>Trainers</label>
                    <FacultyPicker
                      value={form.facultyIds}
                      onChange={(ids) => set("facultyIds", ids)}
                      categoryId={form.categoryId}
                    />
                  </div>
                  <div>
                    <label className={label} htmlFor="cf-tags">
                      Search tags (comma separated)
                    </label>
                    <Input
                      id="cf-tags"
                      value={form.tagsText}
                      onChange={(e) => set("tagsText", e.target.value)}
                      placeholder="Seller Central, PPC, Canva"
                    />
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div>
                    <label className={label}>Format</label>
                    <div className="mt-1 grid gap-2 sm:grid-cols-3">
                      {(
                        [
                          ["offline", "Offline classroom", "Batches at the centre, attendance marked by trainer"],
                          ["live", "Live online", "Online classes, attendance from watch time"],
                          ["recorded", "Recorded", "Self-paced videos, no attendance"],
                        ] as const
                      ).map(([v, t, d]) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={form.format === v}
                          onClick={() => set("format", v)}
                          className={cn(
                            "rounded-xl border p-3 text-left cursor-pointer",
                            form.format === v
                              ? "border-teal-600 bg-teal-50 dark:bg-teal-950/40"
                              : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                          )}
                        >
                          <p className="text-sm font-bold">{t}</p>
                          <p className="text-[11px] text-slate-500">{d}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className={label} htmlFor="cf-days">
                        Duration (days) *
                      </label>
                      <Input
                        id="cf-days"
                        type="number"
                        min={1}
                        value={form.durationDays}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            durationDays: Number(e.target.value),
                            duration: `${e.target.value} Days`,
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className={label} htmlFor="cf-dlabel">
                        Duration label (on cards)
                      </label>
                      <Input id="cf-dlabel" value={form.duration} onChange={(e) => set("duration", e.target.value)} />
                    </div>
                    <div>
                      <label className={label} htmlFor="cf-prog">
                        Lesson order
                      </label>
                      <Select
                        id="cf-prog"
                        value={form.progressionMode}
                        onChange={(e) => set("progressionMode", e.target.value as CourseProgressionMode)}
                      >
                        <option value="sequential">Step by step</option>
                        <option value="flexible">Any order</option>
                      </Select>
                    </div>
                    {form.format !== "recorded" && (
                      <div>
                        <label className={label} htmlFor="cf-seats">
                          Seats per batch (0 = no limit)
                        </label>
                        <Input
                          id="cf-seats"
                          type="number"
                          min={0}
                          value={form.maxSeats}
                          onChange={(e) => set("maxSeats", Math.max(0, Number(e.target.value)))}
                        />
                      </div>
                    )}
                  </div>
                  <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3 dark:bg-slate-800/40">
                    <div>
                      <label className={label} htmlFor="cf-mrp">
                        MRP (₹)
                      </label>
                      <Input
                        id="cf-mrp"
                        type="number"
                        min={0}
                        value={form.price}
                        onChange={(e) => set("price", Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className={label} htmlFor="cf-offer">
                        Offer price (₹)
                      </label>
                      <Input
                        id="cf-offer"
                        type="number"
                        min={0}
                        value={form.offerPrice}
                        onChange={(e) => set("offerPrice", Number(e.target.value))}
                      />
                    </div>
                    <div className="flex flex-col justify-end text-xs">
                      {form.offerPrice > form.price ? (
                        <p className="font-semibold text-rose-600">Offer price is above MRP</p>
                      ) : (
                        <p>
                          <span className="font-bold text-emerald-600">{discount}% off</span> · students pay{" "}
                          {formatINR(form.offerPrice)}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500">Prices include GST.</p>
                    </div>
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <SplitSliders
                    value={split}
                    onChange={(s) => set("split", s)}
                    format={form.format}
                    showOnPage={form.showSplitOnPage}
                    onShowOnPageChange={(v) => set("showSplitOnPage", v)}
                    syllabus={syllabus}
                  />
                  <ThumbnailField
                    label="Course thumbnail"
                    value={form.thumbnailUrl}
                    onChange={(url) => set("thumbnailUrl", url)}
                    gradient={preview.thumbnailGradient}
                    title={form.title}
                  />
                  <div>
                    <label className={label} htmlFor="cf-badge">
                      Badge label
                    </label>
                    <Input id="cf-badge" value={form.badgeText} onChange={(e) => set("badgeText", e.target.value)} />
                  </div>
                </>
              )}

              {step === 4 && (
                <>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className={label}>What students will get</label>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => set("highlights", [...form.highlights, ""])}
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {form.highlights.map((h, i) => (
                        <div key={i} className="flex gap-2">
                          <Input
                            aria-label={`Highlight ${i + 1}`}
                            value={h}
                            onChange={(e) =>
                              set(
                                "highlights",
                                form.highlights.map((x, j) => (j === i ? e.target.value : x))
                              )
                            }
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Remove highlight"
                            onClick={() => set("highlights", form.highlights.filter((_, j) => j !== i))}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.certificateEnabled}
                      onChange={(e) => set("certificateEnabled", e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-teal-600"
                    />
                    <span>
                      <span className="font-semibold">Certificate on completion</span>
                      <span className="block text-slate-500">
                        {form.format === "recorded"
                          ? "Students download it after finishing every lesson."
                          : "Admin issues it once attendance and fees are complete."}
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isFlagship}
                      onChange={(e) => set("isFlagship", e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-teal-600"
                    />
                    <span>
                      <span className="font-semibold">Flagship program</span>
                      <span className="block text-slate-500">
                        Shows the badge text on Explore and opens first on the home page roadmap.
                      </span>
                    </span>
                  </label>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="mb-2 text-xs font-bold">Before publishing</p>
                    <ul className="space-y-1 text-xs">
                      {checklist.map((c) => (
                        <li key={c.label} className={cn("flex items-center gap-1.5", c.ok ? "text-emerald-700" : "text-slate-500")}>
                          {c.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                          {c.label}
                        </li>
                      ))}
                    </ul>
                    {!course && (
                      <p className="mt-2 text-[11px] text-slate-500">Add modules and lessons after saving the course.</p>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.published}
                      onChange={(e) => set("published", e.target.checked)}
                      className="h-4 w-4 rounded accent-teal-600"
                    />
                    Publish to the website and student portal
                  </label>
                  {form.published && checklist.some((c) => !c.ok) && (
                    <p className="text-[11px] font-semibold text-amber-600">
                      Some checklist items are missing. Students will see an incomplete course.
                    </p>
                  )}
                </>
              )}
            </div>

            <aside className="hidden space-y-2 lg:block">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Card preview</p>
              <div className="pointer-events-none" inert>
                <CourseCard course={preview} categories={categories} href={course ? `/courses/${course._id}` : "/courses"} showPrice statusLabel={form.published ? undefined : "Draft"} />
              </div>
              {trainers.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <AvatarStack people={trainers} size="sm" />
                  <span className="truncate">{trainers.map((t) => t.name).join(", ")}</span>
                </div>
              )}
            </aside>
          </div>

          <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button type="button" variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={save}>
                <Check className="h-4 w-4" /> {course ? "Save" : form.published ? "Save" : "Save draft"}
              </Button>
              {step < STEPS.length - 1 && (
                <Button
                  type="button"
                  onClick={() => {
                    const err = stepError(step);
                    if (err) return toast.error(err);
                    setStep((s) => s + 1);
                  }}
                >
                  Next <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <CategoryManager open={catOpen} onOpenChange={setCatOpen} />
      <LevelManager open={levelOpen} onOpenChange={setLevelOpen} />
    </>
  );
}
