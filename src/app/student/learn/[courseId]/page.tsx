"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  HelpCircle,
  Lock,
  Menu,
  PlayCircle,
  Send,
  Wrench,
} from "lucide-react";
import { Drawer } from "vaul";
import { UniversalVideoPlayer } from "@/components/shared/UniversalVideoPlayer";
import { PdfViewer } from "@/components/shared/PdfViewer";
import { RichNotesRenderer } from "@/components/shared/RichNotesRenderer";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { LessonTools } from "@/components/student/LessonTools";
import { FieldError } from "@/components/shared/FieldError";
import { validateUrl } from "@/lib/validation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useAction } from "@/hooks/useAction";
import { useServices } from "@/services";
import { Course, CourseModule, FORMAT_LABEL, getCourseFormat, Lesson, LessonStepType, toISODate, type UploadedFile } from "@/data";
import { cn, DynamicLessonStep, formatDate, getLessonSteps, plural, safeUrl } from "@/lib/utils";
import { FileAttachments, FileList } from "@/components/shared/FileAttachments";
import { toast } from "sonner";
import { API_LEARNING } from "@/lib/demo";
import { useCategoryName } from "@/hooks/useCategoryName";

const stepIconMap: Record<LessonStepType, typeof PlayCircle> = {
  prequiz: HelpCircle,
  video: PlayCircle,
  pdf: FileText,
  notes: BookOpen,
  practical: Wrench,
};

