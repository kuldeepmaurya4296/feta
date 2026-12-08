"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Lock,
  Megaphone,
  Plus,
  Save,
  Trash2,
  Unlock,
  Users,
  Video,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { MethodologyTag, UnlockRule, getBatchDayNumber, getSyllabus } from "@/data";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

function BatchContentManager() {
  const params = useParams<{ id: string }>();
  const {
    batches,
    courses,
    modules,
    lessons,
    students,
    announcements,
    updateBatch,
    updateBatchHolidays,
    updateModuleRule,
    updateStudent,
    addLesson,
    addAnnouncement,
  } = useLMS();
  const [holidayInput, setHolidayInput] = useState("");

  const batch = batches.find((b) => b._id === params.id) || batches[0];
  const assignedIds = batch.assignedCourseIds || [];
  const [draftCourseIds, setDraftCourseIds] = useState<string[]>(assignedIds);
  const hasCourseChanges =
    draftCourseIds.length !== assignedIds.length ||
    draftCourseIds.some((id) => !assignedIds.includes(id));

  const assignedCourses = courses.filter((c) => assignedIds.includes(c._id));
  const batchStudents = students.filter((s) => s.batchId === batch._id);
  const batchNotices = announcements.filter(
    (a) => a.batchId === batch._id || a.batchId === "all"
  );

  const [transferStudentId, setTransferStudentId] = useState("");
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: "",
    description: "",
    confirmLabel: "Confirm",
    destructive: false,
    onConfirm: () => {},
  });

  const [lessonModal, setLessonModal] = useState(false);
  const [noticeModal, setNoticeModal] = useState(false);

  const [lessonForm, setLessonForm] = useState({
    courseId: assignedCourses[0]?._id || courses[0]?._id || "",
    moduleId: "",
    title: "",
    dayNumber: 1,
    methodologyTag: "practical" as MethodologyTag,
    durationMinutes: 25,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    pdfUrl: "",
    content: "",
  });

  const [noticeForm, setNoticeForm] = useState({
    title: "",
    message: "",
    liveLink: "",
  });

  const selectedCourseMods = modules.filter(
    (m) => m.courseId === (lessonForm.courseId || assignedCourses[0]?._id)
  );

  const handleAddLesson = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCourseId = lessonForm.courseId || assignedCourses[0]?._id;
    const targetModId = lessonForm.moduleId || selectedCourseMods[0]?._id;
    if (!targetCourseId || !targetModId || !lessonForm.title) return;
    const modLessons = lessons.filter((l) => l.moduleId === targetModId);
    addLesson({
      courseId: targetCourseId,
      moduleId: targetModId,
      order: modLessons.length + 1,
      dayNumber: Number(lessonForm.dayNumber),
      title: lessonForm.title,
      methodologyTag: lessonForm.methodologyTag,
      durationMinutes: Number(lessonForm.durationMinutes),
      videoUrl: lessonForm.videoUrl,
      pdfUrl: lessonForm.pdfUrl || undefined,
      pdfTitle: lessonForm.pdfUrl ? "Batch_Resource.pdf" : undefined,
      content: lessonForm.content || "### Batch Session Notes\nWatch the video and complete the task.",
      resources: [],
    });
    setLessonModal(false);
    setLessonForm((f) => ({ ...f, title: "", content: "", pdfUrl: "" }));
    toast.success("Lesson added to batch curriculum!");
  };

  const handleAddNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeForm.title) return;
    addAnnouncement({
      batchId: batch._id,
      title: noticeForm.title,
      message: noticeForm.message,
      liveLink: noticeForm.liveLink || undefined,
      type: noticeForm.liveLink ? "live_class" : "notice",
    });
    setNoticeModal(false);
    setNoticeForm({ title: "", message: "", liveLink: "" });
    toast.success(`Posted notice to ${batch.code}!`);
  };

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/admin/batches">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" /> All Batches
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-teal-600">
                {batch.code}
              </span>
              <Badge variant="success" className="uppercase">
                {batch.status}
              </Badge>
              <Badge variant="secondary">
                {batchStudents.length}/{batch.capacity} Seats
              </Badge>
              {(() => {
                const syl = assignedCourses[0] ? getSyllabus(assignedCourses[0]._id) : undefined;
                const d = syl ? getBatchDayNumber(batch, syl.totalDays) : null;
                return d && syl ? (
                  <Badge variant="default">Day {d} of {syl.totalDays}</Badge>
                ) : null;
              })()}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">{batch.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setNoticeModal(true)}>
            <Megaphone className="h-4 w-4 text-teal-600" /> Post Batch Notice
          </Button>
          <Button
            onClick={() => {
              const firstCourse = assignedCourses[0]?._id || courses[0]?._id || "";
              const firstMod = modules.find((m) => m.courseId === firstCourse)?._id || "";
              setLessonForm((f) => ({
                ...f,
                courseId: firstCourse,
                moduleId: firstMod,
              }));
              setLessonModal(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add Lesson Content
          </Button>
        </div>
      </div>

      {/* Batch Holiday Calendar */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Batch Holiday Calendar</CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Sundays and listed holidays are skipped when calculating the batch&apos;s current Day X of N.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!holidayInput) {
                toast.error("Select a date to add as a holiday.");
                return;
              }
              updateBatchHolidays(batch._id, [...(batch.holidays || []), holidayInput]);
              toast.success(`Added holiday: ${holidayInput}`);
              setHolidayInput("");
            }}
            className="flex items-center gap-2"
          >
            <Input
              type="date"
              value={holidayInput}
              onChange={(e) => setHolidayInput(e.target.value)}
              className="w-40"
            />
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" /> Add Holiday
            </Button>
          </form>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(batch.holidays || []).length === 0 ? (
            <p className="text-xs text-slate-500">No extra holidays added.</p>
          ) : (
            (batch.holidays || []).map((h) => (
              <Badge key={h} variant="secondary" className="gap-1.5 py-1 px-3">
                <span>{h}</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmState({
                      open: true,
                      title: `Remove Holiday ${h}?`,
                      description: `This will remove ${h} from ${batch.code}'s holiday calendar.`,
                      confirmLabel: "Remove Holiday",
                      destructive: true,
                      onConfirm: () => {
                        updateBatchHolidays(
                          batch._id,
                          (batch.holidays || []).filter((d) => d !== h)
                        );
                        toast.success(`Removed holiday ${h}`);
                      },
                    });
                  }}
                  className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  aria-label={`Remove ${h}`}
                >
                  ×
                </button>
              </Badge>
            ))
          )}
        </CardContent>
      </Card>

      {/* Assign Courses to Batch */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-teal-600" /> Assign Courses to This Batch
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1">
              Select or deselect courses for{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {batch.name}
              </span>
              , then click Save.
            </p>
          </div>
          <Button
            disabled={!hasCourseChanges}
            onClick={() => {
              const addedCount = draftCourseIds.filter(
                (id) => !assignedIds.includes(id)
              ).length;
              const removedCount = assignedIds.filter(
                (id) => !draftCourseIds.includes(id)
              ).length;
              setConfirmState({
                open: true,
                title: "Save Batch Course Assignments?",
                description: `You are about to add ${addedCount} course(s) and remove ${removedCount} course(s) for ${batch.code}.`,
                confirmLabel: "Save Courses",
                destructive: removedCount > 0 && addedCount === 0,
                onConfirm: () => {
                  updateBatch(batch._id, { assignedCourseIds: draftCourseIds });
                  toast.success(`Saved course assignments for ${batch.code}!`);
                },
              });
            }}
          >
            <Save className="h-4 w-4" /> Save Course Changes
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {courses.map((c) => {
              const active = draftCourseIds.includes(c._id);
              const wasSaved = assignedIds.includes(c._id);
              const pendingChange = active !== wasSaved;
              return (
                <button
                  key={c._id}
                  type="button"
                  onClick={() =>
                    setDraftCourseIds((prev) =>
                      prev.includes(c._id)
                        ? prev.filter((id) => id !== c._id)
                        : [...prev, c._id]
                    )
                  }
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? "border-teal-600 bg-teal-50/70 shadow-sm dark:bg-teal-950/40"
                      : "border-slate-200 bg-white opacity-75 hover:opacity-100 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={active ? "default" : "secondary"}>
                      {c.category}
                    </Badge>
                    {active && <CheckCircle2 className="h-4 w-4 text-teal-600" />}
                  </div>
                  <p className="mt-2 font-bold text-xs text-slate-900 dark:text-white line-clamp-2">
                    {c.title}
                  </p>
                  <p className="mt-2 text-[11px] font-semibold text-teal-600">
                    {pendingChange
                      ? active
                        ? "Pending Add (Click Save)"
                        : "Pending Remove (Click Save)"
                      : active
                      ? "Assigned to Batch"
                      : "+ Click to Assign"}
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Batch Curriculum & Module Lock Controls */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Assigned Curriculum & Module Lock Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {assignedCourses.length === 0 ? (
              <p className="text-xs text-slate-500">
                No courses assigned yet. Click a course card above to assign content to this batch.
              </p>
            ) : (
              assignedCourses.map((course) => {
                const courseMods = modules
                  .filter((m) => m.courseId === course._id)
                  .sort((a, b) => a.order - b.order);
                return (
                  <div key={course._id} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                      <h3 className="font-bold text-sm text-teal-700 dark:text-teal-300">
                        {course.title}
                      </h3>
                      <span className="text-xs text-slate-400">
                        {courseMods.length} Modules
                      </span>
                    </div>

                    {courseMods.map((mod) => {
                      const modLessons = lessons.filter((l) => l.moduleId === mod._id);
                      return (
                        <div
                          key={mod._id}
                          className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-[11px] font-bold text-teal-600">
                                {mod.dayRange}
                              </span>
                              <p className="text-xs font-bold">{mod.title}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              {mod.unlockRule === "open" ? (
                                <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Lock className="h-3.5 w-3.5 text-amber-500" />
                              )}
                              <Select
                                value={mod.unlockRule}
                                onChange={(e) => {
                                  updateModuleRule(mod._id, e.target.value as UnlockRule);
                                  toast.success(`Updated rule for ${mod.title}`);
                                }}
                                className="h-8 w-44 text-xs"
                              >
                                <option value="open">Open Access</option>
                                <option value="quiz_gated">Quiz Gated</option>
                                <option value="completion_gated">Complete Prev Module</option>
                                <option value="manual_locked">Manual Lock</option>
                              </Select>
                            </div>
                          </div>
                          <div className="mt-2 space-y-1">
                            {modLessons.map((les) => (
                              <div
                                key={les._id}
                                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-800/60"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Video className="h-3 w-3 text-teal-600" />
                                  Day {les.dayNumber}: {les.title}
                                </span>
                                <Badge variant="secondary" className="text-[10px] uppercase">
                                  {les.methodologyTag}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Batch Students & Notices */}
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-teal-600" /> Batch Students ({batchStudents.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <Select
                  value={transferStudentId}
                  onChange={(e) => setTransferStudentId(e.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="">+ Assign / Transfer Student...</option>
                  {students
                    .filter((s) => s.batchId !== batch._id)
                    .map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.rollNo})
                      </option>
                    ))}
                </Select>
                <Button
                  size="sm"
                  disabled={!transferStudentId}
                  onClick={() => {
                    if (!transferStudentId) return;
                    const st = students.find((s) => s._id === transferStudentId);
                    setConfirmState({
                      open: true,
                      title: `Add ${st?.name || "Student"} to ${batch.code}?`,
                      description: `This will transfer ${st?.name} into ${batch.name}.`,
                      confirmLabel: "Add Student",
                      destructive: false,
                      onConfirm: () => {
                        updateStudent(transferStudentId, { batchId: batch._id });
                        toast.success(`${st?.name} assigned to ${batch.code}`);
                        setTransferStudentId("");
                      },
                    });
                  }}
                >
                  Add
                </Button>
              </div>
              {batchStudents.length === 0 ? (
                <p className="text-xs text-slate-500">No students enrolled yet.</p>
              ) : (
                batchStudents.map((s) => (
                  <div
                    key={s._id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                  >
                    <Link
                      href={`/admin/students/${s._id}`}
                      className="flex-1 flex items-center justify-between pr-2 hover:text-teal-600"
                    >
                      <span className="font-bold">{s.name}</span>
                      <span className="font-mono text-slate-500">{s.rollNo}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Remove ${s.name} from ${batch.code}?`,
                          description:
                            "Student will be unassigned from this batch.",
                          confirmLabel: "Remove",
                          destructive: true,
                          onConfirm: () => {
                            updateStudent(s._id, { batchId: "" });
                            toast.info(`${s.name} removed from ${batch.code}`);
                          },
                        })
                      }
                      aria-label={`Remove ${s.name}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Batch Notices & Live Links</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {batchNotices.map((n) => (
                <div
                  key={n._id}
                  className="rounded-xl bg-teal-50/70 p-3 text-xs dark:bg-teal-950/40"
                >
                  <p className="font-bold">{n.title}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {formatDate(n.createdAt)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add Lesson Modal */}
      <Dialog open={lessonModal} onOpenChange={setLessonModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Lesson to {batch.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddLesson} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Course</label>
              <Select
                value={lessonForm.courseId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const firstMod = modules.find((m) => m.courseId === cid)?._id || "";
                  setLessonForm({ ...lessonForm, courseId: cid, moduleId: firstMod });
                }}
              >
                {(assignedCourses.length ? assignedCourses : courses).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold">Module</label>
              <Select
                value={lessonForm.moduleId}
                onChange={(e) => setLessonForm({ ...lessonForm, moduleId: e.target.value })}
              >
                {selectedCourseMods.map((m) => (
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
                placeholder="e.g. Day 10 Live Store Audit"
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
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
                  <option value="live">Live</option>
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
            <div>
              <label className="text-xs font-semibold">Video URL (YouTube/Drive/Loom)</label>
              <Input
                value={lessonForm.videoUrl}
                onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">PDF Workbook URL (Optional)</label>
              <Input
                placeholder="https://.../notes.pdf"
                value={lessonForm.pdfUrl}
                onChange={(e) => setLessonForm({ ...lessonForm, pdfUrl: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full">
              Add Lesson to Batch
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Post Batch Notice Modal */}
      <Dialog open={noticeModal} onOpenChange={setNoticeModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Post Notice to {batch.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddNotice} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Title *</label>
              <Input
                required
                placeholder="e.g. Today's Live Session Link"
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Message</label>
              <Textarea
                placeholder="Join at 11:00 AM..."
                value={noticeForm.message}
                onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Live Class URL (Optional)</label>
              <Input
                placeholder="https://meet.google.com/..."
                value={noticeForm.liveLink}
                onChange={(e) => setNoticeForm({ ...noticeForm, liveLink: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full">
              Publish to Batch Students
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(v) => setConfirmState((s) => ({ ...s, open: v }))}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        destructive={confirmState.destructive}
        onConfirm={confirmState.onConfirm}
      />
    </div>
    </AppShell>
  );
}

export default function BatchDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading batch...</div>}>
      <BatchContentManager />
    </Suspense>
  );
}
