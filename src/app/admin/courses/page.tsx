"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Copy,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Layers,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Unlock,
  Video,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { LevelManager } from "@/components/admin/LevelManager";
import { CourseForm } from "@/components/admin/CourseForm";
import { ModuleForm } from "@/components/admin/ModuleForm";
import { LessonForm } from "@/components/admin/LessonForm";
import { SyllabusEditor } from "@/components/admin/SyllabusEditor";
import { AvatarStack } from "@/components/shared/Avatar";
import { FormatBadge } from "@/components/shared/CourseCard";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { Course, CourseFormat, getCourseFormat, CourseModule, Lesson, UnlockRule } from "@/data";
import { cn, formatINR, getLessonSteps } from "@/lib/utils";
import { toast } from "sonner";

export default function AdminCoursesCMSPage() {
  const {
    courses,
    modules,
    lessons,
    quizzes,
    updateCourse,
    deleteCourse,
    toggleCoursePublish,
    addModule,
    updateModule,
    deleteModule,
    addQuizQuestion,
    updateQuizQuestion,
    deleteQuizQuestion,
    updateQuizSettings,
    addLesson,
    updateLesson,
    deleteLesson,
    updateModuleRule,
    categories,
    levels,
    faculty,
    activeFaculty,
  } = useLMS();
  // Faculty view: course content is read-only (only FETA Admin edits).
  const canEdit = !activeFaculty;

  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | CourseFormat>("all");
  const [facultyFilter, setFacultyFilter] = useState(activeFaculty?._id ?? "");
  const [levelManagerOpen, setLevelManagerOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState(
    courses[0]?._id ?? ""
  );
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  // Modals
  const [courseModal, setCourseModal] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);

  const [moduleModal, setModuleModal] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<CourseModule | null>(null);

  const [lessonModal, setLessonModal] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);

  const [quizManagerModId, setQuizManagerModId] = useState<string | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  const [quizForm, setQuizForm] = useState({
    question: "",
    opt0: "",
    opt1: "",
    opt2: "",
    opt3: "",
    correctIndex: 0,
    explanation: "",
  });

  const filteredCourses = courses.filter((c) => {
    const matchMode = modeFilter === "all" || getCourseFormat(c) === modeFilter;
    const matchFaculty = !facultyFilter || (c.facultyIds ?? []).includes(facultyFilter);
    const matchQ =
      c.title.toLowerCase().includes(query.toLowerCase()) ||
      c.category.toLowerCase().includes(query.toLowerCase());
    return matchMode && matchQ && matchFaculty;
  });

  const activeCourse =
    courses.find((c) => c._id === selectedCourseId) || filteredCourses[0] || courses[0];

  const courseModules = activeCourse
    ? modules
        .filter((m) => m.courseId === activeCourse._id)
        .sort((a, b) => a.order - b.order)
    : [];
  const trainersOf = (c: Course) => faculty.filter((f) => (c.facultyIds ?? []).includes(f._id));

  const openCreateCourse = () => {
    setEditingCourse(null);
    setCourseModal(true);
  };
  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCourseModal(true);
  };
  const openCreateModule = () => {
    setEditingModule(null);
    setModuleModal(true);
  };
  const openEditModule = (m: CourseModule) => {
    setEditingModule(m);
    setModuleModal(true);
  };
  const [lessonModuleId, setLessonModuleId] = useState<string | undefined>();
  const openCreateLesson = (modId?: string) => {
    setEditingLesson(null);
    setLessonModuleId(modId);
    setLessonModal(true);
  };
  const openEditLesson = (l: Lesson) => {
    setEditingLesson(l);
    setLessonModal(true);
  };

  /** Swap order with the neighbour above / below. */
  const moveModule = (index: number, dir: -1 | 1) => {
    const a = courseModules[index];
    const b = courseModules[index + dir];
    if (!a || !b) return;
    updateModule(a._id, { order: b.order });
    updateModule(b._id, { order: a.order });
  };
  const duplicateModule = (m: CourseModule) => {
    const copy = addModule({
      courseId: m.courseId,
      order: courseModules.length + 1,
      title: `${m.title} (copy)`,
      description: m.description,
      dayRange: m.dayRange,
      unlockRule: m.unlockRule,
      prerequisiteModuleId: courseModules[courseModules.length - 1]?._id,
      passingScore: m.passingScore,
    });
    lessons
      .filter((l) => l.moduleId === m._id)
      .forEach((l) => {
        const { _id, createdAt, ...rest } = l;
        void _id;
        void createdAt;
        addLesson({ ...rest, moduleId: copy._id, status: "draft" });
      });
    toast.success(`Copied "${m.title}" · its lessons are drafts. Change the days before publishing.`);
  };
  const moveLesson = (list: Lesson[], index: number, dir: -1 | 1) => {
    const a = list[index];
    const b = list[index + dir];
    if (!a || !b) return;
    updateLesson(a._id, { order: b.order });
    updateLesson(b._id, { order: a.order });
  };
  const duplicateLesson = (l: Lesson, count: number) => {
    const { _id, createdAt, ...rest } = l;
    void _id;
    void createdAt;
    addLesson({ ...rest, title: `${l.title} (copy)`, order: count + 1, status: "draft" });
    toast.success("Lesson copied as a draft");
  };

  const managedQuiz = quizManagerModId
    ? quizzes.find((q) => q.moduleId === quizManagerModId)
    : undefined;
  const managedMod = quizManagerModId
    ? modules.find((m) => m._id === quizManagerModId)
    : undefined;

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Course & Curriculum Studio
            </h1>
            <p className="text-sm text-slate-500">
              Full CRUD for Offline & Online courses, modules, video/PDF lessons, and MCQ quizzes.
            </p>
          </div>
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setCategoryManagerOpen(true)}>
                Categories ({categories.length})
              </Button>
              <Button variant="outline" onClick={() => setLevelManagerOpen(true)}>
                Levels ({levels.length})
              </Button>
              <Button onClick={openCreateCourse}>
                <Plus className="h-4 w-4" /> Create New Course
              </Button>
            </div>
          ) : (
            <Badge variant="secondary">Read-only · only FETA Admin edits course content</Badge>
          )}
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Courses
            </p>
            <p className="mt-1 text-2xl font-extrabold">{courses.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Offline / Online
            </p>
            <p className="mt-1 text-2xl font-extrabold text-teal-600">
              {courses.filter((c) => c.deliveryMode === "offline").length} /{" "}
              {courses.filter((c) => c.deliveryMode === "online").length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Modules
            </p>
            <p className="mt-1 text-2xl font-extrabold">{modules.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Lessons
            </p>
            <p className="mt-1 text-2xl font-extrabold">{lessons.length}</p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Panel: Course Directory */}
          <aside className="lg:col-span-4 space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter courses..."
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Select
                value={facultyFilter}
                onChange={(e) => setFacultyFilter(e.target.value)}
                aria-label="Filter by trainer"
                className="h-9 text-xs"
              >
                <option value="">All trainers</option>
                {faculty.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.name}
                  </option>
                ))}
              </Select>

              <div className="flex gap-1.5">
                {(["all", "offline", "live", "recorded"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={cn(
                      "flex-1 rounded-lg py-1.5 text-xs font-bold uppercase transition-all cursor-pointer",
                      modeFilter === m
                        ? "bg-teal-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {filteredCourses.map((c) => {
                  const selected = c._id === activeCourse._id;
                  const modCount = modules.filter((m) => m.courseId === c._id).length;
                  return (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => setSelectedCourseId(c._id)}
                      className={cn(
                        "w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                        selected
                          ? "border-teal-600 bg-teal-50/70 shadow-sm dark:bg-teal-950/40"
                          : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <FormatBadge format={getCourseFormat(c)} />
                        <span className="text-xs font-extrabold text-teal-600">
                          {formatINR(c.offerPrice)}
                        </span>
                      </div>
                      <p className="mt-2 font-bold text-xs text-slate-900 dark:text-white line-clamp-2">
                        {c.title}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{modCount} Modules · {c.duration}</span>
                        <span>{c.published ? "Live" : "Draft"}</span>
                      </div>
                      {trainersOf(c).length > 0 && (
                        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <AvatarStack people={trainersOf(c)} />
                          <span className="truncate">{trainersOf(c).map((f) => f.name.split(" ")[0]).join(", ")}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Panel: Selected Course Workspace */}
          <div className="lg:col-span-8 space-y-4">
            <Card>
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <FormatBadge format={getCourseFormat(activeCourse)} />
                      <Badge variant="secondary">{activeCourse.category}</Badge>
                      <Badge variant="outline">{activeCourse.level}</Badge>
                      <Badge variant={activeCourse.published ? "success" : "warning"}>
                        {activeCourse.published ? "Published" : "Draft"}
                      </Badge>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => {
                          const nextMode =
                            activeCourse.progressionMode === "sequential"
                              ? "flexible"
                              : "sequential";
                          updateCourse(activeCourse._id, {
                            progressionMode: nextMode,
                          });
                          toast.success(
                            `Course progression set to ${nextMode.toUpperCase()}`
                          );
                        }}
                        className="cursor-pointer"
                        title="Click to toggle Sequential vs Flexible student navigation"
                      >
                        <Badge variant="outline" className="uppercase">
                          {activeCourse.progressionMode === "sequential"
                            ? "🔒 Sequential Flow"
                            : "🔓 Flexible Flow"}
                        </Badge>
                      </button>
                    </div>
                    <CardTitle className="mt-2 text-xl">{activeCourse.title}</CardTitle>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeCourse.deliveryMode === "offline"
                        ? "Offline Classroom: Supports ₹0 registration fee + pay later"
                        : "Online Course: Full fee upfront for instant access"}{" "}
                      · Price:{" "}
                      <strong className="text-teal-600">
                        {formatINR(activeCourse.offerPrice)}
                      </strong>
                      {" "}· Split {activeCourse.methodologySplit.theory}/{activeCourse.methodologySplit.practical}/
                      {activeCourse.methodologySplit.live}{" "}
                      ({activeCourse.showSplitOnPage === false ? "hidden on course page" : "shown on course page"})
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      {trainersOf(activeCourse).length > 0 ? (
                        <>
                          <AvatarStack people={trainersOf(activeCourse)} max={5} size="sm" />
                          <span>{trainersOf(activeCourse).map((f) => f.name).join(", ")}</span>
                        </>
                      ) : (
                        <span className="font-semibold text-amber-600">No trainer assigned yet</span>
                      )}
                    </div>
                  </div>

                  {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditCourse(activeCourse)}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setSyllabusOpen(true)}>
                      <FileText className="h-3.5 w-3.5" /> Syllabus
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        toggleCoursePublish(activeCourse._id);
                        toast.info("Course visibility updated");
                      }}
                    >
                      {activeCourse.published ? (
                        <><EyeOff className="h-3.5 w-3.5" /> Unpublish</>
                      ) : (
                        <><Eye className="h-3.5 w-3.5" /> Publish</>
                      )}
                    </Button>
                    {courses.length > 1 && (
                      <Button
                        variant="destructive"
                        size="sm"
                        aria-label={`Delete ${activeCourse.title}`}
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: `Delete "${activeCourse.title}"?`,
                            description:
                              "All modules and lessons inside this course will be removed.",
                            onConfirm: () => {
                              const remaining = courses.find(
                                (c) => c._id !== activeCourse._id
                              );
                              deleteCourse(activeCourse._id);
                              if (remaining) setSelectedCourseId(remaining._id);
                              toast.success("Course removed");
                            },
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  )}
                </div>

                {/* Quick Toolbar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className={cn("flex flex-wrap gap-2", !canEdit && "invisible")}>
                    <Button size="sm" onClick={openCreateModule}>
                      <Layers className="h-3.5 w-3.5" /> + Add Module
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openCreateLesson()}
                    >
                      <Video className="h-3.5 w-3.5 text-teal-600" /> + Add Lesson
                    </Button>
                  </div>
                  {courseModules.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const allExpanded = courseModules.every(
                          (m, idx) => expandedModules[m._id] ?? idx === 0
                        );
                        const next: Record<string, boolean> = { ...expandedModules };
                        courseModules.forEach((m) => {
                          next[m._id] = !allExpanded;
                        });
                        setExpandedModules(next);
                      }}
                    >
                      {courseModules.every((m, idx) => expandedModules[m._id] ?? idx === 0)
                        ? "Collapse All"
                        : "Expand All"}
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent className="p-5 space-y-4">
                {courseModules.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800">
                    No modules yet. Click <strong>+ Add Module</strong> above to start.
                  </div>
                ) : (
                  courseModules.map((mod, modIdx) => {
                    const modLessons = lessons
                      .filter((l) => l.moduleId === mod._id)
                      .sort((a, b) => a.order - b.order);
                    const qCount =
                      quizzes.find((q) => q.moduleId === mod._id)?.questions.length || 0;
                    const isExpanded = expandedModules[mod._id] ?? modIdx === 0;

                    return (
                      <div
                        key={mod._id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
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
                            <span className="mt-1 rounded-md p-0.5 text-slate-400 group-hover:bg-slate-200/70 group-hover:text-slate-800 dark:group-hover:bg-slate-800">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                                  {mod.dayRange}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {modLessons.length} Lessons · {qCount} Quiz Qs
                                </span>
                              </div>
                              <h3 className="mt-1 font-bold text-sm text-slate-900 dark:text-white truncate">
                                {mod.title}
                              </h3>
                            </div>
                          </button>

                          {canEdit ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={modIdx === 0}
                              onClick={() => moveModule(modIdx, -1)}
                              aria-label="Move module up"
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={modIdx === courseModules.length - 1}
                              onClick={() => moveModule(modIdx, 1)}
                              aria-label="Move module down"
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            {mod.unlockRule === "open" ? (
                              <Unlock className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Lock className="h-4 w-4 text-amber-500" />
                            )}
                            <Select
                              value={mod.unlockRule}
                              onChange={(e) => {
                                updateModuleRule(mod._id, e.target.value as UnlockRule);
                                toast.success(`Updated unlock rule for ${mod.title}`);
                              }}
                              className="w-40 h-8 text-xs"
                            >
                              <option value="open">Open Access</option>
                              <option value="quiz_gated">Quiz Gated ({mod.passingScore}%+)</option>
                              <option value="completion_gated">Complete Prev Module</option>
                              <option value="manual_locked">Manual Lock (Admin)</option>
                            </Select>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openCreateLesson(mod._id)}
                            >
                              <Plus className="h-3.5 w-3.5" /> Lesson
                            </Button>
                            <Button
                              size="sm"
                              variant="mint"
                              onClick={() => setQuizManagerModId(mod._id)}
                            >
                              <HelpCircle className="h-3.5 w-3.5" /> Quiz ({qCount})
                            </Button>
                            <button
                              type="button"
                              onClick={() => duplicateModule(mod)}
                              aria-label="Duplicate module"
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModule(mod)}
                              aria-label="Edit module"
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-800 cursor-pointer"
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
                                    deleteModule(mod._id);
                                    toast.success("Module deleted");
                                  },
                                })
                              }
                              aria-label="Delete module"
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          ) : (
                            <Badge variant="outline">{mod.unlockRule.replace("_", " ")}</Badge>
                          )}
                        </div>

                        {isExpanded && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                          {modLessons.length === 0 ? (
                            <p className="text-xs text-slate-400 italic px-1">
                              No lessons in this module yet.
                            </p>
                          ) : (
                            modLessons.map((les, lesIdx) => (
                              <div
                                key={les._id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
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
                                  <span className="w-8 text-right font-mono text-[11px] text-slate-400">
                                    {les.durationMinutes}m
                                  </span>
                                  {canEdit && (
                                  <>
                                  <button
                                    type="button"
                                    disabled={lesIdx === 0}
                                    onClick={() => moveLesson(modLessons, lesIdx, -1)}
                                    aria-label="Move lesson up"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={lesIdx === modLessons.length - 1}
                                    onClick={() => moveLesson(modLessons, lesIdx, 1)}
                                    aria-label="Move lesson down"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => duplicateLesson(les, modLessons.length)}
                                    aria-label="Duplicate lesson"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditLesson(les)}
                                    aria-label="Edit lesson"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({
                                        open: true,
                                        title: `Delete lesson "${les.title}"?`,
                                        description:
                                          "This lesson will be removed from the module.",
                                        onConfirm: () => {
                                          deleteLesson(les._id);
                                          toast.info("Lesson deleted");
                                        },
                                      })
                                    }
                                    aria-label="Delete lesson"
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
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
          </div>
        </div>
      </div>

      {/* Quiz Manager Modal (View, Edit Settings, Add & Delete Questions) */}
      <Dialog
        open={!!quizManagerModId}
        onOpenChange={(v) => !v && setQuizManagerModId(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Quiz Manager — {managedMod?.title}</DialogTitle>
          </DialogHeader>

          {managedQuiz && (
            <div className="mb-4 grid gap-3 rounded-xl bg-teal-50/70 p-3 text-xs sm:grid-cols-4 dark:bg-teal-950/40">
              <div className="sm:col-span-4">
                <label className="text-[11px] font-semibold">Quiz title</label>
                <Input
                  className="h-8 text-xs"
                  value={managedQuiz.title}
                  onChange={(e) => updateQuizSettings(managedQuiz._id, { title: e.target.value })}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-[11px] font-semibold">Instructions (shown before the quiz)</label>
                <Input
                  className="h-8 text-xs"
                  value={managedQuiz.description}
                  onChange={(e) => updateQuizSettings(managedQuiz._id, { description: e.target.value })}
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Pass mark (%)</label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  className="h-8 text-xs"
                  value={managedQuiz.passingScore}
                  onChange={(e) =>
                    updateQuizSettings(managedQuiz._id, {
                      passingScore: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Time limit (min)</label>
                <Input
                  type="number"
                  min={1}
                  className="h-8 text-xs"
                  value={managedQuiz.timeLimitMinutes}
                  onChange={(e) =>
                    updateQuizSettings(managedQuiz._id, { timeLimitMinutes: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold">Max attempts (0 = unlimited)</label>
                <Input
                  type="number"
                  min={0}
                  className="h-8 text-xs"
                  value={managedQuiz.maxAttempts ?? 0}
                  onChange={(e) =>
                    updateQuizSettings(managedQuiz._id, {
                      maxAttempts: Math.max(0, Number(e.target.value) || 0) || undefined,
                    })
                  }
                />
              </div>
            </div>
          )}

          {/* Existing Questions List */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {!managedQuiz || managedQuiz.questions.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">
                No questions yet. Add the first MCQ below!
              </p>
            ) : (
              managedQuiz.questions.map((q, idx) => (
                <div
                  key={q._id}
                  className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold">
                      Q{idx + 1}. {q.question}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuestionId(q._id);
                          setQuizForm({
                            question: q.question,
                            opt0: q.options[0] || "",
                            opt1: q.options[1] || "",
                            opt2: q.options[2] || "",
                            opt3: q.options[3] || "",
                            correctIndex: q.correctIndex,
                            explanation: q.explanation,
                          });
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        aria-label="Edit question"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: "Delete Quiz Question?",
                            description: q.question,
                            onConfirm: () => {
                              deleteQuizQuestion(managedQuiz._id, q._id);
                              toast.info("Question removed");
                            },
                          })
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        aria-label="Delete question"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-emerald-600 font-semibold">
                    Answer: {q.options[q.correctIndex]}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Add New Question Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quizManagerModId || !activeCourse) return;
              const qText = quizForm.question.trim();
              const rawOpts = [quizForm.opt0, quizForm.opt1, quizForm.opt2, quizForm.opt3].map((o) => o.trim());
              const nonEmptyEntries = rawOpts
                .map((text, idx) => ({ text, idx }))
                .filter((item) => Boolean(item.text));
              if (!qText || nonEmptyEntries.length < 2) {
                toast.error("Enter a question and at least 2 answer options.");
                return;
              }
              const options = nonEmptyEntries.map((item) => item.text);
              const mappedCorrect = nonEmptyEntries.findIndex(
                (item) => item.idx === Number(quizForm.correctIndex)
              );
              const safeCorrectIndex = mappedCorrect >= 0 ? mappedCorrect : 0;
              const safeExplanation = quizForm.explanation.trim() || "Verified by FETA Mentor.";
              if (editingQuestionId && managedQuiz) {
                updateQuizQuestion(managedQuiz._id, editingQuestionId, {
                  question: qText,
                  options,
                  correctIndex: safeCorrectIndex,
                  explanation: safeExplanation,
                });
                setEditingQuestionId(null);
                toast.success("MCQ Question updated!");
              } else {
                addQuizQuestion({
                  courseId: activeCourse._id,
                  moduleId: quizManagerModId,
                  question: qText,
                  options,
                  correctIndex: safeCorrectIndex,
                  explanation: safeExplanation,
                });
                toast.success("MCQ Question added!");
              }
              setQuizForm({
                question: "",
                opt0: "",
                opt1: "",
                opt2: "",
                opt3: "",
                correctIndex: 0,
                explanation: "",
              });
            }}
            className="mt-3 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-600">
                {editingQuestionId ? "Edit MCQ Question" : "+ Add New MCQ Question"}
              </p>
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingQuestionId(null);
                    setQuizForm({
                      question: "",
                      opt0: "",
                      opt1: "",
                      opt2: "",
                      opt3: "",
                      correctIndex: 0,
                      explanation: "",
                    });
                  }}
                  className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <Input
              required
              placeholder="Question text *"
              value={quizForm.question}
              onChange={(e) => setQuizForm({ ...quizForm, question: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                required
                placeholder="Option A *"
                value={quizForm.opt0}
                onChange={(e) => setQuizForm({ ...quizForm, opt0: e.target.value })}
              />
              <Input
                required
                placeholder="Option B *"
                value={quizForm.opt1}
                onChange={(e) => setQuizForm({ ...quizForm, opt1: e.target.value })}
              />
              <Input
                placeholder="Option C"
                value={quizForm.opt2}
                onChange={(e) => setQuizForm({ ...quizForm, opt2: e.target.value })}
              />
              <Input
                placeholder="Option D"
                value={quizForm.opt3}
                onChange={(e) => setQuizForm({ ...quizForm, opt3: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select
                value={String(quizForm.correctIndex)}
                onChange={(e) =>
                  setQuizForm({ ...quizForm, correctIndex: Number(e.target.value) })
                }
              >
                <option value="0">Correct: Option A</option>
                <option value="1">Correct: Option B</option>
                <option value="2">Correct: Option C</option>
                <option value="3">Correct: Option D</option>
              </Select>
              <Input
                placeholder="Explanation (shown after submit)"
                value={quizForm.explanation}
                onChange={(e) => setQuizForm({ ...quizForm, explanation: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full">
              {editingQuestionId ? "Save Question Changes" : "Add Question to Quiz"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(v) => setConfirmState((s) => ({ ...s, open: v }))}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel="Delete"
        onConfirm={confirmState.onConfirm}
      />
      <CategoryManager open={categoryManagerOpen} onOpenChange={setCategoryManagerOpen} />
      <LevelManager open={levelManagerOpen} onOpenChange={setLevelManagerOpen} />
      <CourseForm
        open={courseModal}
        onOpenChange={setCourseModal}
        course={editingCourse}
        onSaved={(c) => setSelectedCourseId(c._id)}
      />
      <SyllabusEditor open={syllabusOpen} onOpenChange={setSyllabusOpen} course={activeCourse} />
      <ModuleForm
        open={moduleModal}
        onOpenChange={setModuleModal}
        courseId={activeCourse._id}
        module={editingModule}
      />
      <LessonForm
        open={lessonModal}
        onOpenChange={setLessonModal}
        courseId={activeCourse._id}
        lesson={editingLesson}
        defaultModuleId={lessonModuleId}
      />
    </AppShell>
  );
}
