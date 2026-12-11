"use client";

import { useState } from "react";
import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Laptop,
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
import { MediaUploader } from "@/components/shared/MediaUploader";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import {
  Course,
  CourseDeliveryMode,
  CourseFormat,
  CourseLevel,
  getCourseFormat,
  CourseModule,
  CourseProgressionMode,
  Lesson,
  MethodologyTag,
  UnlockRule,
} from "@/data";
import { cn, formatINR, getLessonSteps } from "@/lib/utils";
import { toast } from "sonner";

export default function AdminCoursesCMSPage() {
  const {
    courses,
    modules,
    lessons,
    quizzes,
    addCourse,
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
  } = useLMS();

  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | CourseDeliveryMode>("all");
  const [selectedCourseId, setSelectedCourseId] = useState(
    courses[0]?._id || "course_03_expert"
  );
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  // Modals
  const [courseModal, setCourseModal] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);

  const [moduleModal, setModuleModal] = useState(false);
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

  const [courseForm, setCourseForm] = useState({
    title: "",
    subtitle: "",
    category: "eCommerce",
    categoryId: "",
    format: "offline" as CourseFormat,
    tagsText: "",
    durationDays: 30,
    deliveryMode: "offline" as CourseDeliveryMode,
    progressionMode: "sequential" as CourseProgressionMode,
    level: "All Levels" as CourseLevel,
    duration: "30 Days",
    badgeText: "New Program",
    thumbnailUrl: "",
    price: 9999,
    offerPrice: 6999,
    highlightsText:
      "30/60/90-Day Practical Training, Amazon Seller Central, Canva + AI, Certification",
    theoryPct: 30,
    practicalPct: 40,
    livePct: 30,
    published: true,
  });

  const [moduleForm, setModuleForm] = useState({
    title: "",
    description: "",
    dayRange: "Days 1 – 7",
    unlockRule: "quiz_gated" as UnlockRule,
    passingScore: 70,
  });

  const [lessonForm, setLessonForm] = useState({
    moduleId: "",
    title: "",
    dayNumber: 1,
    methodologyTag: "practical" as MethodologyTag,
    durationMinutes: 20,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "",
    pdfUrl: "",
    attachmentImageUrl: "",
    content: "",
    practicalPrompt: "",
    isFreePreview: false,
    includePreQuiz: false,
    preQuizQuestion: "",
    preQuizOpt0: "",
    preQuizOpt1: "",
    preQuizOpt2: "",
    preQuizCorrect: 0,
  });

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
    const matchMode = modeFilter === "all" || c.deliveryMode === modeFilter;
    const matchQ =
      c.title.toLowerCase().includes(query.toLowerCase()) ||
      c.category.toLowerCase().includes(query.toLowerCase());
    return matchMode && matchQ;
  });

  const activeCourse =
    courses.find((c) => c._id === selectedCourseId) || filteredCourses[0] || courses[0];

  const courseModules = modules
    .filter((m) => m.courseId === activeCourse._id)
    .sort((a, b) => a.order - b.order);

  const openCreateCourse = () => {
    setEditingCourse(null);
    setCourseForm({
      title: "",
      subtitle: "",
      category: "eCommerce",
      categoryId: [...categories].sort((a, b) => a.order - b.order)[0]?._id ?? "",
      format: "offline",
      tagsText: "",
      durationDays: 30,
      deliveryMode: "offline",
      progressionMode: "sequential",
      level: "All Levels",
      duration: "30 Days",
      badgeText: "New Program",
      thumbnailUrl: "",
      price: 9999,
      offerPrice: 6999,
      highlightsText:
        "30/60/90-Day Practical Training, Amazon Seller Central, Canva + AI, Certification",
      theoryPct: 30,
      practicalPct: 40,
      livePct: 30,
      published: true,
    });
    setCourseModal(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCourseForm({
      title: c.title,
      subtitle: c.subtitle,
      category: c.category,
      categoryId: c.categoryId ?? "",
      format: getCourseFormat(c),
      tagsText: (c.tags ?? []).join(", "),
      durationDays: c.durationDays ?? (Number.parseInt(c.duration, 10) || 30),
      deliveryMode: c.deliveryMode,
      progressionMode: c.progressionMode || "sequential",
      level: c.level,
      duration: c.duration,
      badgeText: c.badgeText,
      thumbnailUrl: c.thumbnailUrl || "",
      price: c.price,
      offerPrice: c.offerPrice,
      highlightsText: c.highlights.join(", "),
      theoryPct: c.methodologySplit.theory,
      practicalPct: c.methodologySplit.practical,
      livePct: c.methodologySplit.live,
      published: c.published,
    });
    setCourseModal(true);
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    const highlights = courseForm.highlightsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const cat = categories.find((c) => c._id === courseForm.categoryId);
    const tags = courseForm.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const payload = {
      title: courseForm.title,
      subtitle: courseForm.subtitle || "Practical FETA skill track.",
      category: cat?.name ?? courseForm.category,
      categoryId: cat?._id,
      format: courseForm.format,
      tags,
      durationDays: Number(courseForm.durationDays) || undefined,
      // Recorded and live courses are both delivered online.
      deliveryMode: (courseForm.format === "offline" ? "offline" : "online") as CourseDeliveryMode,
      progressionMode: courseForm.progressionMode,
      duration: courseForm.duration,
      level: courseForm.level,
      price: Number(courseForm.price),
      offerPrice: Number(courseForm.offerPrice),
      thumbnailUrl: courseForm.thumbnailUrl || undefined,
      thumbnailGradient:
        courseForm.deliveryMode === "offline"
          ? "from-teal-500 via-emerald-600 to-slate-900"
          : "from-cyan-500 via-teal-600 to-slate-900",
      badgeText:
        courseForm.badgeText ||
        (courseForm.deliveryMode === "offline" ? "Classroom" : "Online Track"),
      published: courseForm.published,
      highlights: highlights.length
        ? highlights
        : ["Video Lessons", "PDF Workbooks", "Quiz Certification"],
      methodologySplit: {
        theory: Number(courseForm.theoryPct) || 30,
        practical: Number(courseForm.practicalPct) || 40,
        live: Number(courseForm.livePct) || 30,
      },
    };

    if (editingCourse) {
      updateCourse(editingCourse._id, payload);
      toast.success(`Updated "${payload.title}"!`);
    } else {
      const created = addCourse(payload);
      setSelectedCourseId(created._id);
      toast.success(`Course "${created.title}" created!`);
    }
    setCourseModal(false);
  };

  const openCreateModule = () => {
    setEditingModule(null);
    setModuleForm({
      title: "",
      description: "",
      dayRange: "Days 1 – 7",
      unlockRule: "quiz_gated",
      passingScore: 70,
    });
    setModuleModal(true);
  };

  const openEditModule = (m: CourseModule) => {
    setEditingModule(m);
    setModuleForm({
      title: m.title,
      description: m.description,
      dayRange: m.dayRange,
      unlockRule: m.unlockRule,
      passingScore: m.passingScore,
    });
    setModuleModal(true);
  };

  const handleSaveModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleForm.title) return;
    if (editingModule) {
      updateModule(editingModule._id, {
        title: moduleForm.title,
        description: moduleForm.description,
        dayRange: moduleForm.dayRange,
        unlockRule: moduleForm.unlockRule,
        passingScore: Number(moduleForm.passingScore),
      });
      toast.success("Module updated!");
    } else {
      const prevMod = courseModules[courseModules.length - 1];
      addModule({
        courseId: activeCourse._id,
        order: courseModules.length + 1,
        title: moduleForm.title,
        description: moduleForm.description || "Module topics and hands-on tasks.",
        dayRange: moduleForm.dayRange,
        unlockRule: moduleForm.unlockRule,
        prerequisiteModuleId: prevMod?._id,
        passingScore: Number(moduleForm.passingScore),
      });
      toast.success("New module added!");
    }
    setModuleModal(false);
  };

  const openCreateLesson = (modId?: string) => {
    setEditingLesson(null);
    setLessonForm({
      moduleId: modId || courseModules[0]?._id || "",
      title: "",
      dayNumber: 1,
      methodologyTag: "practical",
      durationMinutes: 20,
      videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
      thumbnailUrl: "",
      pdfUrl: "",
      attachmentImageUrl: "",
      content: "",
      practicalPrompt: "",
      isFreePreview: false,
      includePreQuiz: false,
      preQuizQuestion: "",
      preQuizOpt0: "",
      preQuizOpt1: "",
      preQuizOpt2: "",
      preQuizCorrect: 0,
    });
    setLessonModal(true);
  };

  const openEditLesson = (l: Lesson) => {
    setEditingLesson(l);
    setLessonForm({
      moduleId: l.moduleId,
      title: l.title,
      dayNumber: l.dayNumber,
      methodologyTag: l.methodologyTag,
      durationMinutes: l.durationMinutes,
      videoUrl: l.videoUrl,
      thumbnailUrl: l.thumbnailUrl || "",
      pdfUrl: l.pdfUrl || "",
      attachmentImageUrl:
        l.resources.find((r) => r.label === "Lesson Visual / Image")?.url || "",
      content: l.content,
      practicalPrompt: l.practicalPrompt || "",
      isFreePreview: Boolean(l.isFreePreview),
      includePreQuiz: Boolean(l.preQuiz?.question),
      preQuizQuestion: l.preQuiz?.question || "",
      preQuizOpt0: l.preQuiz?.options[0] || "",
      preQuizOpt1: l.preQuiz?.options[1] || "",
      preQuizOpt2: l.preQuiz?.options[2] || "",
      preQuizCorrect: l.preQuiz?.correctIndex || 0,
    });
    setLessonModal(true);
  };

  const handleSaveLesson = (e: React.FormEvent) => {
    e.preventDefault();
    const targetModId = lessonForm.moduleId || courseModules[0]?._id;
    if (!targetModId) return;

    const payload = {
      moduleId: targetModId,
      dayNumber: Number(lessonForm.dayNumber),
      title: lessonForm.title,
      methodologyTag: lessonForm.methodologyTag,
      durationMinutes: Number(lessonForm.durationMinutes),
      videoUrl: lessonForm.videoUrl,
      thumbnailUrl: lessonForm.thumbnailUrl || undefined,
      pdfUrl: lessonForm.pdfUrl || undefined,
      pdfTitle: lessonForm.pdfUrl ? "Attached_Resource.pdf" : undefined,
      content: lessonForm.content.trim(),
      practicalPrompt: lessonForm.practicalPrompt.trim() || undefined,
      preQuiz:
        lessonForm.includePreQuiz && lessonForm.preQuizQuestion.trim()
          ? {
              question: lessonForm.preQuizQuestion.trim(),
              options: [
                lessonForm.preQuizOpt0,
                lessonForm.preQuizOpt1,
                lessonForm.preQuizOpt2,
              ].filter(Boolean),
              correctIndex: Number(lessonForm.preQuizCorrect) || 0,
            }
          : undefined,
      isFreePreview: lessonForm.isFreePreview,
    };

    if (editingLesson) {
      const nextResources = editingLesson.resources.filter(
        (r) => r.label !== "Lesson Visual / Image"
      );
      if (lessonForm.attachmentImageUrl) {
        nextResources.push({
          label: "Lesson Visual / Image",
          url: lessonForm.attachmentImageUrl,
          type: "link",
        });
      }
      updateLesson(editingLesson._id, { ...payload, resources: nextResources });
      toast.success("Lesson updated!");
    } else {
      const modLessons = lessons.filter((l) => l.moduleId === targetModId);
      addLesson({
        ...payload,
        courseId: activeCourse._id,
        order: modLessons.length + 1,
        resources: lessonForm.attachmentImageUrl
          ? [
              {
                label: "Lesson Visual / Image",
                url: lessonForm.attachmentImageUrl,
                type: "link",
              },
            ]
          : [],
      });
      toast.success("Lesson added!");
    }
    setLessonModal(false);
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
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setCategoryManagerOpen(true)}>
              Categories ({categories.length})
            </Button>
            <Button onClick={openCreateCourse}>
              <Plus className="h-4 w-4" /> Create New Course
            </Button>
          </div>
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

              <div className="flex gap-1.5">
                {(["all", "offline", "online"] as const).map((m) => (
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
                        <Badge
                          variant={c.deliveryMode === "offline" ? "default" : "navy"}
                          className="text-[10px] uppercase"
                        >
                          {c.deliveryMode === "offline" ? (
                            <Building2 className="h-3 w-3" />
                          ) : (
                            <Laptop className="h-3 w-3" />
                          )}
                          {c.deliveryMode}
                        </Badge>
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
                      <Badge
                        variant={
                          activeCourse.deliveryMode === "offline" ? "default" : "navy"
                        }
                        className="uppercase"
                      >
                        {activeCourse.deliveryMode}
                      </Badge>
                      <Badge variant="secondary">{activeCourse.category}</Badge>
                      <Badge variant={activeCourse.published ? "success" : "warning"}>
                        {activeCourse.published ? "Published" : "Draft"}
                      </Badge>
                      <button
                        type="button"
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
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditCourse(activeCourse)}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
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
                </div>

                {/* Quick Toolbar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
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

                          <div className="flex flex-wrap items-center gap-1.5">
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
                        </div>

                        {isExpanded && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                          {modLessons.length === 0 ? (
                            <p className="text-xs text-slate-400 italic px-1">
                              No lessons in this module yet.
                            </p>
                          ) : (
                            modLessons.map((les) => (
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

      {/* Add / Edit Course Modal */}
      <Dialog open={courseModal} onOpenChange={setCourseModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingCourse ? "Edit Course Details" : "Create New Course"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCourse} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Course Title *</label>
                <Input
                  required
                  placeholder="e.g. Meta Ads & Performance Marketing"
                  value={courseForm.title}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Course Description / Subtitle *</label>
                <Textarea
                  required
                  placeholder="Describe outcomes, tools covered, and target audience..."
                  value={courseForm.subtitle}
                  onChange={(e) => setCourseForm({ ...courseForm, subtitle: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Format</label>
                <Select
                  value={courseForm.format}
                  onChange={(e) =>
                    setCourseForm({
                      ...courseForm,
                      format: e.target.value as CourseFormat,
                    })
                  }
                >
                  <option value="offline">Offline classroom (attendance)</option>
                  <option value="live">Live online (auto attendance)</option>
                  <option value="recorded">Recorded (self-paced, no attendance)</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Student Progression</label>
                <Select
                  value={courseForm.progressionMode}
                  onChange={(e) =>
                    setCourseForm({
                      ...courseForm,
                      progressionMode: e.target.value as CourseProgressionMode,
                    })
                  }
                >
                  <option value="sequential">Sequential (Step-by-Step)</option>
                  <option value="flexible">Flexible (Free Navigation)</option>
                </Select>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold">Category</label>
                  <button
                    type="button"
                    onClick={() => setCategoryManagerOpen(true)}
                    className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                  >
                    + Manage
                  </button>
                </div>
                <Select
                  required
                  value={courseForm.categoryId}
                  onChange={(e) => setCourseForm({ ...courseForm, categoryId: e.target.value })}
                >
                  <option value="" disabled>
                    Choose a category
                  </option>
                  {[...categories]
                    .sort((a, b) => a.order - b.order)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                        {c.published ? "" : " (hidden)"}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Duration (days)</label>
                <Input
                  type="number"
                  min={1}
                  value={courseForm.durationDays}
                  onChange={(e) =>
                    setCourseForm({
                      ...courseForm,
                      durationDays: Number(e.target.value),
                      duration: `${e.target.value} Days`,
                    })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Tags (comma separated, used by search)</label>
                <Input
                  placeholder="e.g. Seller Central, PPC, Canva"
                  value={courseForm.tagsText}
                  onChange={(e) => setCourseForm({ ...courseForm, tagsText: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Skill Level</label>
                <Select
                  value={courseForm.level}
                  onChange={(e) =>
                    setCourseForm({
                      ...courseForm,
                      level: e.target.value as CourseLevel,
                    })
                  }
                >
                  <option value="Advanced">Advanced</option>
                  <option value="All Levels">All Levels</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="text-xs font-semibold">Duration label (shown on cards)</label>
                <Input
                  value={courseForm.duration}
                  onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Badge Label</label>
                <Input
                  value={courseForm.badgeText}
                  onChange={(e) => setCourseForm({ ...courseForm, badgeText: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">MRP (₹)</label>
                <Input
                  type="number"
                  value={courseForm.price}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, price: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Offer Price (₹)</label>
                <Input
                  type="number"
                  value={courseForm.offerPrice}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, offerPrice: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <div>
                <label className="text-[11px] font-semibold">Theory %</label>
                <Input
                  type="number"
                  value={courseForm.theoryPct}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, theoryPct: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Practical %</label>
                <Input
                  type="number"
                  value={courseForm.practicalPct}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, practicalPct: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Live Impl %</label>
                <Input
                  type="number"
                  value={courseForm.livePct}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, livePct: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <MediaUploader
              kind="image"
              label="Course Thumbnail Image (Optional)"
              value={courseForm.thumbnailUrl}
              onChange={(url) => setCourseForm({ ...courseForm, thumbnailUrl: url })}
            />

            <div>
              <label className="text-xs font-semibold">Key Highlights (comma-separated)</label>
              <Input
                value={courseForm.highlightsText}
                onChange={(e) =>
                  setCourseForm({ ...courseForm, highlightsText: e.target.value })
                }
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={courseForm.published}
                onChange={(e) =>
                  setCourseForm({ ...courseForm, published: e.target.checked })
                }
                className="h-4 w-4 accent-teal-600 rounded"
              />
              Publish immediately to Public Catalog & Student Portal
            </label>

            <Button type="submit" size="lg" className="w-full">
              {editingCourse ? "Save Course Changes" : "Create & Save Course"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Module Modal */}
      <Dialog open={moduleModal} onOpenChange={setModuleModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingModule ? "Edit Module" : `Add Module to ${activeCourse.title}`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveModule} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Module Title *</label>
              <Input
                required
                placeholder="e.g. Module 5: Amazon Ads & Scaling"
                value={moduleForm.title}
                onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Description</label>
              <Textarea
                placeholder="What this module covers..."
                value={moduleForm.description}
                onChange={(e) =>
                  setModuleForm({ ...moduleForm, description: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Day Range</label>
                <Input
                  value={moduleForm.dayRange}
                  onChange={(e) => setModuleForm({ ...moduleForm, dayRange: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Unlock Rule</label>
                <Select
                  value={moduleForm.unlockRule}
                  onChange={(e) =>
                    setModuleForm({
                      ...moduleForm,
                      unlockRule: e.target.value as UnlockRule,
                    })
                  }
                >
                  <option value="open">Open</option>
                  <option value="quiz_gated">Quiz Gated</option>
                  <option value="completion_gated">Prev Complete</option>
                  <option value="manual_locked">Manual Lock</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Pass %</label>
                <Input
                  type="number"
                  value={moduleForm.passingScore}
                  onChange={(e) =>
                    setModuleForm({
                      ...moduleForm,
                      passingScore: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
            <Button type="submit" className="w-full">
              {editingModule ? "Save Module Changes" : "Create Module"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Lesson Modal */}
      <Dialog open={lessonModal} onOpenChange={setLessonModal}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingLesson ? "Edit Lesson" : `Add Lesson to ${activeCourse.title}`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveLesson} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Module</label>
              <Select
                value={lessonForm.moduleId}
                onChange={(e) => setLessonForm({ ...lessonForm, moduleId: e.target.value })}
              >
                {courseModules.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold">Lesson Title *</label>
              <Input
                required
                placeholder="e.g. Creating High-ROAS Reels"
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Day #</label>
                <Input
                  type="number"
                  value={lessonForm.dayNumber}
                  onChange={(e) =>
                    setLessonForm({ ...lessonForm, dayNumber: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Type</label>
                <Select
                  value={lessonForm.methodologyTag}
                  onChange={(e) =>
                    setLessonForm({
                      ...lessonForm,
                      methodologyTag: e.target.value as MethodologyTag,
                    })
                  }
                >
                  <option value="theory">Theory</option>
                  <option value="practical">Practical</option>
                  <option value="live">Live / Guest</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Mins</label>
                <Input
                  type="number"
                  value={lessonForm.durationMinutes}
                  onChange={(e) =>
                    setLessonForm({
                      ...lessonForm,
                      durationMinutes: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
            <MediaUploader
              kind="video"
              label="Lesson Video (YouTube / Drive URL or Upload)"
              value={lessonForm.videoUrl}
              onChange={(url) => setLessonForm({ ...lessonForm, videoUrl: url })}
            />
            <MediaUploader
              kind="image"
              label="Video Thumbnail Image (Optional)"
              value={lessonForm.thumbnailUrl}
              onChange={(url) => setLessonForm({ ...lessonForm, thumbnailUrl: url })}
            />
            <MediaUploader
              kind="pdf"
              label="PDF Workbook (URL or Upload)"
              value={lessonForm.pdfUrl}
              onChange={(url) => setLessonForm({ ...lessonForm, pdfUrl: url })}
            />
            <MediaUploader
              kind="image"
              label="Course Content Image / Diagram (Optional)"
              value={lessonForm.attachmentImageUrl}
              onChange={(url) =>
                setLessonForm({ ...lessonForm, attachmentImageUrl: url })
              }
            />
            <div>
              <label className="text-xs font-semibold mb-1 block">
                Reading Notes (Rich Text Editor)
              </label>
              <RichTextEditor
                value={lessonForm.content}
                onChange={(html) => setLessonForm({ ...lessonForm, content: html })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Practical Assignment Prompt (Leave blank to hide)</label>
              <Input
                placeholder="e.g. Submit your Canva design link..."
                value={lessonForm.practicalPrompt}
                onChange={(e) =>
                  setLessonForm({ ...lessonForm, practicalPrompt: e.target.value })
                }
              />
            </div>

            <div className="rounded-xl border border-slate-200 p-3 space-y-2.5 dark:border-slate-800">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={lessonForm.includePreQuiz}
                  onChange={(e) =>
                    setLessonForm({ ...lessonForm, includePreQuiz: e.target.checked })
                  }
                  className="h-4 w-4 accent-teal-600 rounded"
                />
                Include Lesson Pre-Quiz Check (appears first in sub-sidebar)
              </label>
              {lessonForm.includePreQuiz && (
                <div className="space-y-2 pt-1">
                  <Input
                    placeholder="Pre-Quiz Question *"
                    value={lessonForm.preQuizQuestion}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, preQuizQuestion: e.target.value })
                    }
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Input
                      placeholder="Option A"
                      value={lessonForm.preQuizOpt0}
                      onChange={(e) =>
                        setLessonForm({ ...lessonForm, preQuizOpt0: e.target.value })
                      }
                    />
                    <Input
                      placeholder="Option B"
                      value={lessonForm.preQuizOpt1}
                      onChange={(e) =>
                        setLessonForm({ ...lessonForm, preQuizOpt1: e.target.value })
                      }
                    />
                    <Input
                      placeholder="Option C"
                      value={lessonForm.preQuizOpt2}
                      onChange={(e) =>
                        setLessonForm({ ...lessonForm, preQuizOpt2: e.target.value })
                      }
                    />
                  </div>
                  <Select
                    value={String(lessonForm.preQuizCorrect)}
                    onChange={(e) =>
                      setLessonForm({
                        ...lessonForm,
                        preQuizCorrect: Number(e.target.value),
                      })
                    }
                    className="h-8 text-xs"
                  >
                    <option value="0">Correct: Option A</option>
                    <option value="1">Correct: Option B</option>
                    <option value="2">Correct: Option C</option>
                  </Select>
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={lessonForm.isFreePreview}
                onChange={(e) =>
                  setLessonForm({ ...lessonForm, isFreePreview: e.target.checked })
                }
                className="h-4 w-4 accent-teal-600 rounded"
              />
              Allow as Free Preview Lesson on Public Course Page
            </label>
            <Button type="submit" className="w-full">
              {editingLesson ? "Save Lesson Changes" : "Add Lesson"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-50/70 p-3 text-xs dark:bg-teal-950/40">
              <span>
                Passing Score: <strong>{managedQuiz.passingScore}%</strong> · Time Limit:{" "}
                <strong>{managedQuiz.timeLimitMinutes} mins</strong>
              </span>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  className="w-20 h-7 text-xs"
                  value={managedQuiz.passingScore}
                  onChange={(e) =>
                    updateQuizSettings(
                      managedQuiz._id,
                      Number(e.target.value),
                      managedQuiz.timeLimitMinutes
                    )
                  }
                />
                <span className="text-[11px] text-slate-500">% to pass</span>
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
              if (!quizManagerModId || !quizForm.question || !quizForm.opt0 || !quizForm.opt1)
                return;
              const options = [
                quizForm.opt0,
                quizForm.opt1,
                quizForm.opt2,
                quizForm.opt3,
              ].filter(Boolean);
              if (editingQuestionId && managedQuiz) {
                updateQuizQuestion(managedQuiz._id, editingQuestionId, {
                  question: quizForm.question,
                  options,
                  correctIndex: Number(quizForm.correctIndex),
                  explanation: quizForm.explanation || "Verified by FETA Mentor.",
                });
                setEditingQuestionId(null);
                toast.success("MCQ Question updated!");
              } else {
                addQuizQuestion({
                  courseId: activeCourse._id,
                  moduleId: quizManagerModId,
                  question: quizForm.question,
                  options,
                  correctIndex: Number(quizForm.correctIndex),
                  explanation: quizForm.explanation || "Verified by FETA Mentor.",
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
    </AppShell>
  );
}
