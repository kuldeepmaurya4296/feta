"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Receipt,
  StickyNote,
  Plus,
  Trash2,
  Unlock,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarStack } from "@/components/shared/Avatar";
import { CertificateModal } from "@/components/shared/CertificateModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { FeeReceiptModal, PAYMENT_CATEGORY_LABEL } from "@/components/shared/FeeReceiptModal";
import { FormatBadge } from "@/components/shared/CourseCard";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StudentDocumentsCard } from "@/components/admin/StudentDocumentsCard";
import { useLMS } from "@/context/LMSContext";
import { useAction, usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { can } from "@/lib/permissions";
import { useQueryState } from "@/hooks/useQueryState";
import {
  Batch,
  CURRENT_STATUS_OPTIONS,
  FeePayment,
  GENDER_OPTIONS,
  getCourseFormat,
  paymentCategory,
  paymentStatus,
  requiresAttendance,
  seatsTaken,
  Student,
} from "@/data";
import { cn, downloadCsv, formatDate, formatINR, plural, safeUrl } from "@/lib/utils";
import { findDuplicateStudent, validateEmail, validateIndianPhone, validateRequired } from "@/lib/validation";

const TABS = [
  { key: "", label: "Overview" },
  { key: "courses", label: "Courses & batches" },
  { key: "attendance", label: "Attendance" },
  { key: "fees", label: "Fees" },
  { key: "certificates", label: "Certificates" },
  { key: "learning", label: "Quizzes & practicals" },
  { key: "activity", label: "Activity" },
] as const;

const ATT_COLOR = {
  present: "bg-emerald-500 text-white",
  late: "bg-amber-400 text-slate-900",
  absent: "bg-rose-500 text-white",
} as const;

type EditForm = Pick<
  Student,
  | "name"
  | "phone"
  | "email"
  | "city"
  | "education"
  | "status"
  | "address"
  | "guardianName"
  | "guardianPhone"
  | "careerGoal"
  | "photoUrl"
  | "dob"
  | "gender"
  | "currentRole"
>;

function Student360Content() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    students,
    batches,
    courses,
    modules,
    lessons,
    quizzes,
    fees,
    attendance,
    quizAttempts,
    submissions,
    supportTickets,
    enrollments,
    faculty,
    activeFaculty,
    currentUser,
    getStudentFeeSummary,
    getCourseFeeSummary,
    getStudentAttendanceRate,
    getCertificateStatus,
    getStudentCertificates,
    getStudentCourseIds,
    getCourseProgress,
    getStudentRiskFlags,
    isModuleUnlockedForStudent,
    getStudentProgress,
    getStudentBatchIds,
    getStudentBatch,
    getQuizAccess,
    academy,
  } = useLMS();
  const { learning, certificates, enrollment, people } = useServices();
  const { perform, pending: performing } = usePerform();
  const review = useAction(learning.reviewPractical);
  const attNeed = academy.certificateAttendancePercent;
  const { values, setValues } = useQueryState(["tab", "course", "month"] as const);
  const [certCourseId, setCertCourseId] = useState<string | null>(null);
  const [issueCourseId, setIssueCourseId] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [receipt, setReceipt] = useState<FeePayment | null>(null);
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState("");
  const [enrollFee, setEnrollFee] = useState<number | null>(null);
  const [resetQuiz, setResetQuiz] = useState<{ id: string; title: string } | null>(null);
  const [revokeCert, setRevokeCert] = useState<{ id: string; no: string; selfIssued: boolean } | null>(null);

  const student = students.find((s) => s._id === params.id);
  useDocumentTitle(student?.name);
  if (!student) {
    return (
      <EmptyState
        title="Student not found"
        description="This record may have been removed."
        action={
          <Link href="/admin/students" className={buttonVariants({ size: "sm", variant: "outline" })}>
            Back to students
          </Link>
        }
      />
    );
  }

  // What this staff member may do here (front desk: details and fees; trainers: view their students).
  const role = currentUser?.role;
  const isAdmin = can(role, "courses.manage");
  const canEditStudent = can(role, "students.edit");
  const canDeleteStudent = can(role, "students.delete");
  const canCollect = can(role, "fees.collect");
  const canEnroll = can(role, "students.register");
  const studentBatches = getStudentBatchIds(student._id)
    .map((id) => batches.find((b) => b._id === id))
    .filter((b): b is Batch => Boolean(b));
  const batch = studentBatches[0];
  const progress = getStudentProgress(student._id);
  // Faculty view: trainers open only students of the batches they run.
  if (activeFaculty && !studentBatches.some((b) => (b.facultyIds ?? []).includes(activeFaculty._id))) {
    return (
      <EmptyState
        title="Not one of your students"
        description={`${student.name} is not in a batch run by ${activeFaculty.name}.`}
        action={
          <Link href="/admin/students" className={buttonVariants({ size: "sm", variant: "outline" })}>
            Back to your students
          </Link>
        }
      />
    );
  }
  const courseIds = getStudentCourseIds(student._id);
  const myCourses = courses.filter((c) => courseIds.includes(c._id));
  const primaryBatchCourseCount = batch
    ? myCourses.filter((c) => getStudentBatch(student._id, c._id)?._id === batch._id).length
    : 0;
  const extraCoursesCount = batch ? Math.max(0, myCourses.length - primaryBatchCourseCount) : myCourses.length;
  const feeSummary = getStudentFeeSummary(student._id);
  const attRate = getStudentAttendanceRate(student._id);
  const flags = getStudentRiskFlags(student._id);
  const certs = getStudentCertificates(student._id);
  const myAttempts = quizAttempts.filter((q) => q.studentId === student._id);
  const mySubs = submissions.filter((s) => s.studentId === student._id);
  const myFees = fees.filter((f) => f.studentId === student._id).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const myTickets = supportTickets.filter((t) => t.studentId === student._id);
  const myAttendance = attendance.filter((a) => a.studentId === student._id);
  const progressOf = (cid: string) => getCourseProgress(student._id, cid);
  const avgProgress = myCourses.length
    ? Math.round(myCourses.reduce((s, c) => s + progressOf(c._id).percentage, 0) / myCourses.length)
    : 0;
  const quizAvg = myAttempts.length ? Math.round(myAttempts.reduce((s, a) => s + a.percentage, 0) / myAttempts.length) : null;
  const tab = TABS.some((t) => t.key === values.tab) ? values.tab : "";
  const phoneDigits = student.phone.replace(/\D/g, "").slice(-10);
  const courseTitle = (id?: string) => courses.find((c) => c._id === id)?.title ?? "Classroom program";
  const facultyName = (id: string) => (id === "Admin" ? "FETA Admin" : faculty.find((f) => f._id === id)?.name ?? id);

  // ---- Attendance tab ----
  const attCourses = myCourses.filter((c) => requiresAttendance(c));
  const attCourseId = attCourses.some((c) => c._id === values.course) ? values.course : attCourses[0]?._id ?? "";
  const attFor = myAttendance
    .filter((a) => !attCourseId || !a.courseId || a.courseId === attCourseId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const attCourseRate = attCourseId ? getStudentAttendanceRate(student._id, attCourseId) : null;
  const months = [...new Set(attFor.map((a) => a.date.slice(0, 7)))];
  const month = months.includes(values.month) ? values.month : months[0] ?? "";
  const monthRecords = attFor.filter((a) => a.date.startsWith(month));
  const count = (st: "present" | "late" | "absent") => attFor.filter((a) => a.status === st).length;

  // ---- Activity tab ----
  const activity = [
    { at: student.joinedAt, icon: UserPlus, text: `Joined FETA · ${batch?.name ?? "no batch"}` },
    ...myFees.map((f) => ({
      at: f.paidAt,
      icon: CreditCard,
      text: `${PAYMENT_CATEGORY_LABEL[paymentCategory(f)]} ${formatINR(f.amount)} (${paymentStatus(f)}) · ${courseTitle(f.courseId)}`,
    })),
    ...certs.map((c) => ({ at: c.issuedAt, icon: Award, text: `Certificate ${c.certificateNo} · ${courseTitle(c.courseId)}` })),
    ...myAttempts.map((a) => ({
      at: a.attemptedAt,
      icon: HelpCircle,
      text: `Quiz "${modules.find((m) => m._id === a.moduleId)?.title ?? "module"}" · ${a.percentage}% ${a.passed ? "passed" : "not passed"}`,
    })),
    ...mySubs.map((s) => ({
      at: s.submittedAt,
      icon: ClipboardCheck,
      text: `Practical "${lessons.find((l) => l._id === s.lessonId)?.title ?? "lesson"}" · ${s.status.replace("_", " ")}${
        s.reviewedBy ? ` by ${facultyName(s.reviewedBy === "admin" ? "Admin" : s.reviewedBy)}` : ""
      }`,
    })),
    ...myTickets.map((t) => ({ at: t.createdAt, icon: MessageCircle, text: `Support: ${t.topic} (${t.status})` })),
    ...Object.entries(progress.lessonProgress).map(([lid, p]) => ({
      at: p.updatedAt,
      icon: BookOpen,
      text: `Watched "${lessons.find((l) => l._id === lid)?.title ?? "lesson"}" · ${Math.round(p.watchedPercent)}%`,
    })),
    ...(student.adminNotes ?? []).map((n) => ({ at: n.at, icon: StickyNote, text: `Note by ${facultyName(n.by)}: ${n.text}` })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const openEdit = () => {
    setEditForm({
      name: student.name,
      phone: student.phone,
      email: student.email,
      city: student.city,
      education: student.education,
      status: student.status,
      address: student.address ?? "",
      guardianName: student.guardianName ?? "",
      guardianPhone: student.guardianPhone ?? "",
      careerGoal: student.careerGoal ?? "",
      photoUrl: student.photoUrl ?? "",
      dob: student.dob ?? "",
      gender: student.gender ?? "",
      currentRole: student.currentRole ?? "",
    });
    setEditOpen(true);
  };

  const certStatus = certCourseId ? getCertificateStatus(student._id, certCourseId) : null;

  return (
    <div className="space-y-6">
      <Link href="/admin/students" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        <ArrowLeft className="h-4 w-4" /> Back to directory
      </Link>

      {/* Header */}
      <Card>
        <CardContent className="flex flex-col gap-5 p-6 md:flex-row md:items-start">
          <Avatar name={student.name} photoUrl={student.photoUrl} color={student.avatarColor} size="xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold">{student.name}</h1>
              <Badge variant={student.status === "active" ? "success" : "secondary"}>{student.status}</Badge>
            </div>
            <p className="font-mono text-xs text-slate-500">
              {student.rollNo}
              {student.city && ` · ${student.city}`} · joined {formatDate(student.joinedAt)}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {batch ? (
                <>
                  <span className="text-teal-600">
                    {batch.name} · {batch.timing}
                  </span>
                  {extraCoursesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setValues({ tab: "courses" })}
                      className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-700 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60 cursor-pointer"
                    >
                      +{plural(extraCoursesCount, "more course")}
                    </button>
                  )}
                </>
              ) : myCourses.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setValues({ tab: "courses" })}
                  className="text-teal-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded cursor-pointer"
                >
                  Self-paced (Recorded) · {plural(myCourses.length, "course")}
                </button>
              ) : (
                <span className="text-slate-500">No batch or course assigned</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`tel:${phoneDigits}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                <Phone className="h-3.5 w-3.5" /> {student.phone}
              </a>
              <a
                href={`https://wa.me/91${phoneDigits}`}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
              {student.email && (
                <a href={`mailto:${student.email}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                  <Mail className="h-3.5 w-3.5" /> Email
                </a>
              )}
            </div>
            {flags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {flags.map((f) => (
                  <Badge key={f.key} variant={f.key === "fees" || f.key === "attendance" ? "destructive" : "warning"}>
                    ⚠ {f.label}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          {canEditStudent && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={openEdit}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
              {canDeleteStudent && students.length > 1 && (
                <Button size="sm" variant="ghost" className="text-rose-500" onClick={() => setDeleteOpen(true)} aria-label="Remove student">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setValues({ tab: t.key })}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold cursor-pointer",
              tab === t.key
                ? "border-teal-600 text-teal-700 dark:text-teal-300"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {tab === "" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="Courses" value={String(myCourses.length)} />
            <Kpi label="Avg progress" value={`${avgProgress}%`} />
            <Kpi label="Attendance" value={attRate === null ? "—" : `${attRate}%`} tone={attRate !== null && attRate < attNeed ? "text-rose-500" : "text-teal-600"} />
            <Kpi label="Paid / due" value={`${formatINR(feeSummary.paidFee)}`} sub={`Due ${formatINR(feeSummary.pendingDue)}`} />
            <Kpi label="Certificates" value={String(certs.length)} />
            <Kpi label="Quiz average" value={quizAvg === null ? "—" : `${quizAvg}%`} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Progress per course</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {myCourses.length === 0 && <p className="text-sm text-slate-500">Not enrolled in any course.</p>}
                {myCourses.map((c) => {
                  const p = progressOf(c._id);
                  return (
                    <div key={c._id}>
                      <div className="mb-1 flex justify-between gap-2 text-xs font-semibold">
                        <span className="truncate">{c.title}</span>
                        <span>
                          {p.completedLessons}/{p.totalLessons} · {p.percentage}%
                        </span>
                      </div>
                      <Progress value={p.percentage} />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent activity</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {activity.slice(0, 6).map((a, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-xs">
                    <a.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                    <div>
                      <p>{a.text}</p>
                      <p className="text-slate-500">{formatDate(a.at)}</p>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setValues({ tab: "activity" })}
                  className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                >
                  See all activity
                </button>
              </CardContent>
            </Card>
            {can(currentUser?.role, "students.edit") && <StudentDocumentsCard student={student} />}
          </div>
        </div>
      )}

      {/* Courses & batches */}
      {tab === "courses" && (
        <div className="space-y-4">
          {canEnroll && (() => {
            const options = courses.filter((c) => !courseIds.includes(c._id));
            const picked = options.find((c) => c._id === enrollCourseId) ?? options[0];
            if (!picked) return null;
            const fee = enrollFee ?? picked.offerPrice;
            return (
              <Card>
                <CardContent className="flex flex-wrap items-end gap-3 p-4">
                  <div className="min-w-56 flex-1">
                    <label className="text-xs font-semibold" htmlFor="enroll-course">
                      Add to another course
                    </label>
                    <Select
                      id="enroll-course"
                      value={picked._id}
                      onChange={(e) => {
                        setEnrollCourseId(e.target.value);
                        setEnrollFee(null);
                      }}
                    >
                      {options.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.title} · {formatINR(c.offerPrice)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="w-32">
                    <label className="text-xs font-semibold" htmlFor="enroll-fee">
                      Fee to charge (₹)
                    </label>
                    <Input
                      id="enroll-fee"
                      type="number"
                      min={0}
                      value={fee}
                      onChange={(e) => setEnrollFee(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <Button
                    onClick={async () => {
                      const enr = await enrollment.enrollStudent(student._id, picked._id, fee);
                      if (!enr.ok) return toast.error(enr.error.message);
                      setEnrollCourseId("");
                      setEnrollFee(null);
                      toast.success(`${student.name} added to ${picked.title}. Collect the fee from Fees & Receipts.`);
                    }}
                  >
                    <Plus className="h-4 w-4" /> Enroll
                  </Button>
                  {requiresAttendance(picked) && (
                    <p className="w-full text-[11px] text-amber-600">
                      This is a classroom / live course: after enrolling, pick a batch for it on the course card below so
                      attendance can be marked.
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })()}
          {myCourses.length === 0 && <EmptyState icon={BookOpen} title="No courses yet" />}
          {myCourses.map((c) => {
            const p = progressOf(c._id);
            const enr = enrollments.find((e) => e.studentId === student._id && e.courseId === c._id);
            const courseBatch = getStudentBatch(student._id, c._id);
            const batchChoices = batches.filter(
              (b) => (b.assignedCourseIds ?? []).includes(c._id) && (b.status !== "completed" || b._id === courseBatch?._id)
            );
            const trainers = faculty.filter((f) => (c.facultyIds ?? []).includes(f._id));
            const remaining = lessons
              .filter((l) => l.courseId === c._id && l.status !== "draft" && !progress.completedLessonIds.includes(l._id))
              .sort((a, b) => a.dayNumber - b.dayNumber || a.order - b.order);
            // The next lesson the student can really open.
            const nextLesson = remaining.find((l) => isModuleUnlockedForStudent(l.moduleId, student._id).unlocked);
            const courseModules = modules.filter((m) => m.courseId === c._id).sort((a, b) => a.order - b.order);
            return (
              <Card key={c._id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <FormatBadge format={getCourseFormat(c)} />
                        <p className="font-bold">{c.title}</p>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {courseBatch
                          ? `${courseBatch.name} · ${courseBatch.timing}`
                          : requiresAttendance(c)
                          ? "No batch assigned for this course yet"
                          : "Self-paced (no batch)"}
                        {enr ? ` · enrolled ${formatDate(enr.enrolledAt)}` : ""}
                      </p>
                      {requiresAttendance(c) && can(currentUser?.role, "students.edit") && (
                        <Select
                          aria-label={`Batch for ${c.title}`}
                          className="mt-2 h-8 w-64 text-xs"
                          value={courseBatch?._id ?? ""}
                          onChange={async (e) => {
                            const target = batches.find((b) => b._id === e.target.value);
                            if (target && student.status === "active" && seatsTaken(students, enrollments, target._id) >= target.capacity) {
                              return toast.error(`${target.name} is full (${target.capacity} seats).`);
                            }
                            const res = await enrollment.assignBatch(student._id, e.target.value, c._id);
                            if (!res.ok) return toast.error(res.error.message);
                            toast.success(target ? `Moved to ${target.name}` : "Taken out of the batch");
                          }}
                        >
                          <option value="">No batch yet</option>
                          {batchChoices.map((b) => (
                            <option key={b._id} value={b._id}>
                              {b.name} · {b.timing}
                            </option>
                          ))}
                        </Select>
                      )}
                      {trainers.length > 0 && (
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <AvatarStack people={trainers} />
                          {trainers.map((t) => t.name).join(", ")}
                        </div>
                      )}
                    </div>
                    <div className="w-48 text-right text-xs">
                      <p className="font-semibold">
                        {p.completedLessons}/{p.totalLessons} lessons · {p.percentage}%
                      </p>
                      <Progress value={p.percentage} className="mt-1" />
                      <p className="mt-1 text-slate-500">
                        {nextLesson ? `Next: Day ${nextLesson.dayNumber} · ${nextLesson.title}` : remaining.length > 0 ? "Next module is locked" : "All lessons done"}
                      </p>
                    </div>
                  </div>
                  {courseModules.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Module access</p>
                      {courseModules.map((m) => {
                        const st = isModuleUnlockedForStudent(m._id, student._id);
                        const overridden =
                          progress.unlockedModuleOverrides.includes(m._id) || progress.lockedModuleOverrides.includes(m._id);
                        return (
                          <div
                            key={m._id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800"
                          >
                            <div>
                              <p className="text-xs font-bold">
                                {m.dayRange} · {m.title}
                              </p>
                              <p className="text-[11px] text-slate-500">{st.reason}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={st.unlocked ? "success" : "warning"}>{st.unlocked ? "Unlocked" : "Locked"}</Badge>
                              {isAdmin && overridden && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={async () => {
                                    const res = await perform(() => learning.toggleStudentModuleOverride(student._id, m._id, "clear"));
                                    if (res.ok) toast.info(`${m.title} follows the course rule again`);
                                  }}
                                >
                                  Use course rule
                                </Button>
                              )}
                              {isAdmin &&
                                (st.unlocked ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={async () => {
                                      const res = await perform(() => learning.toggleStudentModuleOverride(student._id, m._id, "lock"));
                                      if (res.ok) toast.info(`Locked ${m.title}`);
                                    }}
                                  >
                                    <Lock className="h-3.5 w-3.5" /> Lock
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    onClick={() => void perform(() => learning.toggleStudentModuleOverride(student._id, m._id, "unlock"), `Unlocked ${m.title}`)}
                                  >
                                    <Unlock className="h-3.5 w-3.5" /> Unlock
                                  </Button>
                                ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Attendance */}
      {tab === "attendance" &&
        (attCourses.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="No attendance for this student"
            description="Attendance applies to offline and live courses only. This student only has recorded courses."
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {attCourses.length > 1 && (
                <Select
                  value={attCourseId}
                  onChange={(e) => setValues({ course: e.target.value, month: "" })}
                  aria-label="Course"
                  className="w-auto text-xs"
                >
                  {attCourses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              )}
              {months.length > 0 && (
                <Select value={month} onChange={(e) => setValues({ month: e.target.value })} aria-label="Month" className="w-auto text-xs">
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                    </option>
                  ))}
                </Select>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    `attendance-${student.rollNo}.csv`,
                    ["Date", "Status", "Day", "Topic", "Source", "Watched %", "Marked by"],
                    attFor.map((a) => [
                      a.date,
                      a.status,
                      a.dayNumber ?? "",
                      a.topicTitle ?? "",
                      a.source === "auto_live" ? "Auto (live watch time)" : "Manual",
                      a.watchedPercent ?? "",
                      facultyName(a.markedBy),
                    ])
                  )
                }
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Kpi label="Rate" value={attCourseRate === null ? "—" : `${attCourseRate}%`} />
              <Kpi label="Present" value={String(count("present"))} tone="text-emerald-600" />
              <Kpi label="Late" value={String(count("late"))} tone="text-amber-600" />
              <Kpi label="Absent" value={String(count("absent"))} tone="text-rose-500" />
            </div>
            {month ? (
              <Card>
                <CardContent className="p-5">
                  <MonthGrid month={month} records={monthRecords} />
                  <div className="mt-4 flex gap-3 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-500" /> Present</span>
                    <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-400" /> Late</span>
                    <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-rose-500" /> Absent</span>
                    <span className="inline-flex items-center gap-1">A = auto from live watch time</span>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <EmptyState icon={CalendarCheck} title="No classes marked yet" />
            )}
          </div>
        ))}

      {/* Fees */}
      {tab === "fees" && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {myCourses.map((c) => {
              const f = getCourseFeeSummary(student._id, c._id);
              return (
                <Card key={c._id}>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold">{c.title}</p>
                      <Badge variant={f.status === "paid" ? "success" : f.status === "partial" ? "warning" : "destructive"}>
                        {f.netFee === 0 ? "Free" : f.status === "paid" ? "Paid" : f.status === "partial" ? "Partly paid" : "Unpaid"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 gap-2 text-center text-xs sm:grid-cols-3">
                      <div>
                        <p className="text-slate-500">Fee</p>
                        <p className="font-bold">{formatINR(f.netFee)}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Paid</p>
                        <p className="font-bold text-emerald-600">{formatINR(f.paid)}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Due</p>
                        <p className="font-bold text-rose-500">{formatINR(f.due)}</p>
                      </div>
                    </div>
                    <Progress value={f.netFee ? Math.round((f.paid / f.netFee) * 100) : 100} />
                    {canCollect && f.due > 0 && (
                      <Link
                        href={`/admin/fees?collect=${student._id}&course=${c._id}`}
                        className={cn(buttonVariants({ size: "sm" }), "w-full")}
                      >
                        <CreditCard className="h-3.5 w-3.5" /> Collect at centre
                      </Link>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payment history ({myFees.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {myFees.length === 0 && <p className="text-sm text-slate-500">No payments yet.</p>}
              {myFees.map((f) => (
                <div
                  key={f._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60"
                >
                  <div>
                    <p className="font-bold">
                      {f.receiptNo} · {courseTitle(f.courseId)}
                    </p>
                    <p className="text-slate-500">
                      {formatDate(f.paidAt)} · {f.mode} · {PAYMENT_CATEGORY_LABEL[paymentCategory(f)]} · {paymentStatus(f)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-teal-600">{formatINR(f.amount)}</span>
                    <Button size="sm" variant="outline" onClick={() => setReceipt(f)}>
                      <Receipt className="h-3.5 w-3.5" /> Receipt
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Certificates */}
      {tab === "certificates" && (
        <div className="grid gap-4 md:grid-cols-2">
          {myCourses.map((c) => {
            const st = getCertificateStatus(student._id, c._id);
            // Some courses are set to give no certificate.
            if (!st.offered && !st.certificate) {
              return (
                <Card key={c._id}>
                  <CardContent className="p-5">
                    <p className="font-bold">{c.title}</p>
                    <p className="mt-1 text-xs text-slate-500">This course does not give a certificate.</p>
                  </CardContent>
                </Card>
              );
            }
            const selfIssued = getCourseFormat(c) === "recorded";
            return (
              <Card key={c._id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold">{c.title}</p>
                    <Badge variant={st.certificate ? "success" : st.eligible ? "default" : "secondary"}>
                      {st.certificate ? "Issued" : st.eligible ? "Eligible" : `${st.metCount}/${st.checks.length} done`}
                    </Badge>
                  </div>
                  <ul className="space-y-1 text-xs">
                    {st.checks.map((ch) => (
                      <li key={ch.key} className={ch.met ? "text-emerald-700" : "text-slate-500"}>
                        {ch.met ? "✓" : "○"} {ch.label} · {ch.detail}
                      </li>
                    ))}
                  </ul>
                  {st.certificate && (
                    <p className="text-xs text-slate-500">
                      {st.certificate.certificateNo} · issued {formatDate(st.certificate.issuedAt)}
                    </p>
                  )}
                  {st.certificate && isAdmin && (() => {
                    const cert = st.certificate;
                    return (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] font-semibold" htmlFor={`grade-${cert._id}`}>
                            Grade
                          </label>
                          <Select
                            id={`grade-${cert._id}`}
                            className="h-8 text-xs"
                            value={cert.grade ?? ""}
                            onChange={(e) =>
                              void perform(() =>
                                certificates.updateCertificate(cert._id, {
                                  grade: (e.target.value || undefined) as typeof cert.grade,
                                })
                              )
                            }
                          >
                            <option value="">No grade</option>
                            <option value="Distinction">Distinction</option>
                            <option value="Merit">Merit</option>
                            <option value="Pass">Pass</option>
                          </Select>
                        </div>
                        {requiresAttendance(c) && (
                          <div>
                            <label className="text-[11px] font-semibold" htmlFor={`ceremony-${cert._id}`}>
                              Ceremony date
                            </label>
                            <Input
                              id={`ceremony-${cert._id}`}
                              type="date"
                              className="h-8 text-xs"
                              value={cert.ceremonyDate ?? ""}
                              onChange={(e) => void perform(() => certificates.updateCertificate(cert._id, { ceremonyDate: e.target.value || undefined }))}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setCertCourseId(c._id)}>
                      <FileText className="h-3.5 w-3.5" /> {st.certificate ? "View" : "Preview"}
                    </Button>
                    {isAdmin && !st.certificate && !selfIssued && (
                      <Button size="sm" onClick={() => setIssueCourseId(c._id)}>
                        <Award className="h-3.5 w-3.5" /> Issue
                      </Button>
                    )}
                    {selfIssued && !st.certificate && (
                      <span className="self-center text-[11px] text-slate-500">Student downloads it after finishing.</span>
                    )}
                    {isAdmin && st.certificate && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-500"
                        onClick={() => setRevokeCert({ id: st.certificate!._id, no: st.certificate!.certificateNo, selfIssued })}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {myCourses.length === 0 && <EmptyState icon={Award} title="No courses, so no certificates" />}
        </div>
      )}

      {/* Quizzes & practicals */}
      {tab === "learning" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quiz attempts ({myAttempts.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {myAttempts.length === 0 && <p className="text-sm text-slate-500">No quiz attempts yet.</p>}
              {[...new Set(myAttempts.map((a) => a.moduleId))].map((mid) => {
                const list = myAttempts.filter((a) => a.moduleId === mid);
                const best = Math.max(...list.map((a) => a.percentage));
                const quiz = quizzes.find((q) => q.moduleId === mid);
                const outOfAttempts = quiz && getQuizAccess(student._id, mid).blockedBy === "attempts";
                return (
                  <div key={mid} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                    <div>
                      <p className="font-semibold">{quiz?.title ?? modules.find((m) => m._id === mid)?.title ?? "Quiz"}</p>
                      <p className="text-slate-500">
                        {list.length} attempt(s) · last{" "}
                        {formatDate(list.reduce((d, a) => (a.attemptedAt > d ? a.attemptedAt : d), ""))}
                      </p>
                      {outOfAttempts && <p className="font-semibold text-rose-500">No attempts left</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={list.some((a) => a.passed) ? "success" : "destructive"}>Best {best}%</Badge>
                      {quiz && !list.some((a) => a.passed) && (
                        <Button size="sm" variant="outline" onClick={() => setResetQuiz({ id: quiz._id, title: quiz.title })}>
                          Reset attempts
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Practical submissions ({mySubs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {mySubs.length === 0 && <p className="text-sm text-slate-500">No practicals submitted yet.</p>}
              {mySubs.map((s) => (
                <div key={s._id} className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{lessons.find((l) => l._id === s.lessonId)?.title ?? "Practical"}</p>
                      {safeUrl(s.projectUrl, { allowRelative: false }) ? (
                        <a
                          href={safeUrl(s.projectUrl, { allowRelative: false })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-teal-700 hover:underline dark:text-teal-300"
                        >
                          Open submission
                        </a>
                      ) : (
                        <span className="text-slate-400">Invalid URL</span>
                      )}
                      <p className="text-slate-500">Submitted {formatDate(s.submittedAt)}</p>
                    </div>
                    <Badge variant={s.status === "approved" ? "success" : s.status === "pending" ? "warning" : "destructive"}>
                      {s.status === "needs_revision" ? "Needs changes" : s.status}
                    </Badge>
                  </div>
                  {s.adminFeedback && <p className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">Feedback: {s.adminFeedback}</p>}
                  {s.status === "pending" && (
                    <div className="space-y-2">
                      <Input
                        aria-label="Feedback"
                        placeholder="Feedback for the student"
                        value={feedback[s._id] ?? ""}
                        onChange={(e) => setFeedback((f) => ({ ...f, [s._id]: e.target.value }))}
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            review.run({ submissionId: s._id, status: "approved", feedback: feedback[s._id] || "Good work. Approved." }).then(
                              (r) => r.ok && toast.success("Practical approved")
                            )
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (!feedback[s._id]?.trim()) return toast.error("Write what needs to change.");
                            review
                              .run({ submissionId: s._id, status: "needs_revision", feedback: feedback[s._id] })
                              .then((r) => r.ok && toast.info("Sent back for changes"));
                          }}
                        >
                          Needs changes
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Activity */}
      {tab === "activity" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-2 p-4">
              <label className="text-xs font-semibold" htmlFor="s360-note">
                Add a private note (only admin and trainers see it)
              </label>
              <Textarea
                id="s360-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Called the guardian about attendance on 12 Dec."
              />
              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={!note.trim() || performing}
                  onClick={async () => {
                    const res = await perform(() => people.addStudentNote(student._id, note.trim()), "Note saved");
                    if (res.ok) setNote("");
                  }}
                >
                  <StickyNote className="h-3.5 w-3.5" /> Save note
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
              {activity.map((a, i) => (
                <div key={i} className="flex items-start gap-3 p-4 text-sm">
                  <a.icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div>
                    <p>{a.text}</p>
                    <p className="text-xs text-slate-500">{formatDate(a.at)}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Dialogs */}
      {certStatus && (
        <CertificateModal
          open={!!certCourseId}
          onOpenChange={(v) => !v && setCertCourseId(null)}
          student={student}
          course={courses.find((c) => c._id === certCourseId)}
          checks={certStatus.checks}
          eligible={certStatus.eligible}
          certificate={certStatus.certificate}
        />
      )}
      <FeeReceiptModal open={!!receipt} onOpenChange={(v) => !v && setReceipt(null)} payment={receipt} student={student} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Remove ${student.name}?`}
        description="Their fees, attendance, quiz results and certificates are deleted too. This can't be undone. To keep the record, set the status to Dropped instead."
        confirmLabel="Remove Student"
        destructive
        onConfirm={async () => {
          const res = await perform(() => people.deleteStudent(student._id), `${student.name} removed`);
          if (res.ok) router.push("/admin/students");
        }}
      />
      <ConfirmDialog
        open={!!issueCourseId}
        onOpenChange={(v) => !v && setIssueCourseId(null)}
        title="Issue official FETA certificate?"
        description={`Generate a certificate for ${student.name} (${student.rollNo}) · ${courseTitle(issueCourseId ?? undefined)}.${
          issueCourseId && getCertificateStatus(student._id, issueCourseId).eligible
            ? ""
            : " Not every condition is met yet; issue only if FETA has approved it."
        }`}
        confirmLabel="Issue certificate"
        destructive={false}
        onConfirm={async () => {
          if (!issueCourseId) return;
          const res = await certificates.issueCertificate(student._id, issueCourseId);
          setIssueCourseId(null);
          if (!res.ok) return toast.error(res.error.message);
          const certNo = res.data;
          toast.success(`Issued certificate ${certNo}`);
        }}
      />
      <ConfirmDialog
        open={!!resetQuiz}
        onOpenChange={(v) => !v && setResetQuiz(null)}
        title={`Reset attempts for "${resetQuiz?.title}"?`}
        description={`${student.name}'s past scores for this quiz are deleted and they can take it again from the first attempt.`}
        confirmLabel="Reset attempts"
        onConfirm={() => {
          const target = resetQuiz;
          setResetQuiz(null);
          if (target) void perform(() => learning.resetQuizAttempts(student._id, target.id), "Attempts reset");
        }}
      />
      <ConfirmDialog
        open={!!revokeCert}
        onOpenChange={(v) => !v && setRevokeCert(null)}
        title={`Revoke certificate ${revokeCert?.no}?`}
        description={`The certificate is removed and its verify code stops working. ${
          revokeCert?.selfIssued
            ? "The student can get a new one while every condition is still met."
            : "You can issue a new one later."
        }`}
        confirmLabel="Revoke"
        destructive
        onConfirm={() => {
          const target = revokeCert;
          setRevokeCert(null);
          if (target) void perform(() => certificates.revokeCertificate(target.id), "Certificate revoked");
        }}
      />

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit student details</DialogTitle>
          </DialogHeader>
          {editForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const err =
                  validateRequired(editForm.name, "Name") ||
                  validateIndianPhone(editForm.phone) ||
                  validateEmail(editForm.email, false) ||
                  (editForm.guardianPhone?.trim() ? validateIndianPhone(editForm.guardianPhone) : null);
                if (err) return toast.error(err);
                const dup = findDuplicateStudent(students, editForm.phone, editForm.email, student._id);
                if (dup) return toast.error(`That phone or email belongs to ${dup.name} (${dup.rollNo}).`);
                // Becoming active again takes a seat back in each of the student's batches.
                if (editForm.status === "active" && student.status !== "active") {
                  const full = studentBatches.find((b) => seatsTaken(students, enrollments, b._id) >= b.capacity);
                  if (full) return toast.error(`${full.name} is full (${full.capacity} seats).`);
                }
                const res = await perform(
                  () =>
                    people.updateStudent(student._id, {
                      ...editForm,
                      name: editForm.name.trim(),
                      email: editForm.email.trim(),
                      photoUrl: editForm.photoUrl || undefined,
                    }),
                  "Student profile updated"
                );
                if (res.ok) setEditOpen(false);
              }}
              className="space-y-3"
            >
              <MediaUploader
                kind="image"
                label="Profile photo"
                value={editForm.photoUrl ?? ""}
                onChange={(url) => setEditForm({ ...editForm, photoUrl: url })}
              />
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["name", "Full name"],
                    ["phone", "Phone"],
                    ["email", "Email"],
                    ["city", "City"],
                    ["education", "Education"],
                    ["careerGoal", "Career goal"],
                    ["guardianName", "Guardian name"],
                    ["guardianPhone", "Guardian phone"],
                  ] as const
                ).map(([k, l]) => (
                  <div key={k}>
                    <label className="text-xs font-semibold" htmlFor={`edit-${k}`}>
                      {l}
                    </label>
                    <Input
                      id={`edit-${k}`}
                      value={editForm[k] ?? ""}
                      onChange={(e) => setEditForm({ ...editForm, [k]: e.target.value })}
                    />
                  </div>
                ))}
                <div>
                  <label className="text-xs font-semibold" htmlFor="edit-dob">
                    Date of birth
                  </label>
                  <Input
                    id="edit-dob"
                    type="date"
                    value={editForm.dob ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold" htmlFor="edit-gender">
                    Gender
                  </label>
                  <Select
                    id="edit-gender"
                    value={editForm.gender ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  >
                    <option value="">Not given</option>
                    {withCurrent(GENDER_OPTIONS, editForm.gender).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold" htmlFor="edit-role">
                    Currently
                  </label>
                  <Select
                    id="edit-role"
                    value={editForm.currentRole ?? ""}
                    onChange={(e) => setEditForm({ ...editForm, currentRole: e.target.value })}
                  >
                    <option value="">Not given</option>
                    {withCurrent(CURRENT_STATUS_OPTIONS.map((o) => o.value), editForm.currentRole).map((v) => (
                      <option key={v} value={v}>
                        {CURRENT_STATUS_OPTIONS.find((o) => o.value === v)?.label ?? v}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold" htmlFor="edit-status">
                    Status
                  </label>
                  <Select
                    id="edit-status"
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as Student["status"] })}
                  >
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="inquiry">Inquiry</option>
                    <option value="dropped">Dropped</option>
                  </Select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold" htmlFor="edit-address">
                  Address
                </label>
                <Input
                  id="edit-address"
                  value={editForm.address ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                />
              </div>
              <p className="text-[11px] text-slate-500">Fees are changed from Fees & Receipts, not here.</p>
              <Button type="submit" className="w-full" disabled={performing}>
                Save changes
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The list plus the saved value when it is an older one no longer on the list. */
function withCurrent(options: string[], current?: string) {
  return current && !options.includes(current) ? [...options, current] : options;
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={cn("mt-1 text-xl font-extrabold", tone)}>{value}</p>
      {sub && <p className="text-[11px] text-rose-500">{sub}</p>}
    </div>
  );
}

/** Monday-first calendar of one month, coloured by attendance status. */
function MonthGrid({
  month,
  records,
}: {
  month: string;
  records: { date: string; status: "present" | "late" | "absent"; source?: string; topicTitle?: string }[];
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const byDay = new Map(records.map((r) => [Number(r.date.slice(8, 10)), r]));
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[260px]">
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-400">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {Array.from({ length: lead }).map((_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
          const r = byDay.get(d);
          return (
            <span
              key={d}
              title={r ? `${r.status}${r.topicTitle ? ` · ${r.topicTitle}` : ""}` : undefined}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-lg text-xs font-semibold",
                r ? ATT_COLOR[r.status] : "bg-slate-50 text-slate-400 dark:bg-slate-800/50"
              )}
            >
              {d}
              {r?.source === "auto_live" && <span className="absolute right-0.5 top-0 text-[8px]">A</span>}
            </span>
          );
        })}
      </div>
      </div>
    </div>
  );
}

export default function Student360Page() {
  return (
    <>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading student profile...</div>}>
        <Student360Content />
      </Suspense>
    </>
  );
}
