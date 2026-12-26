"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Lock,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Settings2,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";
import { AttendanceToggle } from "@/components/shared/AttendanceToggle";
import { FacultyPicker } from "@/components/admin/FacultyPicker";
import { LiveSessionsPanel } from "@/components/admin/LiveSessionsPanel";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { can } from "@/lib/permissions";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import {
  Course,
  FORMAT_LABEL,
  MethodologyTag,
  UnlockRule,
  getBatchDayNumber,
  nextOrder,
  requiresAttendance,
  seatsTaken,
  toISODate,
} from "@/data";
import { formatDate, formatINR, safeUrl, plural } from "@/lib/utils";
import { toast } from "sonner";
import { useCategoryName } from "@/hooks/useCategoryName";

function BatchContentManager() {
  const params = useParams<{ id: string }>();
  const {
    batches,
    courses,
    modules,
    lessons,
    students,
    attendance,
    announcements,
    getCourseFeeSummary,
    getStudentCourseIds,
    getStudentAttendanceRate,
    currentUser,
    faculty,
    getSyllabus,
    getCurriculumDay,
    academy,
    getStudentBatchIds,
    enrollments,
    getStudentBatch,
  } = useLMS();
  const { catalogue, enrollment, attendance: marks, people } = useServices();
  const { perform, pending } = usePerform();
  const categoryOf = useCategoryName();
  const attNeed = academy.certificateAttendancePercent;
  // Trainers run attendance and notices; batch setup, courses and fees stay with FETA Admin.
  const canEdit = can(currentUser?.role, "batches.manage");

  // BatchGate guarantees the batch exists before this renders.
  const batch = batches.find((b) => b._id === params.id)!;
  useDocumentTitle(batch.name);
  const assignedIds = batch.assignedCourseIds || [];
  const [draftCourseIds, setDraftCourseIds] = useState<string[]>(assignedIds);
  const [manageCoursesOpen, setManageCoursesOpen] = useState(false);

  // Recorded courses are self-paced, so they never belong to a batch.
  const pickableCourses = courses.filter((c) => requiresAttendance(c) || assignedIds.includes(c._id));
  const hasCourseChanges =
    manageCoursesOpen &&
    (draftCourseIds.length !== assignedIds.length ||
    draftCourseIds.some((id) => !assignedIds.includes(id)));

  const assignedCourses = courses.filter((c) => assignedIds.includes(c._id));
  const primaryCourse = assignedCourses[0];
  const syllabus = primaryCourse ? getSyllabus(primaryCourse._id) : undefined;

  const [attDate, setAttDate] = useState(() => toISODate(new Date()));
  const selectedDateObj = new Date(`${attDate}T00:00:00`);
  const isSunday = selectedDateObj.getDay() === 0;
  const isHoliday = (batch.holidays || []).includes(attDate);
  const batchDay = syllabus
    ? getBatchDayNumber(batch, syllabus.totalDays, selectedDateObj)
    : null;
  const dayTopic =
    batchDay && primaryCourse
      ? getCurriculumDay(primaryCourse._id, batchDay)
      : undefined;
  const batchStarted = attDate >= batch.startDate;
  const attMeta = {
    dayNumber: batchDay ?? undefined,
    topicTitle: dayTopic?.title,
  };

  const batchStudents = students.filter((s) => getStudentBatchIds(s._id).includes(batch._id));
  // Only active students hold a seat and get attendance.
  const activeStudents = batchStudents.filter((s) => s.status === "active");
  const usedSeats = seatsTaken(students, enrollments, batch._id);

  const batchNotices = announcements.filter(
    (a) => a.batchId === batch._id || a.batchId === "all"
  );

  // Fees for this batch's courses only (a student's recorded purchases don't belong to the batch).
  const batchFee = (studentId: string) =>
    (batch.assignedCourseIds ?? [])
      .filter((cid) => getStudentCourseIds(studentId).includes(cid))
      .map((cid) => getCourseFeeSummary(studentId, cid))
      .reduce((t, f) => ({ paid: t.paid + f.paid, due: t.due + f.due }), { paid: 0, due: 0 });

  const batchStats = (() => {
    const collected = batchStudents.reduce((sum, s) => sum + batchFee(s._id).paid, 0);
    const totalDue = batchStudents.reduce((sum, s) => sum + batchFee(s._id).due, 0);
    const rates = batchStudents
      .map((s) => getStudentAttendanceRate(s._id))
      .filter((r): r is number => r !== null);
    const avgAtt = rates.length
      ? Math.round(rates.reduce((sum, r) => sum + r, 0) / rates.length)
      : null;
    return { collected, pending: totalDue, avgAtt };
  })();

  const [transferStudentId, setTransferStudentId] = useState("");
  const [holidayInput, setHolidayInput] = useState("");
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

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

  // Modals
  const [lessonModal, setLessonModal] = useState(false);
  const [noticeModal, setNoticeModal] = useState(false);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [editBatchModal, setEditBatchModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);

  const [batchForm, setBatchForm] = useState({
    name: batch.name,
    timing: batch.timing,
    facultyIds: batch.facultyIds ?? [],
    capacity: batch.capacity,
    status: batch.status,
    mode: batch.mode ?? "offline",
  });

  const [courseForm, setCourseForm] = useState({
    title: "",
    subtitle: "",
    duration: "",
    price: 0,
    offerPrice: 0,
    badgeText: "",
  });

  const [lessonForm, setLessonForm] = useState({
    courseId: assignedCourses[0]?._id || courses[0]?._id || "",
    moduleId: "",
    title: "",
    dayNumber: 1,
    methodologyTag: "practical" as MethodologyTag,
    durationMinutes: 45,
    videoUrl: "",
    pdfUrl: "",
    content: "",
  });

  const [noticeForm, setNoticeForm] = useState({
    title: "",
    message: "",
    liveLink: "",
  });

  const modulesOf = (courseId: string) =>
    modules.filter((m) => m.courseId === courseId).sort((a, b) => a.order - b.order);
  const selectedCourseMods = modulesOf(lessonForm.courseId);
  const lessonMaxDay = getSyllabus(lessonForm.courseId)?.totalDays;

  const openEditCourseModal = (c: Course) => {
    setEditingCourse(c);
    setCourseForm({
      title: c.title,
      subtitle: c.subtitle,
      duration: c.duration,
      price: c.price,
      offerPrice: c.offerPrice,
      badgeText: c.badgeText,
    });
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;
    if (!courseForm.title.trim()) {
      toast.error("Course title is required.");
      return;
    }
    if (!(courseForm.price >= 0) || !(courseForm.offerPrice >= 0)) {
      toast.error("Prices cannot be negative.");
      return;
    }
    if (courseForm.offerPrice > courseForm.price) {
      toast.error("Offer price cannot exceed MRP.");
      return;
    }
    // "45 Days" also sets the program length used by the day plan.
    const duration = courseForm.duration.trim();
    const days = Number.parseInt(duration, 10);
    const res = await perform(
      () =>
        catalogue.updateCourse(editingCourse._id, {
          ...(duration !== editingCourse.duration && days > 0 ? { durationDays: days } : {}),
          title: courseForm.title.trim(),
          subtitle: courseForm.subtitle.trim(),
          duration: duration || editingCourse.duration,
          price: Number(courseForm.price),
          offerPrice: Number(courseForm.offerPrice),
          badgeText: courseForm.badgeText.trim(),
        }),
      "Course details updated!"
    );
    if (res.ok) setEditingCourse(null);
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title.trim() || !lessonForm.moduleId) {
      toast.error("Please select a module and enter a lesson title.");
      return;
    }
    if (Number(lessonForm.dayNumber) < 1 || Number(lessonForm.durationMinutes) < 0) {
      toast.error("Day number must be at least 1 and duration cannot be negative.");
      return;
    }
    if (lessonMaxDay && Number(lessonForm.dayNumber) > lessonMaxDay) {
      toast.error(`This course runs for ${lessonMaxDay} days.`);
      return;
    }
    if (lessonForm.videoUrl.trim() && !safeUrl(lessonForm.videoUrl, { allowBlob: true, allowRelative: true })) {
      toast.error("Enter a valid http(s) or uploaded video URL.");
      return;
    }
    if (lessonForm.pdfUrl.trim() && !safeUrl(lessonForm.pdfUrl, { allowBlob: true, allowRelative: true })) {
      toast.error("Enter a valid http(s) or uploaded PDF URL.");
      return;
    }
    const res = await perform(() => catalogue.addLesson({
      courseId: lessonForm.courseId,
      moduleId: lessonForm.moduleId,
      order: nextOrder(lessons.filter((l) => l.moduleId === lessonForm.moduleId)),
      dayNumber: Number(lessonForm.dayNumber),
      title: lessonForm.title.trim(),
      methodologyTag: lessonForm.methodologyTag,
      durationMinutes: Number(lessonForm.durationMinutes),
      videoUrl: lessonForm.videoUrl.trim(),
      pdfUrl: lessonForm.pdfUrl.trim() || undefined,
      content:
        lessonForm.content ||
        `# ${lessonForm.title.trim()}\n\nClassroom & practical guide.`,
      resources: [],
    }), "Lesson added to the course");
    if (!res.ok) return;
    setLessonModal(false);
    setLessonForm({
      ...lessonForm,
      title: "",
      videoUrl: "",
      pdfUrl: "",
      content: "",
    });
  };

  const handleAddNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeForm.title.trim()) {
      toast.error("Notice title is required.");
      return;
    }
    if (noticeForm.liveLink.trim() && !safeUrl(noticeForm.liveLink, { allowRelative: false })) {
      toast.error("Enter a valid http(s) live class URL.");
      return;
    }
    const data = {
      title: noticeForm.title.trim(),
      message: noticeForm.message.trim(),
      liveLink: noticeForm.liveLink.trim() || undefined,
      type: (noticeForm.liveLink.trim() ? "live_class" : "notice") as "live_class" | "notice",
    };
    const res = await perform<unknown>(
      () => (editingNoticeId ? people.updateAnnouncement(editingNoticeId, data) : people.addAnnouncement({ ...data, batchId: batch._id })),
      editingNoticeId ? "Notice updated" : `Posted notice to ${batch.code}!`
    );
    if (!res.ok) return;
    setNoticeModal(false);
    setNoticeForm({ title: "", message: "", liveLink: "" });
  };
  const openNewNotice = () => {
    setEditingNoticeId(null);
    setNoticeForm({ title: "", message: "", liveLink: "" });
    setNoticeModal(true);
  };

  const todayPresentCount = activeStudents.filter((s) => {
    const rec = attendance.find(
      (a) => a.studentId === s._id && a.batchId === batch._id && a.date === attDate
    );
    return rec?.status === "present" || rec?.status === "late";
  }).length;

  return (
    <>
      <div className="space-y-6">
        {/* Batch Header */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/admin/batches"
                  className={`${buttonVariants({ variant: "ghost", size: "sm" })} -ml-2`}
                >
                  <ArrowLeft className="h-4 w-4" /> Batches
                </Link>
                <span className="font-mono text-xs font-bold text-teal-600">
                  {batch.code}
                </span>
                <Badge variant={batch.status === "active" ? "success" : "secondary"} className="uppercase">
                  {batch.status}
                </Badge>
                <Badge variant="secondary">
                  {usedSeats}/{batch.capacity} Seats
                </Badge>
                {batchDay && syllabus && (
                  <Badge variant="default">
                    Day {batchDay} of {syllabus.totalDays}
                  </Badge>
                )}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight">{batch.name}</h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-teal-600" /> {batch.timing}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-teal-600" /> Trainers:{" "}
                  {faculty
                    .filter((f) => (batch.facultyIds || []).includes(f._id))
                    .map((f) => f.name)
                    .join(", ") || "To be assigned"}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-teal-600" /> {formatDate(batch.startDate)} → {formatDate(batch.endDate)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setBatchForm({
                    name: batch.name,
                    timing: batch.timing,
                    facultyIds: batch.facultyIds ?? [],
                    capacity: batch.capacity,
                    status: batch.status,
                    mode: batch.mode ?? "offline",
                  });
                  setEditBatchModal(true);
                }}
              >
                <Settings2 className="h-3.5 w-3.5" /> Edit Batch
              </Button>
              )}
              <Button variant="outline" size="sm" onClick={openNewNotice}>
                <Megaphone className="h-3.5 w-3.5 text-teal-600" /> Post Notice
              </Button>
              {canEdit && (
              <Button
                size="sm"
                onClick={() => {
                  const firstCourse = assignedCourses[0]?._id || courses[0]?._id || "";
                  const firstMod = modulesOf(firstCourse)[0]?._id || "";
                  setLessonForm((f) => ({
                    ...f,
                    courseId: firstCourse,
                    moduleId: firstMod,
                  }));
                  setLessonModal(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Lesson
              </Button>
              )}
            </div>
          </div>
        </div>

        {/* Batch Quick KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Current Day Topic
            </p>
            <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {!batchStarted
                ? `Starts ${formatDate(batch.startDate)}`
                : batchDay
                ? `Day ${batchDay}${dayTopic ? `: ${dayTopic.title}` : " · no topic planned"}`
                : "No day plan"}
            </p>
            <p className="mt-0.5 text-[11px] text-teal-600">
              {syllabus ? `${syllabus.totalDays}-Day Program` : "Assign a course"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Registered Students
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
              {usedSeats} <span className="text-sm font-semibold text-slate-400">/ {batch.capacity}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {Math.max(0, batch.capacity - usedSeats)} seats remaining
            </p>
          </div>
          {canEdit && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Batch Fees Collected
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600">
              {formatINR(batchStats.collected)}
            </p>
            <p className="mt-0.5 text-[11px] text-rose-500 font-semibold">
              Pending Due: {formatINR(batchStats.pending)}
            </p>
          </div>
          )}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Avg Attendance
            </p>
            <p className="mt-1 text-2xl font-extrabold text-teal-600">
              {batchStats.avgAtt === null ? "—" : `${batchStats.avgAtt}%`}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {todayPresentCount}/{activeStudents.length} present on {formatDate(attDate)}
            </p>
          </div>
        </div>

        {/* Assigned Course Details + Edit Course Option */}
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-teal-600" /> Assigned Course Details
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect or edit the course assigned to {batch.code}, or change batch course assignments.
              </p>
            </div>
            {canEdit && (
            <div className="flex flex-wrap gap-2">
              {hasCourseChanges && (
                <Button
                  size="sm"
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
                      description: `Add ${addedCount} course(s) and remove ${removedCount} course(s) for ${batch.code}.`,
                      confirmLabel: "Save Courses",
                      destructive: removedCount > 0 && addedCount === 0,
                      onConfirm: async () => {
                        const res = await perform(
                          () => people.updateBatch(batch._id, { assignedCourseIds: draftCourseIds }),
                          `Saved course assignments for ${batch.code}!`
                        );
                        if (res.ok) setManageCoursesOpen(false);
                      },
                    });
                  }}
                >
                  <Save className="h-3.5 w-3.5" /> Save Course Changes
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  // Always start from what is saved now.
                  setDraftCourseIds(assignedIds);
                  setManageCoursesOpen((v) => !v);
                }}
              >
                {manageCoursesOpen ? "Hide Course Picker" : "Change Assigned Courses"}
              </Button>
            </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {assignedCourses.length === 0 ? (
              <p className="text-xs text-slate-500">
                No courses assigned yet. Click <strong>Change Assigned Courses</strong> to assign one.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {assignedCourses.map((course) => {
                  const modCount = modules.filter((m) => m.courseId === course._id).length;
                  const lesCount = lessons.filter((l) => l.courseId === course._id).length;
                  return (
                    <div
                      key={course._id}
                      className="flex flex-col justify-between rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4 dark:border-teal-900/60 dark:bg-teal-950/20"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="default">{categoryOf(course)}</Badge>
                            <Badge variant="secondary">{course.duration}</Badge>
                            <Badge variant="outline" className="uppercase text-[10px]">
                              {FORMAT_LABEL[course.format]}
                            </Badge>
                          </div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-base font-extrabold text-teal-700 dark:text-teal-300">
                              {formatINR(course.offerPrice)}
                            </span>
                            {course.price > course.offerPrice && (
                              <span className="text-xs line-through text-slate-400">
                                {formatINR(course.price)}
                              </span>
                            )}
                          </div>
                        </div>
                        <h3 className="mt-2.5 text-base font-extrabold text-slate-900 dark:text-white">
                          {course.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {course.subtitle}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-teal-200/60 pt-3 text-xs dark:border-teal-900/50">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {modCount} Modules · {lesCount} Day-Topics · {course.level}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditCourseModal(course)}
                            disabled={!canEdit}
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit Course
                          </Button>
                          <Link
                            href={`/admin/courses/${course._id}`}
                            className={buttonVariants({ size: "sm", variant: "ghost" })}
                          >
                            Studio <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {manageCoursesOpen && (
              <div className="grid gap-3 pt-3 border-t border-slate-100 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
                {pickableCourses.map((c) => {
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
                      className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? "border-teal-600 bg-teal-50/70 shadow-sm dark:bg-teal-950/40"
                          : "border-slate-200 bg-white opacity-75 hover:opacity-100 dark:border-slate-800 dark:bg-slate-900"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={active ? "default" : "secondary"}>{c.duration}</Badge>
                        {active && <CheckCircle2 className="h-4 w-4 text-teal-600" />}
                      </div>
                      <p className="mt-2 font-bold text-xs text-slate-900 dark:text-white line-clamp-2">
                        {c.title}
                      </p>
                      <p className="mt-1.5 text-[11px] font-semibold text-teal-600">
                        {pendingChange
                          ? active
                            ? "Pending Add"
                            : "Pending Remove"
                          : active
                          ? "Assigned"
                          : "+ Click to Assign"}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {batch.mode === "live" && <LiveSessionsPanel batchId={batch._id} />}

        {/* Registered Students Table + Inline Attendance Marking */}
        <Card>
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarCheck className="h-4 w-4 text-teal-600" />
                Registered Students &amp; Attendance ({batchStudents.length})
              </CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                {!batchStarted ? (
                  <span className="font-semibold text-amber-600">
                    This batch starts on {formatDate(batch.startDate)}. Pick a later date to mark attendance.
                  </span>
                ) : isSunday || isHoliday ? (
                  <span className="font-semibold text-amber-600">
                    {attDate} is a {isSunday ? "Sunday" : "Batch Holiday"}.
                  </span>
                ) : batchDay && syllabus ? (
                  <span>
                    Marking for <strong>Day {batchDay} of {syllabus.totalDays}</strong>
                    {dayTopic ? ` · ${dayTopic.title}` : ""}
                  </span>
                ) : (
                  "Mark daily attendance or manage registered students in this batch."
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Attendance date"
                type="date"
                value={attDate}
                max={toISODate(new Date())}
                // Attendance is for today or earlier; ignore a cleared or future date.
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && v <= toISODate(new Date())) setAttDate(v);
                }}
                className="w-40 h-9 text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={activeStudents.length === 0 || !batchStarted}
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: "Mark All Students Present?",
                    description: `Mark all ${activeStudents.length} active students in ${batch.code} as Present for ${attDate}.`,
                    confirmLabel: "Mark All Present",
                    destructive: false,
                    onConfirm: () => {
                      void perform(() => marks.markAllPresent(batch._id, attDate, attMeta), `Marked all students Present for ${attDate}`);
                    },
                  })
                }
              >
                <CheckCheck className="h-3.5 w-3.5 text-teal-600" /> Mark All Present
              </Button>
              {canEdit && (
              <div className="flex items-center gap-1.5">
                <Select
                  aria-label="Assign or transfer a student to this batch"
                  value={transferStudentId}
                  onChange={(e) => setTransferStudentId(e.target.value)}
                  className="h-9 w-52 text-xs"
                >
                  <option value="">+ Assign / Transfer Student...</option>
                  {students
                    .filter((s) => !getStudentBatchIds(s._id).includes(batch._id))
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
                    if (usedSeats >= batch.capacity) {
                      toast.error(`${batch.code} is full (${batch.capacity} seats). Raise capacity in Edit Batch first.`);
                      return;
                    }
                    const st = students.find((s) => s._id === transferStudentId);
                    setConfirmState({
                      open: true,
                      title: `Add ${st?.name || "Student"} to ${batch.code}?`,
                      description: `This will transfer ${st?.name} into ${batch.name}.`,
                      confirmLabel: "Add Student",
                      destructive: false,
                      onConfirm: async () => {
                        const res = await enrollment.assignBatch(transferStudentId, batch._id);
                        if (!res.ok) return toast.error(res.error.message);
                        toast.success(`${st?.name} assigned to ${batch.code}`);
                        setTransferStudentId("");
                      },
                    });
                  }}
                >
                  Add
                </Button>
              </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="overflow-x-auto">
            {batchStudents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800">
                No students registered in this batch yet. Use the dropdown above to assign a student.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800">
                    <th className="py-3 pr-4">Student</th>
                    <th className="py-3 pr-4">Contact &amp; City</th>
                    <th className="py-3 pr-4">Fees (Paid / Due)</th>
                    <th className="py-3 pr-4">Overall %</th>
                    <th className="py-3 pr-4">Mark Attendance ({attDate})</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {batchStudents.map((s) => {
                    const { paid, due } = batchFee(s._id);
                    const rate = getStudentAttendanceRate(s._id);
                    const rec = attendance.find(
                      (a) =>
                        a.studentId === s._id &&
                        a.batchId === batch._id &&
                        a.date === attDate
                    );
                    return (
                      <tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={s.name} photoUrl={s.photoUrl} color={s.avatarColor} size="sm" />
                            <div>
                              <Link
                                href={`/admin/students/${s._id}`}
                                className="font-bold text-slate-900 hover:text-teal-600 dark:text-white"
                              >
                                {s.name}
                              </Link>
                              <p className="font-mono text-[10px] text-slate-500">{s.rollNo}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          <p>{s.phone}</p>
                          <p className="text-[11px] text-slate-400">{s.city}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-bold text-emerald-600">{formatINR(paid)}</p>
                          <p className="text-[11px] text-rose-500">
                            {due === 0 ? "Cleared" : `Due: ${formatINR(due)}`}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            variant={
                              rate === null ? "secondary" : rate >= attNeed ? "success" : "warning"
                            }
                          >
                            {rate === null ? "—" : `${rate}%`}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          {s.status !== "active" ? (
                            <Badge variant="secondary">{s.status}</Badge>
                          ) : batchStarted ? (
                            <AttendanceToggle
                              id={`batch-${s._id}-${attDate}`}
                              value={rec?.status}
                              onChange={(status) => {
                                void perform(() => marks.setAttendanceStatus(s._id, batch._id, attDate, status, attMeta), `${s.name} marked ${status} (${attDate})`);
                              }}
                            />
                          ) : (
                            <span className="text-slate-400">Not started</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              href={`/admin/students/${s._id}`}
                              className={buttonVariants({ size: "sm", variant: "ghost" })}
                            >
                              Profile
                            </Link>
                            {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: `Remove ${s.name} from ${batch.code}?`,
                                  description: "Student will be unassigned from this batch.",
                                  confirmLabel: "Remove",
                                  destructive: true,
                                  onConfirm: async () => {
                                    const course = (batch.assignedCourseIds ?? []).find((cid) => getStudentBatch(s._id, cid)?._id === batch._id);
                                    const res = await enrollment.assignBatch(s._id, "", course);
                                    if (!res.ok) return toast.error(res.error.message);
                                    toast.info(`${s.name} removed from ${batch.code}`);
                                  },
                                })
                              }
                              aria-label={`Remove ${s.name}`}
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Curriculum Lock Controls + Holidays & Notices */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader>
              <CardTitle className="text-base">
                Assigned Curriculum &amp; Module Lock Controls
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {assignedCourses.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No courses assigned yet.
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
                          {plural(courseMods.length, "Module")}
                        </span>
                      </div>

                      {courseMods.map((mod, idx) => {
                        const modLessons = lessons
                          .filter((l) => l.moduleId === mod._id)
                          .sort((a, b) => a.order - b.order);
                        const isExpanded = expandedModules[mod._id] ?? idx === 0;
                        return (
                          <div
                            key={mod._id}
                            className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedModules((prev) => ({
                                    ...prev,
                                    [mod._id]: !isExpanded,
                                  }))
                                }
                                className="flex items-center gap-2 text-left cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-slate-400" />
                                )}
                                <div>
                                  <span className="text-[11px] font-bold text-teal-600">
                                    {mod.dayRange} · {plural(modLessons.length, "Lesson")}
                                  </span>
                                  <p className="text-xs font-bold">{mod.title}</p>
                                </div>
                              </button>
                              <div className="flex items-center gap-2">
                                {mod.unlockRule === "open" ? (
                                  <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Lock className="h-3.5 w-3.5 text-amber-500" />
                                )}
                                <Select
                                  aria-label={`Unlock rule for ${mod.title}`}
                                  value={mod.unlockRule}
                                  disabled={!canEdit || pending}
                                  onChange={(e) => {
                                    const rule = e.target.value as UnlockRule;
                                    void perform(() => catalogue.updateModuleRule(mod._id, rule), `Updated rule for ${mod.title}`);
                                  }}
                                  className="h-8 w-44 text-xs"
                                >
                                  <option value="open">Open Access</option>
                                  <option value="quiz_gated">After Previous Quiz</option>
                                  <option value="completion_gated">Complete Prev Module</option>
                                  <option value="manual_locked">Manual Lock</option>
                                </Select>
                              </div>
                            </div>
                            {isExpanded && (
                              <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                                {modLessons.map((les) => (
                                  <div
                                    key={les._id}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-800/60"
                                  >
                                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                                      <BookOpen className="h-3 w-3 shrink-0 text-teal-600" />
                                      <span className="truncate">
                                        Day {les.dayNumber}: {les.title}
                                      </span>
                                    </span>
                                    <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                                      {les.methodologyTag}
                                    </Badge>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <div className="lg:col-span-4 space-y-6">
            {/* Batch Holiday Calendar */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Batch Holiday Calendar</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {canEdit && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!holidayInput) {
                      toast.error("Select a date to add as a holiday.");
                      return;
                    }
                    if ((batch.holidays || []).includes(holidayInput)) {
                      toast.info(`${holidayInput} is already marked as a holiday.`);
                      return;
                    }
                    const day = holidayInput;
                    void perform(() => marks.updateBatchHolidays(batch._id, [...(batch.holidays || []), day]), `Added holiday: ${day}`).then((r) => {
                      if (r.ok) setHolidayInput("");
                    });
                  }}
                  className="flex items-center gap-2"
                >
                  <Input
                    aria-label="Holiday date"
                    type="date"
                    value={holidayInput}
                    onChange={(e) => setHolidayInput(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </form>
                )}
                <div className="flex flex-wrap gap-2">
                  {(batch.holidays || []).length === 0 ? (
                    <p className="text-xs text-slate-500">No extra holidays added.</p>
                  ) : (
                    (batch.holidays || []).map((h) => (
                      <Badge key={h} variant="secondary" className="gap-1.5 py-1 px-3">
                        <span>{h}</span>
                        {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `Remove Holiday ${h}?`,
                              description: `Remove ${h} from ${batch.code}'s holiday calendar.`,
                              confirmLabel: "Remove Holiday",
                              destructive: true,
                              onConfirm: () => {
                                void perform(() => marks.updateBatchHolidays(batch._id, (batch.holidays || []).filter((d) => d !== h)), `Removed holiday ${h}`);
                              },
                            })
                          }
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          aria-label={`Remove ${h}`}
                        >
                          ×
                        </button>
                        )}
                      </Badge>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Batch Notices */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Batch Notices &amp; Live Links</CardTitle>
                <Button size="sm" variant="ghost" aria-label="Add batch notice" onClick={openNewNotice}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {batchNotices.length === 0 && (
                  <p className="text-xs text-slate-500">No notices yet.</p>
                )}
                {batchNotices.map((n) => (
                  <div
                    key={n._id}
                    className="rounded-xl bg-teal-50/70 p-3 text-xs dark:bg-teal-950/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold">
                        {n.title}
                        {n.batchId === "all" && (
                          <span className="ml-1.5 font-normal text-slate-400">· All batches</span>
                        )}
                      </p>
                      {/* Trainers manage their own batch's notices; academy-wide ones stay with FETA Admin. */}
                      {(canEdit || n.batchId === batch._id) && (
                        <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoticeId(n._id);
                            setNoticeForm({ title: n.title, message: n.message, liveLink: n.liveLink ?? "" });
                            setNoticeModal(true);
                          }}
                          className="cursor-pointer text-slate-400 hover:text-teal-600"
                          aria-label={`Edit notice ${n.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: "Delete this notice?",
                              description: `"${n.title}" will be removed from the Student Portal.`,
                              confirmLabel: "Delete Notice",
                              destructive: true,
                              onConfirm: () => {
                                void perform(() => people.deleteAnnouncement(n._id), "Notice deleted");
                              },
                            })
                          }
                          className="shrink-0 cursor-pointer text-slate-400 hover:text-rose-600"
                          aria-label={`Delete notice ${n.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        </div>
                      )}
                    </div>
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
      </div>

      {/* Edit Course Modal */}
      <Dialog open={!!editingCourse} onOpenChange={(v) => !v && setEditingCourse(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Assigned Course Details</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCourse} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Course Title *</label>
              <Input aria-label="Course Title"
                required
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Subtitle</label>
              <Textarea aria-label="Subtitle"
                rows={3}
                value={courseForm.subtitle}
                onChange={(e) => setCourseForm({ ...courseForm, subtitle: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Duration</label>
                <Input aria-label="Duration"
                  value={courseForm.duration}
                  onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Badge Text</label>
                <Input aria-label="Badge Text"
                  value={courseForm.badgeText}
                  onChange={(e) => setCourseForm({ ...courseForm, badgeText: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">MRP (₹)</label>
                <Input aria-label="MRP (₹)"
                  type="number"
                  min={0}
                  value={courseForm.price}
                  onChange={(e) => setCourseForm({ ...courseForm, price: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Offer Price (₹)</label>
                <Input aria-label="Offer Price (₹)"
                  type="number"
                  min={0}
                  value={courseForm.offerPrice}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, offerPrice: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              <Save className="h-4 w-4" /> Save Course Changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Batch Modal */}
      <Dialog open={editBatchModal} onOpenChange={setEditBatchModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Batch — {batch.code}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!batchForm.name.trim()) {
                toast.error("Batch name is required.");
                return;
              }
              const cap = Number(batchForm.capacity);
              if (!Number.isFinite(cap) || cap < 1) {
                toast.error("Capacity must be at least 1 seat.");
                return;
              }
              if (cap < usedSeats) {
                toast.error(`Capacity cannot be less than currently enrolled students (${usedSeats}).`);
                return;
              }
              const res = await perform(
                () =>
                  people.updateBatch(batch._id, {
                    name: batchForm.name.trim(),
                    timing: batchForm.timing.trim(),
                    facultyIds: batchForm.facultyIds,
                    capacity: cap,
                    status: batchForm.status,
                    mode: batchForm.mode,
                  }),
                "Batch details updated!"
              );
              if (res.ok) setEditBatchModal(false);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold">Batch Name *</label>
              <Input aria-label="Batch Name"
                required
                value={batchForm.name}
                onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Timing</label>
                <Input aria-label="Timing"
                  value={batchForm.timing}
                  onChange={(e) => setBatchForm({ ...batchForm, timing: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Class mode</label>
                <Select aria-label="Class mode"
                  value={batchForm.mode}
                  onChange={(e) => setBatchForm({ ...batchForm, mode: e.target.value as "offline" | "live" })}
                >
                  <option value="offline">Offline classroom</option>
                  <option value="live">Live online</option>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Trainers</label>
              <FacultyPicker
                value={batchForm.facultyIds}
                onChange={(ids) => setBatchForm({ ...batchForm, facultyIds: ids })}
                limitToIds={(() => {
                  // The trainers of this batch's courses first; none assigned → everyone.
                  const ids = assignedCourses.flatMap((c) => c.facultyIds ?? []);
                  return ids.length ? [...new Set([...ids, ...batchForm.facultyIds])] : undefined;
                })()}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Capacity</label>
                <Input aria-label="Capacity"
                  type="number"
                  min={1}
                  value={batchForm.capacity}
                  onChange={(e) => setBatchForm({ ...batchForm, capacity: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Status</label>
                <Select aria-label="Status"
                  value={batchForm.status}
                  onChange={(e) =>
                    setBatchForm({
                      ...batchForm,
                      status: e.target.value as "active" | "upcoming" | "completed",
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              Save Batch Settings
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Lesson Modal */}
      <Dialog open={lessonModal} onOpenChange={setLessonModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Lesson</DialogTitle>
          </DialogHeader>
          <p className="mb-3 text-xs text-slate-500">
            Lessons belong to the course, so every batch of this course will see it.
          </p>
          <form onSubmit={handleAddLesson} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Course</label>
              <Select aria-label="Course"
                value={lessonForm.courseId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const firstMod = modulesOf(cid)[0]?._id || "";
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
              <Select aria-label="Module"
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
              <Input aria-label="Lesson Title"
                required
                placeholder="e.g. Day 10 Live Store Audit"
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Day #</label>
                <Input aria-label="Day #"
                  type="number"
                  min={1}
                  max={lessonMaxDay}
                  value={lessonForm.dayNumber}
                  onChange={(e) =>
                    setLessonForm({ ...lessonForm, dayNumber: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Type</label>
                <Select aria-label="Type"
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
                <Input aria-label="Mins"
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
              <label className="text-xs font-semibold">Video URL (Optional)</label>
              <Input aria-label="Video URL (Optional)"
                placeholder="Leave blank for offline classroom session"
                value={lessonForm.videoUrl}
                onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">PDF Workbook URL (Optional)</label>
              <Input aria-label="PDF Workbook URL (Optional)"
                placeholder="https://.../notes.pdf"
                value={lessonForm.pdfUrl}
                onChange={(e) => setLessonForm({ ...lessonForm, pdfUrl: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              Add Lesson to Course
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Post Batch Notice Modal */}
      <Dialog open={noticeModal} onOpenChange={setNoticeModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingNoticeId ? "Edit Notice" : `Post Notice to ${batch.code}`}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddNotice} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Title *</label>
              <Input aria-label="Title"
                required
                placeholder="e.g. Today's Live Session Link"
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Message</label>
              <Textarea aria-label="Message"
                placeholder="Join at 11:00 AM..."
                value={noticeForm.message}
                onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Live Class URL (Optional)</label>
              <Input aria-label="Live Class URL (Optional)"
                placeholder="https://meet.google.com/..."
                value={noticeForm.liveLink}
                onChange={(e) => setNoticeForm({ ...noticeForm, liveLink: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full">
              {editingNoticeId ? "Save Notice" : "Publish to Batch Students"}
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
    </>
  );
}

/** Unknown batch ids show "not found"; trainers can only open their own batches. */
function BatchGate() {
  const params = useParams<{ id: string }>();
  const { batches, activeFaculty } = useLMS();
  const batch = batches.find((b) => b._id === params.id);
  const blocked = batch && activeFaculty && !(batch.facultyIds ?? []).includes(activeFaculty._id);
  if (!batch || blocked) {
    return (
      <>
        <EmptyState
          title={batch ? "Not your batch" : "Batch not found"}
          description={
            batch && activeFaculty
              ? `${batch.name} is not run by ${activeFaculty.name}.`
              : "This batch may have been removed."
          }
          action={
            <Link href="/admin/batches" className={buttonVariants({ size: "sm", variant: "outline" })}>
              Back to batches
            </Link>
          }
        />
      </>
    );
  }
  return <BatchContentManager key={batch._id} />;
}

export default function BatchDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading batch...</div>}>
      <BatchGate />
    </Suspense>
  );
}