function DynamicCurriculumSidebar({
  courseMods,
  courseLessons,
  activeStudentId,
  completedLessonIds,
  completedStepIds,
  currentLessonId,
  currentStepKey,
  isSequential,
  unlockedStepKeys,
  isModuleUnlockedForStudent,
  onSelectStep,
}: {
  courseMods: CourseModule[];
  courseLessons: Lesson[];
  activeStudentId: string;
  completedLessonIds: string[];
  completedStepIds: string[];
  currentLessonId?: string;
  currentStepKey?: string;
  isSequential: boolean;
  unlockedStepKeys: Set<string>;
  isModuleUnlockedForStudent: (
    moduleId: string,
    studentId: string
  ) => { unlocked: boolean; reason: string };
  onSelectStep: (lessonId: string, stepKey: string, stepType: LessonStepType) => void;
}) {
  const { getQuizAccess } = useLMS();
  const [expandedLessons, setExpandedLessons] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Course Curriculum
        </span>
        <Badge variant={isSequential ? "warning" : "default"} className="text-[10px]">
          {isSequential ? "Sequential" : "Flexible"}
        </Badge>
      </div>

      {courseMods.map((mod) => {
        const lockState = isModuleUnlockedForStudent(mod._id, activeStudentId);
        const modLessons = courseLessons
          .filter((l) => l.moduleId === mod._id)
          .sort((a, b) => a.order - b.order);
        const quiz = getQuizAccess(activeStudentId, mod._id);

        return (
          <div key={mod._id} className="space-y-1.5">
            <div className="px-2 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                  {mod.title}
                </p>
                {!lockState.unlocked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
              </div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {mod.dayRange}
              </span>
            </div>

            <div className="space-y-1.5">
              {modLessons.map((les) => {
                const lesSteps = getLessonSteps(les);
                const lesDone =
                  completedLessonIds.includes(les._id) ||
                  (lesSteps.length > 0 &&
                    lesSteps.every((s) => completedStepIds.includes(s.key)));
                const isSelectedLesson = currentLessonId === les._id;
                const isExpanded =
                  expandedLessons[les._id] !== undefined
                    ? expandedLessons[les._id]
                    : isSelectedLesson;

                return (
                  <div
                    key={les._id}
                    className="rounded-xl border border-slate-200/70 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <button
                      type="button"
                      disabled={!lockState.unlocked}
                      onClick={() => {
                        if (!lockState.unlocked) {
                          toast.warning(lockState.reason);
                          return;
                        }
                        setExpandedLessons((prev) => ({
                          ...prev,
                          [les._id]: !isExpanded,
                        }));
                        const firstStep = lesSteps[0];
                        if (firstStep) {
                          if (isSequential && !unlockedStepKeys.has(firstStep.key)) {
                            toast.warning("Complete the previous lesson steps first.");
                            return;
                          }
                          onSelectStep(les._id, firstStep.key, firstStep.type);
                        }
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-all cursor-pointer",
                        !lockState.unlocked && "opacity-50 cursor-not-allowed",
                        isSelectedLesson
                          ? "bg-teal-600 text-white font-semibold shadow-sm"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {lesDone ? (
                          <CheckCircle2
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              isSelectedLesson ? "text-white" : "text-emerald-500"
                            )}
                          />
                        ) : (
                          <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{les.title}</span>
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      )}
                    </button>

                    {/* Dynamic Resource Sub-Sidebar */}
                    {lockState.unlocked && isExpanded && lesSteps.length > 0 && (
                      <div className="space-y-1 p-2 pl-4 border-t border-slate-200/70 dark:border-slate-800">
                        {lesSteps.map((step) => {
                          const Icon = stepIconMap[step.type];
                          const stepDone =
                            completedStepIds.includes(step.key) ||
                            completedLessonIds.includes(les._id);
                          const stepUnlocked =
                            !isSequential || unlockedStepKeys.has(step.key);
                          const activeStep = currentStepKey === step.key;

                          return (
                            <button
                              key={step.key}
                              type="button"
                              onClick={() => {
                                if (!stepUnlocked) {
                                  toast.warning(
                                    "Complete the previous step first (Sequential Mode)"
                                  );
                                  return;
                                }
                                onSelectStep(les._id, step.key, step.type);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition-all cursor-pointer",
                                !stepUnlocked &&
                                  "opacity-55 text-slate-400 cursor-not-allowed",
                                activeStep
                                  ? "bg-teal-100 text-teal-900 font-bold dark:bg-teal-950 dark:text-teal-200"
                                  : stepUnlocked
                                  ? "text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800"
                                  : ""
                              )}
                            >
                              <span className="flex items-center gap-2 truncate">
                                {!stepUnlocked ? (
                                  <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                                ) : stepDone ? (
                                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                                ) : (
                                  <Icon className="h-3 w-3 shrink-0 text-teal-600" />
                                )}
                                <span className="truncate">{step.label}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {quiz.quiz && lockState.unlocked && (
                <div className="pt-1">
                  {!quiz.allowed && !quiz.passed ? (
                    <button
                      type="button"
                      title={quiz.reason}
                      onClick={() => toast.warning(quiz.reason)}
                      className="w-full flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900"
                    >
                      <Lock className="h-3.5 w-3.5 text-amber-500" /> Take Module Quiz
                    </button>
                  ) : (
                    <Link
                      href={`/student/quiz/${mod._id}`}
                      className={`${buttonVariants({ size: "sm", variant: "mint" })} w-full justify-start`}
                    >
                      {quiz.passed ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Quiz passed · {quiz.best}%
                        </>
                      ) : (
                        <>
                          <HelpCircle className="h-3.5 w-3.5" /> {quiz.attemptsUsed ? "Retry Module Quiz" : "Take Module Quiz"}
                        </>
                      )}
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Guards the player: unknown course → not found, not enrolled → in-panel preview. */
function LessonViewerContent() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { courses, activeStudent, isStudentEnrolledInCourse, hydrated } = useLMS();
  const course = courses.find((c) => c._id === params.courseId);
  const enrolled = course ? isStudentEnrolledInCourse(activeStudent._id, course._id) : false;

  // Wait for the saved browser state (active student) before deciding.
  useEffect(() => {
    if (hydrated && course && !enrolled) router.replace(`/student/explore/${course._id}`);
  }, [hydrated, course, enrolled, router]);

  if (!hydrated) return null;

  if (!course) {
    return (
      <>
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <h1 className="text-lg font-bold">Course not found</h1>
          <p className="mt-1 text-sm text-slate-500">This course doesn&apos;t exist or was removed.</p>
          <Link href="/student/courses" className={`${buttonVariants({ size: "sm" })} mt-4`}>
            Back to My Courses
          </Link>
        </div>
      </>
    );
  }
  if (!enrolled) {
    return (
      <>
        <p className="p-8 text-sm text-slate-500">Opening course preview…</p>
      </>
    );
  }
  // A new ?lesson= link (notification, Today plan) opens that lesson even when this course is already open.
  return (
    <LessonViewerInner
      key={`${course._id}-${activeStudent._id}-${searchParams.get("lesson") ?? ""}`}
      course={course}
    />
  );
}

function LessonViewerInner({ course }: { course: Course }) {
  useDocumentTitle(course.title);
  const searchParams = useSearchParams();
  const {
    activeStudent,
    modules,
    lessons,
    submissions,
    isModuleUnlockedForStudent,
    getPracticalDueDate,
    getQuizAccess,
    getCourseProgress,
    activeProgress,
  } = useLMS();
  const { learning } = useServices();
  const sendPractical = useAction(learning.submitPractical);
  const categoryOf = useCategoryName();
  const [confirmPracticalOpen, setConfirmPracticalOpen] = useState(false);
  const isRecorded = getCourseFormat(course) === "recorded";
  const isSequential = (course.progressionMode || "sequential") === "sequential";

  const courseMods = useMemo(
    () =>
      modules
        .filter((m) => m.courseId === course._id)
        .sort((a, b) => a.order - b.order),
    [modules, course._id]
  );

  const courseLessons = useMemo(
    () => lessons.filter((l) => l.courseId === course._id),
    [lessons, course._id]
  );

  // Build ordered flat list of all unlocked module steps
  const orderedSteps = useMemo(() => {
    const list: { lesson: Lesson; step: DynamicLessonStep }[] = [];
    for (const mod of courseMods) {
      if (!isModuleUnlockedForStudent(mod._id, activeStudent._id).unlocked) continue;
      const modLessons = courseLessons
        .filter((l) => l.moduleId === mod._id)
        .sort((a, b) => a.order - b.order);
      for (const les of modLessons) {
        for (const step of getLessonSteps(les)) {
          list.push({ lesson: les, step });
        }
      }
    }
    return list;
  }, [courseMods, courseLessons, activeStudent._id, isModuleUnlockedForStudent]);

  // Compute which step keys are unlocked in sequential mode
  const unlockedStepKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of orderedSteps) {
      set.add(item.step.key);
      const isDone =
        activeProgress.completedStepIds.includes(item.step.key) ||
        activeProgress.completedLessonIds.includes(item.lesson._id);
      if (isSequential && !isDone) {
        break; // Stop unlocking after first incomplete step
      }
    }
    return set;
  }, [orderedSteps, activeProgress.completedStepIds, activeProgress.completedLessonIds, isSequential]);

  const firstIncomplete =
    orderedSteps.find(
      (item) =>
        !activeProgress.completedStepIds.includes(item.step.key) &&
        !activeProgress.completedLessonIds.includes(item.lesson._id)
    ) || orderedSteps[0];

  // Start at ?lesson= (from course details), else where a recorded lesson was left, else the first open step.
  const startAt = (() => {
    const requested = searchParams.get("lesson");
    // In sequential courses a link can't skip ahead of the student's first open step.
    const fromUrl = requested
      ? orderedSteps.find(
          (o) => o.lesson._id === requested && (!isSequential || unlockedStepKeys.has(o.step.key))
        )
      : undefined;
    if (fromUrl) return { lessonId: fromUrl.lesson._id, step: fromUrl.step.type };
    const saved = Object.entries(activeProgress.lessonProgress ?? {})
      // A finished lesson is not the place to resume while another one is open.
      .filter(
        ([id]) =>
          courseLessons.some((l) => l._id === id) &&
          (!activeProgress.completedLessonIds.includes(id) ||
            !firstIncomplete ||
            activeProgress.completedLessonIds.includes(firstIncomplete.lesson._id))
      )
      .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt))[0];
    if (isRecorded && saved && orderedSteps.some((o) => o.lesson._id === saved[0])) {
      return { lessonId: saved[0], step: saved[1].step ?? "video" };
    }
    return {
      lessonId: firstIncomplete?.lesson._id || orderedSteps[0]?.lesson._id || "",
      step: firstIncomplete?.step.type || orderedSteps[0]?.step.type || ("notes" as LessonStepType),
    };
  })();
  const [activeLessonId, setActiveLessonId] = useState(startAt.lessonId);
  const [activeStepType, setActiveStepType] = useState<LessonStepType>(startAt.step);

  // With the API the lesson body comes from the server, which checks the module is unlocked.
  useEffect(() => {
    if (!API_LEARNING || !activeLessonId) return;
    void learning.openLesson(activeLessonId).then((res) => {
      if (!res.ok && res.error.code !== "unavailable") toast.error(res.error.message);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLessonId]);

  // Remember where a recorded lesson was left so Home can offer "Continue watching".
  useEffect(() => {
    if (!isRecorded || !activeLessonId) return;
    const prev = activeProgress.lessonProgress?.[activeLessonId];
    if (prev?.step === activeStepType) return;
    void learning.saveLessonProgress(activeLessonId, {
      step: activeStepType,
      watchedPercent: prev?.watchedPercent ?? 0,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLessonId, activeStepType, isRecorded]);

  const [preQuizChoice, setPreQuizChoice] = useState<number | null>(null);
  const [projectUrl, setProjectUrl] = useState("");
  const [practicalFiles, setPracticalFiles] = useState<UploadedFile[]>([]);
  const [urlError, setUrlError] = useState("");
  const [notes, setNotes] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const unlockedLessonIds = useMemo(
    () => new Set(orderedSteps.map((o) => o.lesson._id)),
    [orderedSteps]
  );
  const currentLesson =
    (unlockedLessonIds.has(activeLessonId)
      ? courseLessons.find((l) => l._id === activeLessonId)
      : undefined) || orderedSteps[0]?.lesson;
  const currentSteps = useMemo(
    () => (currentLesson ? getLessonSteps(currentLesson) : []),
    [currentLesson]
  );

  const activeStep =
    currentSteps.find((s) => s.type === activeStepType) || currentSteps[0];

  const currentStepIdx = activeStep
    ? orderedSteps.findIndex((o) => o.step.key === activeStep.key)
    : -1;
  const prevStepItem = currentStepIdx > 0 ? orderedSteps[currentStepIdx - 1] : null;
  const nextStepItem =
    currentStepIdx >= 0 && currentStepIdx < orderedSteps.length - 1
      ? orderedSteps[currentStepIdx + 1]
      : null;

  const isStepDone =
    activeStep && currentLesson
      ? activeProgress.completedStepIds.includes(activeStep.key) ||
        activeProgress.completedLessonIds.includes(currentLesson._id)
      : false;

  const existingSub = currentLesson
    ? submissions.find(
        (s) =>
          s.studentId === activeStudent._id && s.lessonId === currentLesson._id
      )
    : undefined;

  // Each lesson starts with its own practical form; a task sent back opens with what was submitted.
  const practicalKey = `${currentLesson?._id ?? ""}:${existingSub?.status ?? ""}`;
  const [prevPracticalKey, setPrevPracticalKey] = useState("");
  if (practicalKey !== prevPracticalKey) {
    setPrevPracticalKey(practicalKey);
    const redo = existingSub?.status === "needs_revision";
    setProjectUrl(redo ? existingSub.projectUrl : "");
    setPracticalFiles(redo ? existingSub.files ?? [] : []);
    setNotes(redo ? existingSub.notes : "");
    setUrlError("");
  }

  // What comes after the last step of a module: its quiz, then (at the very end) the certificate.
  const endOfModule = !nextStepItem || nextStepItem.lesson.moduleId !== currentLesson?.moduleId;
  const moduleQuiz = currentLesson ? getQuizAccess(activeStudent._id, currentLesson.moduleId) : undefined;
  const quizIsNext = Boolean(endOfModule && isStepDone && moduleQuiz?.allowed && !moduleQuiz.passed);
  const courseDone = !nextStepItem && getCourseProgress(activeStudent._id, course._id).percentage === 100;

  const handleCompleteAndContinue = (bypassGate = false) => {
    if (!currentLesson || !activeStep) return;
    if (!bypassGate) {
      if (activeStep.type === "practical" && !existingSub) {
        toast.warning("Please submit your Practical Project URL below first!");
        return;
      }
      if (activeStep.type === "prequiz" && !isStepDone) {
        toast.warning("Please answer the Pre-Quiz below to complete this step!");
        return;
      }
    }
    void learning.markStepComplete(
      currentLesson._id,
      activeStep.key,
      currentSteps.map((s) => s.key)
    );
    if (activeStep.type === "video") {
      void learning.saveLessonProgress(currentLesson._id, { step: "video", watchedPercent: 100 });
    }
    toast.success(`Completed: ${activeStep.label}`);
    if (nextStepItem) {
      setActiveLessonId(nextStepItem.lesson._id);
      setActiveStepType(nextStepItem.step.type);
      setPreQuizChoice(null);
    }
  };

  const handlePracticalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentLesson) return;
    // A link or at least one attached file.
    const urlErr = validateUrl(projectUrl, practicalFiles.length === 0);
    if (urlErr) {
      setUrlError(urlErr);
      toast.error(urlErr);
      return;
    }
    setUrlError("");
    setConfirmPracticalOpen(true);
  };

  const executePracticalSubmit = async () => {
    if (!currentLesson) return;
    const res = await sendPractical.run({
      lessonId: currentLesson._id,
      projectUrl: projectUrl.trim(),
      notes: notes.trim(),
      files: practicalFiles,
    });
    setConfirmPracticalOpen(false);
    if (!res.ok) return;
    toast.success(res.data.resubmitted ? "Updated project resubmitted for faculty review!" : "Practical submitted for faculty review!");
    setProjectUrl("");
    setPracticalFiles([]);
    setNotes("");
    handleCompleteAndContinue(true);
  };

  return (
    <>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href={`/student/courses/${course._id}`}
              className="mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-teal-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Course details
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{categoryOf(course)}</Badge>
              <Badge variant={getCourseFormat(course) === "offline" ? "secondary" : "default"}>
                {FORMAT_LABEL[getCourseFormat(course)]}
                {getCourseFormat(course) === "offline"
                  ? " · Notes, PDF & Practicals"
                  : getCourseFormat(course) === "live"
                  ? " · Live classes, recordings & Practicals"
                  : " · Self-paced video & Practicals"}
              </Badge>
            </div>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">
              {course.title}
            </h1>
          </div>

          <div className="lg:hidden">
            <Drawer.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
              <Drawer.Trigger asChild>
                <Button variant="outline" size="sm">
                  <Menu className="h-4 w-4" /> Curriculum
                </Button>
              </Drawer.Trigger>
              <Drawer.Portal>
                <Drawer.Overlay className="fixed inset-0 z-50 bg-black/50" />
                <Drawer.Content className="fixed bottom-0 inset-x-0 z-50 max-h-[82vh] overflow-y-auto rounded-t-3xl bg-white p-5 dark:bg-slate-900">
                  <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-300" />
                  <DynamicCurriculumSidebar
                    courseMods={courseMods}
                    courseLessons={courseLessons}
                    activeStudentId={activeStudent._id}
                    completedLessonIds={activeProgress.completedLessonIds}
                    completedStepIds={activeProgress.completedStepIds}
                    currentLessonId={currentLesson?._id}
                    currentStepKey={activeStep?.key}
                    isSequential={isSequential}
                    unlockedStepKeys={unlockedStepKeys}
                    isModuleUnlockedForStudent={isModuleUnlockedForStudent}
                    onSelectStep={(lid, _key, stype) => {
                      setActiveLessonId(lid);
                      setActiveStepType(stype);
                      setPreQuizChoice(null);
                      setDrawerOpen(false);
                    }}
                  />
                </Drawer.Content>
              </Drawer.Portal>
            </Drawer.Root>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Desktop Dynamic Sub-Sidebar */}
          <aside className="hidden lg:block lg:sticky lg:top-20 lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 max-h-[calc(100vh-6.5rem)] overflow-y-auto dark:border-slate-800 dark:bg-slate-900">
            <DynamicCurriculumSidebar
              courseMods={courseMods}
              courseLessons={courseLessons}
              activeStudentId={activeStudent._id}
              completedLessonIds={activeProgress.completedLessonIds}
              completedStepIds={activeProgress.completedStepIds}
              currentLessonId={currentLesson?._id}
              currentStepKey={activeStep?.key}
              isSequential={isSequential}
              unlockedStepKeys={unlockedStepKeys}
              isModuleUnlockedForStudent={isModuleUnlockedForStudent}
              onSelectStep={(lid, _key, stype) => {
                setActiveLessonId(lid);
                setActiveStepType(stype);
                setPreQuizChoice(null);
              }}
            />
          </aside>

          {/* Main Stage */}
          <div className="lg:col-span-8 space-y-5">
            {currentLesson && activeStep ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="default" className="uppercase">
                        Day {currentLesson.dayNumber} · {currentLesson.methodologyTag}
                      </Badge>
                      <Badge variant="secondary">{activeStep.label}</Badge>
                    </div>
                    <h2 className="mt-2 text-lg font-extrabold sm:text-xl leading-snug">
                      {currentLesson.title}
                    </h2>
                  </div>

                  <Button
                    className="shrink-0"
                    variant={isStepDone ? "mint" : "default"}
                    onClick={() => handleCompleteAndContinue()}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isStepDone
                      ? "Step Completed"
                      : activeStep.type === "practical" && !existingSub
                      ? "Submit Project Below"
                      : activeStep.type === "prequiz"
                      ? "Answer Pre-Quiz Below"
                      : "Complete & Continue"}
                  </Button>
                </div>

                <LessonTools key={currentLesson._id} lesson={currentLesson} />

                {/* Dynamic Stage Content */}
                {activeStep.type === "prequiz" && currentLesson.preQuiz && (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5 space-y-4 dark:border-teal-900 dark:bg-teal-950/30">
                    <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      Lesson Warm-Up Pre-Quiz
                    </p>
                    <h3 className="text-base font-bold">
                      {currentLesson.preQuiz.question}
                    </h3>
                    <div className="space-y-2">
                      {currentLesson.preQuiz.options.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPreQuizChoice(idx)}
                          className={cn(
                            "w-full rounded-xl border p-3 text-left text-xs font-semibold transition-all cursor-pointer",
                            preQuizChoice === idx
                              ? "border-teal-600 bg-white shadow-sm dark:bg-slate-900"
                              : "border-slate-200 bg-white/60 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50"
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    <Button
                      disabled={preQuizChoice === null}
                      onClick={() => {
                        if (preQuizChoice === currentLesson.preQuiz?.correctIndex) {
                          handleCompleteAndContinue(true);
                        } else {
                          toast.error("Not quite! Try another option.");
                        }
                      }}
                    >
                      Verify & Unlock Next Step
                    </Button>
                  </div>
                )}

                {activeStep.type === "video" && (
                  <UniversalVideoPlayer
                    url={currentLesson.videoUrl}
                    title={currentLesson.title}
                    thumbnailUrl={currentLesson.thumbnailUrl}
                  />
                )}

                {activeStep.type === "pdf" && (
                  <PdfViewer
                    url={currentLesson.pdfUrl}
                    title={currentLesson.pdfTitle}
                  />
                )}

                {activeStep.type === "notes" && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-slate-50 p-5 dark:bg-slate-950">
                      {currentLesson.content.trim() ? (
                        <RichNotesRenderer content={currentLesson.content} />
                      ) : (
                        <p className="text-sm text-slate-500">
                          {currentLesson.resources.length > 0
                            ? "Open the attached resources below."
                            : "No study material here yet. Your trainer covers this topic in class. Mark it complete when you have learnt it."}
                        </p>
                      )}
                    </div>
                    {currentLesson.resources
                      .filter((r) => r.label === "Lesson Visual / Image" && safeUrl(r.url, { allowBlob: true, allowRelative: true, allowImageData: true }))
                      .map((imgRes, idx) => (
                        <div
                          key={`${imgRes.url}-${idx}`}
                          className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={safeUrl(imgRes.url, { allowBlob: true, allowRelative: true, allowImageData: true })}
                            alt={currentLesson.title}
                            className="w-full max-h-72 object-cover"
                          />
                        </div>
                      ))}
                    {currentLesson.resources.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Attached Resources
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {currentLesson.resources.map((res, idx) => {
                            const href = safeUrl(res.url, { allowBlob: true, allowRelative: true });
                            if (!href) return null;
                            return (
                              <a
                                key={`${res.label}-${idx}`}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-semibold hover:border-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:border-slate-800"
                              >
                                <span>{res.label}</span>
                                <ExternalLink className="h-3.5 w-3.5 text-teal-600" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeStep.type === "practical" && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs dark:border-teal-900 dark:bg-teal-950/30">
                      <p className="font-bold text-teal-800 dark:text-teal-200">
                        Practical Assignment
                      </p>
                      <p className="mt-1 text-slate-700 dark:text-slate-300">
                        {currentLesson.practicalPrompt}
                      </p>
                      {(() => {
                        const due = existingSub?.dueDate ?? getPracticalDueDate(activeStudent._id, currentLesson._id);
                        if (!due) return null;
                        const overdue = !existingSub && toISODate(new Date()) > due;
                        return (
                          <p className={cn("mt-2 font-semibold", overdue ? "text-rose-600" : "text-slate-600 dark:text-slate-300")}>
                            {overdue ? `Overdue: it was due on ${formatDate(due)}. You can still submit; it will be marked late.` : `Due by ${formatDate(due)}`}
                          </p>
                        );
                      })()}
                    </div>

                    {existingSub && (
                      <div
                        className={cn(
                          "rounded-xl border p-3.5 text-xs space-y-1.5",
                          existingSub.status === "approved"
                            ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30"
                            : existingSub.status === "needs_revision"
                            ? "border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/30"
                            : "border-slate-200 dark:border-slate-800"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold">
                            Latest Submission {existingSub.attempt ? `(Attempt #${existingSub.attempt})` : ""}
                          </span>
                          <Badge
                            variant={
                              existingSub.status === "approved"
                                ? "success"
                                : existingSub.status === "needs_revision"
                                ? "destructive"
                                : "warning"
                            }
                          >
                            {existingSub.status === "needs_revision" ? "Needs Revision" : existingSub.status}
                          </Badge>
                        </div>
                        {existingSub.projectUrl && <p className="text-teal-600 truncate">{existingSub.projectUrl}</p>}
                        {existingSub.files?.length ? <FileList files={existingSub.files} /> : null}
                        {existingSub.late && <Badge variant="warning">Submitted late</Badge>}
                        {existingSub.adminFeedback && (
                          <p className="rounded-lg bg-white/80 p-2 text-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
                            <span className="font-bold">Faculty Feedback: </span>
                            {existingSub.adminFeedback}
                          </p>
                        )}
                      </div>
                    )}

                    {(!existingSub || existingSub.status === "needs_revision") && (
                      <form onSubmit={handlePracticalSubmit} className="space-y-3">
                        <div>
                          <label htmlFor="practical-url" className="text-xs font-semibold">
                            Project / Canva / Website URL {practicalFiles.length === 0 && "*"}
                          </label>
                          <Input
                            id="practical-url"
                            type="url"
                            placeholder="https://..."
                            value={projectUrl}
                            aria-invalid={urlError ? true : undefined}
                            onChange={(e) => {
                              setProjectUrl(e.target.value);
                              if (urlError) setUrlError("");
                            }}
                          />
                          <FieldError message={urlError} />
                        </div>
                        <div>
                          <p className="text-xs font-semibold">Files (optional)</p>
                          <p className="mb-1.5 text-[11px] text-slate-500">Screenshots or a PDF, up to 3. A link or a file is needed.</p>
                          <FileAttachments id="practical-files" files={practicalFiles} onChange={setPracticalFiles} />
                        </div>
                        <div>
                          <label htmlFor="practical-notes" className="text-xs font-semibold">Notes</label>
                          <Textarea
                            id="practical-notes"
                            placeholder="Describe what you built..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                          />
                        </div>
                        <Button type="submit">
                          <Send className="h-4 w-4" /> Submit & Complete Step
                        </Button>
                      </form>
                    )}
                  </div>
                )}

                {/* Sequential Step Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!prevStepItem}
                    onClick={() => {
                      if (!prevStepItem) return;
                      setActiveLessonId(prevStepItem.lesson._id);
                      setActiveStepType(prevStepItem.step.type);
                      setPreQuizChoice(null);
                    }}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Previous Step
                  </Button>

                  {quizIsNext && currentLesson && (
                    <Link href={`/student/quiz/${currentLesson.moduleId}`} className={buttonVariants({ size: "sm" })}>
                      <HelpCircle className="h-3.5 w-3.5" /> Take module quiz
                    </Link>
                  )}
                  {!quizIsNext && courseDone && (
                    <Link
                      href={`/student/courses/${course._id}?tab=certificate`}
                      className={buttonVariants({ size: "sm" })}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> All lessons done · See certificate
                    </Link>
                  )}
                  {!nextStepItem && isStepDone && !quizIsNext && !courseDone && (
                    <Link href={`/student/courses/${course._id}?tab=path`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                      See what unlocks next
                    </Link>
                  )}
                  {nextStepItem && <Button
                    size="sm"
                    variant={quizIsNext ? "outline" : "default"}
                    onClick={() => {
                      if (!nextStepItem) return;
                      if (isSequential && !unlockedStepKeys.has(nextStepItem.step.key)) {
                        toast.warning("Complete the current step first to unlock the next!");
                        return;
                      }
                      setActiveLessonId(nextStepItem.lesson._id);
                      setActiveStepType(nextStepItem.step.type);
                      setPreQuizChoice(null);
                    }}
                  >
                    Next Step <ArrowRight className="h-3.5 w-3.5" />
                  </Button>}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
                <BookOpen className="mx-auto mb-3 h-10 w-10 text-teal-600" />
                <h3 className="text-lg font-bold">No Lessons Unlocked Yet</h3>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  This course either has no lessons yet or its modules are currently locked. Check your module roadmap to unlock the next stage.
                </p>
                <Link
                  href={`/student/courses/${course._id}?tab=path`}
                  className={`${buttonVariants({ size: "sm" })} mt-4`}
                >
                  View Learning Path
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmPracticalOpen}
        onOpenChange={setConfirmPracticalOpen}
        title={existingSub?.status === "needs_revision" ? "Resubmit Practical Work?" : "Submit Practical Work?"}
        description={`Submit ${projectUrl || plural(practicalFiles.length, "file")} for Day ${currentLesson?.dayNumber || ""} review.`}
        confirmLabel={existingSub?.status === "needs_revision" ? "Resubmit Now" : "Submit Project"}
        destructive={false}
        onConfirm={executePracticalSubmit}
      />
    </>
  );
}

export default function LessonViewerPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading lesson viewer...</div>}>
      <LessonViewerContent />
    </Suspense>
  );
}
