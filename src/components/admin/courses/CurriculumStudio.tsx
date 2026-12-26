"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  HelpCircle,
  Layers,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ModuleForm } from "@/components/admin/ModuleForm";
import { LessonForm } from "@/components/admin/LessonForm";
import { QuizManagerDialog } from "@/components/admin/courses/QuizManagerDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { ok, type Result } from "@/lib/result";
import { useServices } from "@/services";
import { Course, CourseModule, Lesson, UnlockRule, nextOrder } from "@/data";
import { getLessonSteps, plural } from "@/lib/utils";

export function CurriculumStudio({
  course,
  canEdit,
  initialQuizModuleId = null,
}: {
  course: Course;
  canEdit: boolean;
  initialQuizModuleId?: string | null;
}) {
  const { modules, lessons, quizzes } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();

  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [moduleModal, setModuleModal] = useState(false);
  const [editingModule, setEditingModule] = useState<CourseModule | null>(null);
  const [lessonModal, setLessonModal] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [lessonModuleId, setLessonModuleId] = useState("");
  const [quizManagerModId, setQuizManagerModId] = useState<string | null>(initialQuizModuleId);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  const courseModules = modules
    .filter((m) => m.courseId === course._id)
    .sort((a, b) => a.order - b.order);

  const openCreateModule = () => {
    setEditingModule(null);
    setModuleModal(true);
  };
  const openEditModule = (m: CourseModule) => {
    setEditingModule(m);
    setModuleModal(true);
  };
  const openCreateLesson = (modId?: string) => {
    const targetModId = modId || courseModules[0]?._id || "";
    if (!targetModId) {
      toast.error("Please add a module first.");
      return;
    }
    setEditingLesson(null);
    setLessonModuleId(targetModId);
    setLessonModal(true);
  };
  const openEditLesson = (l: Lesson) => {
    setEditingLesson(l);
    setLessonModuleId(l.moduleId);
    setLessonModal(true);
  };

  /** Swaps two neighbours and renumbers the list, so equal or missing order numbers still move. */
  const move = <T extends { _id: string; order: number }>(
    list: T[],
    index: number,
    dir: -1 | 1,
    save: (id: string, patch: { order: number }) => Promise<Result<void>>
  ) => {
    const next = [...list];
    if (!next[index] || !next[index + dir]) return;
    [next[index], next[index + dir]] = [next[index + dir], next[index]];
    void perform(async () => {
      for (const [i, item] of next.entries()) {
        if (item.order === i + 1) continue;
        const res = await save(item._id, { order: i + 1 });
        if (!res.ok) return res;
      }
      return ok(undefined);
    });
  };
  const moveModule = (index: number, dir: -1 | 1) => move(courseModules, index, dir, catalogue.updateModule);
  const moveLesson = (list: Lesson[], index: number, dir: -1 | 1) => move(list, index, dir, catalogue.updateLesson);
  /** A copy of a lesson without its id and date, as a draft. */
  const copyOf = (l: Lesson, patch: Partial<Lesson>) => {
    const { _id, createdAt, ...rest } = l;
    void _id;
    void createdAt;
    return { ...rest, ...patch, status: "draft" as const };
  };
  const duplicateModule = (m: CourseModule) => {
    const modLessons = lessons
      .filter((l) => l.moduleId === m._id)
      .sort((a, b) => a.order - b.order);
    void perform(async () => {
      const created = await catalogue.addModule({
        courseId: m.courseId,
        title: `${m.title} (copy)`,
        dayRange: m.dayRange,
        description: m.description,
        order: nextOrder(courseModules),
        unlockRule: m.unlockRule,
      });
      if (!created.ok) return created;
      for (const [i, l] of modLessons.entries()) {
        const res = await catalogue.addLesson(copyOf(l, { moduleId: created.data._id, order: i + 1 }));
        if (!res.ok) return res;
      }
      return ok(undefined);
    }, `Module copied with ${modLessons.length} draft lesson(s)`);
  };
  const duplicateLesson = (l: Lesson, siblings: Lesson[]) =>
    perform(
      () => catalogue.addLesson(copyOf(l, { title: `${l.title} (copy)`, order: nextOrder(siblings) })),
      "Lesson copied as a draft"
    );

  const allExpanded =
    courseModules.length > 0 &&
    courseModules.every((m, idx) => expandedModules[m._id] ?? idx === 0);

  return (
    <>
      <Card>
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={openCreateModule}>
                  <Layers className="h-3.5 w-3.5" /> + Add Module
                </Button>
                <Button size="sm" variant="outline" onClick={() => openCreateLesson()}>
                  <Video className="h-3.5 w-3.5 text-teal-600" /> + Add Lesson
                </Button>
              </div>
            ) : (
              <Badge variant="secondary">Read-only · only FETA Admin edits curriculum</Badge>
            )}
            {courseModules.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const next: Record<string, boolean> = { ...expandedModules };
                  courseModules.forEach((m) => {
                    next[m._id] = !allExpanded;
                  });
                  setExpandedModules(next);
                }}
              >
                {allExpanded ? "Collapse All" : "Expand All"}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-4">
          {courseModules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800">
              No modules yet. Click <strong>+ Add Module</strong> above to start.
            </div>
          ) : (
            courseModules.map((mod, modIdx) => {
              const modLessons = lessons
                .filter((l) => l.moduleId === mod._id)
                .sort((a, b) => a.order - b.order);
              const qCount = quizzes.find((q) => q.moduleId === mod._id)?.questions.length || 0;
              const isExpanded = expandedModules[mod._id] ?? modIdx === 0;

              return (
                <div
                  key={mod._id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  {/* Spacious two-part module header so title never squishes */}
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedModules((prev) => ({
                          ...prev,
                          [mod._id]: !isExpanded,
                        }))
                      }
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <span className="mt-0.5 rounded-md p-1 text-slate-500 group-hover:bg-slate-200/70 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:bg-slate-800">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                          {mod.title}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                            {mod.dayRange}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {plural(modLessons.length, "Lesson")} · {qCount} Quiz Qs
                          </span>
                        </div>
                      </div>
                    </button>

                    {canEdit ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={modIdx === 0}
                          onClick={() => moveModule(modIdx, -1)}
                          aria-label={`Move ${mod.title} up`}
                          className="rounded-lg p-2 sm:p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={modIdx === courseModules.length - 1}
                          onClick={() => moveModule(modIdx, 1)}
                          aria-label={`Move ${mod.title} down`}
                          className="rounded-lg p-2 sm:p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {mod.unlockRule === "open" ? (
                          <Unlock className="h-4 w-4 text-emerald-600" aria-hidden />
                        ) : (
                          <Lock className="h-4 w-4 text-amber-500" aria-hidden />
                        )}
                        <Select
                          aria-label={`Unlock rule for ${mod.title}`}
                          value={mod.unlockRule}
                          disabled={pending}
                          onChange={(e) => {
                            const rule = e.target.value as UnlockRule;
                            void perform(() => catalogue.updateModuleRule(mod._id, rule), `Updated unlock rule for ${mod.title}`);
                          }}
                          className="w-40 h-8 text-xs"
                        >
                          <option value="open">Open Access</option>
                          <option value="quiz_gated">After Previous Quiz</option>
                          <option value="completion_gated">Complete Prev Module</option>
                          <option value="manual_locked">Manual Lock (Admin)</option>
                        </Select>
                        <Button size="sm" variant="ghost" onClick={() => openCreateLesson(mod._id)}>
                          <Plus className="h-3.5 w-3.5" /> Lesson
                        </Button>
                        <Button size="sm" variant="mint" onClick={() => setQuizManagerModId(mod._id)}>
                          <HelpCircle className="h-3.5 w-3.5" /> Quiz ({qCount})
                        </Button>
                        <button
                          type="button"
                          onClick={() => duplicateModule(mod)}
                          aria-label={`Duplicate ${mod.title}`}
                          className="rounded-lg p-2 sm:p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModule(mod)}
                          aria-label={`Edit ${mod.title}`}
                          className="rounded-lg p-2 sm:p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `Delete "${mod.title}"?`,
                              description:
                                "All lessons and quiz questions in this module will be deleted.",
                              onConfirm: () => {
                                void perform(() => catalogue.deleteModule(mod._id), "Module deleted");
                              },
                            })
                          }
                          aria-label={`Delete ${mod.title}`}
                          className="rounded-lg p-2 sm:p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <Badge variant="outline">{mod.unlockRule.replace("_", " ")}</Badge>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                      {modLessons.length === 0 ? (
                        <p className="text-xs text-slate-500 italic px-1">
                          No lessons in this module yet.
                        </p>
                      ) : (
                        modLessons.map((les, lesIdx) => (
                          <div
                            key={les._id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <BookOpen className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                              <span className="font-semibold truncate">
                                Day {les.dayNumber}: {les.title}
                              </span>
                              <span className="hidden md:inline-flex shrink-0 items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {getLessonSteps(les).length} steps
                              </span>
                              {les.isFreePreview && (
                                <Badge variant="success" className="shrink-0 text-[9px] px-1.5 py-0">
                                  FREE
                                </Badge>
                              )}
                              {les.status === "draft" && (
                                <Badge variant="warning" className="shrink-0 text-[9px] px-1.5 py-0">
                                  DRAFT
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {les.videoUrl && (
                                <Video className="hidden sm:block h-3.5 w-3.5 text-slate-400" />
                              )}
                              {les.pdfUrl && (
                                <FileText className="hidden sm:block h-3.5 w-3.5 text-slate-400" />
                              )}
                              <Badge variant="default" className="uppercase text-[10px]">
                                {les.methodologyTag}
                              </Badge>
                              <span className="w-8 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {les.durationMinutes}m
                              </span>
                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    disabled={lesIdx === 0}
                                    onClick={() => moveLesson(modLessons, lesIdx, -1)}
                                    aria-label={`Move ${les.title} up`}
                                    className="rounded p-1.5 sm:p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={lesIdx === modLessons.length - 1}
                                    onClick={() => moveLesson(modLessons, lesIdx, 1)}
                                    aria-label={`Move ${les.title} down`}
                                    className="rounded p-1.5 sm:p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => duplicateLesson(les, modLessons)}
                                    aria-label={`Duplicate ${les.title}`}
                                    className="rounded p-1.5 sm:p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditLesson(les)}
                                    aria-label={`Edit ${les.title}`}
                                    className="rounded p-1.5 sm:p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({
                                        open: true,
                                        title: `Delete lesson "${les.title}"?`,
                                        description: "This lesson will be removed from the module.",
                                        onConfirm: () => {
                                          void perform(() => catalogue.deleteLesson(les._id), "Lesson deleted");
                                        },
                                      })
                                    }
                                    aria-label={`Delete ${les.title}`}
                                    className="rounded p-1.5 sm:p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <QuizManagerDialog
        courseId={course._id}
        moduleId={quizManagerModId}
        onClose={() => setQuizManagerModId(null)}
      />

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(v) => setConfirmState((s) => ({ ...s, open: v }))}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel="Delete"
        onConfirm={confirmState.onConfirm}
      />

      <ModuleForm
        open={moduleModal}
        onOpenChange={setModuleModal}
        courseId={course._id}
        module={editingModule}
      />

      <LessonForm
        open={lessonModal}
        onOpenChange={setLessonModal}
        courseId={course._id}
        lesson={editingLesson}
        defaultModuleId={lessonModuleId}
      />
    </>
  );
}
