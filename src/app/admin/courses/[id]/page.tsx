"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Layers,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { Avatar, AvatarStack } from "@/components/shared/Avatar";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormatBadge } from "@/components/shared/CourseCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { CourseForm } from "@/components/admin/CourseForm";
import { SyllabusEditor } from "@/components/admin/SyllabusEditor";
import { CurriculumStudio } from "@/components/admin/courses/CurriculumStudio";
import { QuizManagerDialog } from "@/components/admin/courses/QuizManagerDialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { formatDayRange, getCourseFormat } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { cn, formatINR, safeUrl, plural } from "@/lib/utils";
import { useCategoryName } from "@/hooks/useCategoryName";

type StudioTab = "curriculum" | "syllabus" | "quizzes" | "students";

function CourseManagementContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    courses,
    modules,
    lessons,
    quizzes,
    assessments,
    syllabi,
    batches,
    students,
    faculty,
    activeFaculty,
    hydrated,
    getStudentCourseIds,
    getCourseProgress,
  } = useLMS();
  const { catalogue } = useServices();
  const { perform, pending } = usePerform();
  const categoryOf = useCategoryName();

  const { values, setValues } = useQueryState(["tab"] as const);
  const tab: StudioTab =
    values.tab === "syllabus" || values.tab === "quizzes" || values.tab === "students"
      ? values.tab
      : "curriculum";

  const canEdit = !activeFaculty;
  const [courseModal, setCourseModal] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [quizModalModId, setQuizModalModId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const course = courses.find((c) => c._id === params.id || c.slug === params.id);
  useDocumentTitle(course?.title);

  if (!course && !hydrated) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-28 rounded-2xl bg-slate-200/70 animate-pulse motion-reduce:animate-none dark:bg-slate-800" />
        <div className="h-64 rounded-2xl bg-slate-200/50 animate-pulse motion-reduce:animate-none dark:bg-slate-800/60" />
      </div>
    );
  }

  if (!course) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Course not found"
        description="This course may have been removed or the URL is incorrect."
        action={
          <Link href="/admin/courses" className={buttonVariants({ size: "sm", variant: "outline" })}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Courses
          </Link>
        }
      />
    );
  }

  const courseModules = modules
    .filter((m) => m.courseId === course._id)
    .sort((a, b) => a.order - b.order);
  const courseLessons = lessons.filter((l) => l.courseId === course._id);
  const courseSyllabus = syllabi.find((s) => s.courseId === course._id);
  const courseAssessments = assessments.filter((a) => a.courseId === course._id);
  const assignedBatches = batches.filter((b) =>
    (b.assignedCourseIds || []).includes(course._id)
  );
  const enrolledStudents = students.filter((s) =>
    getStudentCourseIds(s._id).includes(course._id)
  );
  const trainers = faculty.filter((f) => (course.facultyIds ?? []).includes(f._id));
  const safeSyllabusPdf = courseSyllabus?.syllabusPdfUrl
    ? safeUrl(courseSyllabus.syllabusPdfUrl, { allowRelative: true, allowBlob: true })
    : "";

  const tabs: { key: StudioTab; label: string; count?: number; icon: typeof Layers }[] = [
    { key: "curriculum", label: "Curriculum", count: courseModules.length, icon: Layers },
    { key: "syllabus", label: "Syllabus", count: courseSyllabus?.days.length ?? 0, icon: FileText },
    { key: "quizzes", label: "Quizzes & Assessments", count: courseModules.length + courseAssessments.length, icon: HelpCircle },
    { key: "students", label: "Batches & Students", count: enrolledStudents.length, icon: Users },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Top Header */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/admin/courses"
                  className={`${buttonVariants({ variant: "ghost", size: "sm" })} -ml-2`}
                >
                  <ArrowLeft className="h-4 w-4" /> All Courses
                </Link>
                <FormatBadge format={getCourseFormat(course)} />
                <Badge variant="secondary">{categoryOf(course)}</Badge>
                <Badge variant="outline">{course.level}</Badge>
                <Badge variant={course.published ? "success" : "warning"}>
                  {course.published ? "Published" : "Draft"}
                </Badge>
                <button
                  type="button"
                  disabled={!canEdit || pending}
                  onClick={() => {
                    const nextMode =
                      course.progressionMode === "sequential" ? "flexible" : "sequential";
                    void perform(
                      () => catalogue.updateCourse(course._id, { progressionMode: nextMode }),
                      `Course progression set to ${nextMode.toUpperCase()}`
                    );
                  }}
                  className="cursor-pointer disabled:cursor-default"
                  title="Click to toggle Sequential vs Flexible student navigation"
                >
                  <Badge variant="outline" className="uppercase">
                    {course.progressionMode === "sequential"
                      ? "🔒 Sequential Flow"
                      : "🔓 Flexible Flow"}
                  </Badge>
                </button>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl text-slate-900 dark:text-white">
                {course.title}
              </h1>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {getCourseFormat(course) === "offline"
                  ? "Offline classroom: ₹0 registration, fee paid later"
                  : getCourseFormat(course) === "live"
                  ? "Live online classes in a batch: full fee upfront"
                  : "Recorded: full fee upfront for instant access"}{" "}
                · Price:{" "}
                <strong className="text-teal-600">{formatINR(course.offerPrice)}</strong>
                {" "}· {plural(courseModules.length, "Module")} · {plural(courseLessons.length, "Lesson")} ·{" "}
                {plural(enrolledStudents.length, "Student")} · Split {course.methodologySplit.theory}/
                {course.methodologySplit.practical}/{course.methodologySplit.live}
              </p>

              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                {trainers.length > 0 ? (
                  <>
                    <AvatarStack people={trainers} max={5} size="sm" />
                    <span>{trainers.map((f) => f.name).join(", ")}</span>
                  </>
                ) : (
                  <span className="font-semibold text-amber-600">No trainer assigned yet</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/courses/${course._id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ExternalLink className="h-3.5 w-3.5" /> Public Page
              </Link>
              {canEdit && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setCourseModal(true)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit Course
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setSyllabusOpen(true)}>
                    <FileText className="h-3.5 w-3.5" /> Edit Syllabus
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => perform(() => catalogue.toggleCoursePublish(course._id), "Course visibility updated")}
                  >
                    {course.published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Unpublish
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Publish
                      </>
                    )}
                  </Button>
                  {courses.length > 1 && (
                    <Button
                      variant="destructive"
                      size="sm"
                      aria-label={`Delete ${course.title}`}
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Tab Bar */}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setValues({ tab: t.key === "curriculum" ? "" : t.key })}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer",
                    active
                      ? "bg-teal-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                  {t.count !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px]",
                        active
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                      )}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Tab Content */}
      {tab === "curriculum" && <CurriculumStudio course={course} canEdit={canEdit} />}

      {tab === "syllabus" && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-base">Official Course Syllabus</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                {courseSyllabus?.tagline || "Manage day-by-day syllabus topics, outcomes, and PDF workbook."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {safeSyllabusPdf && (
                <a
                  href={safeSyllabusPdf}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Syllabus PDF
                </a>
              )}
              {canEdit && (
                <Button size="sm" onClick={() => setSyllabusOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit Syllabus
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-5">
            {courseSyllabus ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Theory Days</p>
                    <p className="mt-1 text-xl font-extrabold">{courseSyllabus.theoryDays}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Practical Days</p>
                    <p className="mt-1 text-xl font-extrabold text-teal-600">{courseSyllabus.practicalDays}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Support Days</p>
                    <p className="mt-1 text-xl font-extrabold">{courseSyllabus.supportDays}</p>
                  </div>
                </div>

                {courseSyllabus.days.length === 0 ? (
                  <p className="text-xs text-slate-500">No syllabus days added yet. Click &ldquo;Edit Syllabus&rdquo; to add days.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                        <tr>
                          <th className="px-4 py-3">Day</th>
                          <th className="px-4 py-3">Topic</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {courseSyllabus.days.map((d) => (
                          <tr key={`${d.day}-${d.title}`}>
                            <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                              {formatDayRange(d)}
                            </td>
                            <td className="px-4 py-3 font-semibold">{d.title}</td>
                            <td className="px-4 py-3">
                              <Badge variant="secondary" className="uppercase text-[10px]">
                                {d.label || d.kind}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-slate-500">{d.summary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon={FileText}
                title="No syllabus configured yet"
                description="Create a structured day-by-day syllabus and attach an official PDF."
                action={
                  canEdit ? (
                    <Button size="sm" onClick={() => setSyllabusOpen(true)}>
                      <Pencil className="h-3.5 w-3.5" /> Create Syllabus
                    </Button>
                  ) : undefined
                }
              />
            )}
          </CardContent>
        </Card>
      )}

      {tab === "quizzes" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Module Quizzes ({courseModules.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {courseModules.length === 0 ? (
                <p className="text-xs text-slate-500">Add modules in the Curriculum tab first.</p>
              ) : (
                courseModules.map((mod) => {
                  const q = quizzes.find((x) => x.moduleId === mod._id);
                  return (
                    <div
                      key={mod._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">{mod.title}</p>
                        <p className="mt-0.5 text-slate-500">
                          {q ? `${plural(q.questions.length, "Question")} · Pass ${q.passingScore}% · ${q.timeLimitMinutes}m` : "0 Questions configured"}
                        </p>
                      </div>
                      {canEdit && (
                        <Button size="sm" variant="mint" onClick={() => setQuizModalModId(mod._id)}>
                          <HelpCircle className="h-3.5 w-3.5" /> Manage Quiz
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Rubric Assessments ({courseAssessments.length})</CardTitle>
              <Link href="/admin/assessments" className={buttonVariants({ size: "sm", variant: "outline" })}>
                <ClipboardCheck className="h-3.5 w-3.5" /> Assessments Studio
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {courseAssessments.length === 0 ? (
                <p className="text-xs text-slate-500">No rubric assessments linked to this course yet.</p>
              ) : (
                courseAssessments.map((a) => (
                  <div
                    key={a._id}
                    className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-slate-900 dark:text-white">{a.title}</p>
                      <Badge variant="secondary">Pass {a.passingScore}%</Badge>
                    </div>
                    <p className="mt-1 text-slate-500">
                      Day {a.dayNumber} · {a.rubricItems.length} rubric checkpoints
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "students" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">Assigned Batches ({assignedBatches.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {assignedBatches.length === 0 ? (
                <p className="text-xs text-slate-500">No batches assigned to this course yet.</p>
              ) : (
                assignedBatches.map((b) => (
                  <div
                    key={b._id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-teal-600">{b.code}</p>
                      <p className="font-semibold truncate">{b.name}</p>
                    </div>
                    <Link
                      href={`/admin/batches/${b._id}`}
                      className={buttonVariants({ size: "sm", variant: "outline" })}
                    >
                      Open Batch
                    </Link>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Enrolled Students ({enrolledStudents.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {enrolledStudents.length === 0 ? (
                <p className="text-xs text-slate-500">No students enrolled in this course yet.</p>
              ) : (
                enrolledStudents.map((s) => {
                  const pct = getCourseProgress(s._id, course._id).percentage;
                  return (
                    <div
                      key={s._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={s.name} photoUrl={s.photoUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{s.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{s.rollNo}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="w-24">
                          <div className="flex justify-between text-[10px] font-semibold mb-1">
                            <span>Progress</span>
                            <span>{pct}%</span>
                          </div>
                          <Progress value={pct} />
                        </div>
                        <Link
                          href={`/admin/students/${s._id}`}
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          360° Profile
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <CourseForm open={courseModal} onOpenChange={setCourseModal} course={course} />
      <SyllabusEditor open={syllabusOpen} onOpenChange={setSyllabusOpen} course={course} />
      <QuizManagerDialog
        courseId={course._id}
        moduleId={quizModalModId}
        onClose={() => setQuizModalModId(null)}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${course.title}"?`}
        description={`Its modules, lessons, quizzes and syllabus are deleted for good.${
          enrolledStudents.length ? ` ${enrolledStudents.length} enrolled student(s) will lose access.` : ""
        } To hide it from the website, use Unpublish instead.`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const res = await perform(() => catalogue.deleteCourse(course._id), "Course removed");
          if (res.ok) router.push("/admin/courses");
        }}
      />
    </div>
  );
}

export default function AdminCourseManagementPage() {
  return (
    <>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading course studio...</div>}>
        <CourseManagementContent />
      </Suspense>
    </>
  );
}
