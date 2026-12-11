"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Award, Lock, Pencil, Trash2, Unlock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CertificateModal } from "@/components/shared/CertificateModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { formatDate, formatINR } from "@/lib/utils";
import { toast } from "sonner";

function Student360Content() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    students,
    batches,
    courses,
    modules,
    fees,
    attendance,
    quizAttempts,
    getStudentFeeSummary,
    getStudentAttendanceRate,
    getCertificateStatus,
    getStudentCourseIds,
    getCourseProgress,
    isModuleUnlockedForStudent,
    toggleStudentModuleOverride,
    updateStudent,
    deleteStudent,
    issueCertificate,
  } = useLMS();
  const [confirmIssueCert, setConfirmIssueCert] = useState(false);

  const student = students.find((s) => s._id === params.id) || students[0];
  const batch = batches.find((b) => b._id === student.batchId);
  const { paidFee: paid, pendingDue: pending } = getStudentFeeSummary(student._id);
  const attRate = getStudentAttendanceRate(student._id);
  const studentFees = fees.filter((f) => f.studentId === student._id);
  const studentQuizzes = quizAttempts.filter((q) => q.studentId === student._id);
  const enrolledCourseIds = getStudentCourseIds(student._id);
  const enrolledCourses = courses.filter((c) => enrolledCourseIds.includes(c._id));

  // Certificates are per course: admin picks which course to preview / issue.
  const [certCourseChoice, setCertCourseChoice] = useState("");
  const certCourseId = enrolledCourseIds.includes(certCourseChoice)
    ? certCourseChoice
    : getCertificateStatus(student._id).courseId ?? enrolledCourseIds[0] ?? "";
  const certificate = getCertificateStatus(student._id, certCourseId);
  const certEligible = certificate.eligible;
  const [, setRefresh] = useState(0);
  const [certOpen, setCertOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: student.name,
    phone: student.phone,
    email: student.email,
    city: student.city,
    education: student.education,
    status: student.status,
    batchId: student.batchId,
    totalFee: student.totalFee,
  });
  const studentAttendance = attendance
    .filter((a) => a.studentId === student._id)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/students"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft className="h-4 w-4" /> Back to Directory
          </Link>
          <div className="flex items-center gap-2">
            {enrolledCourses.length > 1 && (
              <select
                value={certCourseId}
                onChange={(e) => setCertCourseChoice(e.target.value)}
                aria-label="Certificate course"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {enrolledCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}
            <Badge variant={certificate.certificate ? "success" : certEligible ? "success" : "warning"}>
              <Award className="h-3.5 w-3.5" />
              {certificate.certificate
                ? `Issued ${certificate.certificate.certificateNo}`
                : certEligible
                ? "Eligible for certificate"
                : `Certificate: ${certificate.metCount} of ${certificate.checks.length} done`}
            </Badge>
            <Button size="sm" variant="outline" onClick={() => setCertOpen(true)}>
              Preview Certificate
            </Button>
            {!certificate.certificate && certificate.courseId && (
              <Button
                size="sm"
                onClick={() => setConfirmIssueCert(true)}
              >
                Issue Certificate
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditForm({
                  name: student.name,
                  phone: student.phone,
                  email: student.email,
                  city: student.city,
                  education: student.education,
                  status: student.status,
                  batchId: student.batchId,
                  totalFee: student.totalFee,
                });
                setEditOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Button>
            {students.length > 1 && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardContent className="p-6 flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-2xl text-xl font-extrabold text-white ${student.avatarColor}`}
              >
                {student.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <div>
                <h1 className="text-2xl font-extrabold">{student.name}</h1>
                <p className="text-xs font-mono text-slate-500">
                  {student.rollNo} · {student.phone} · {student.city}
                </p>
                <p className="mt-1 text-xs font-semibold text-teal-600">
                  {batch?.name}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 text-center sm:grid-cols-3 sm:gap-6">
              <div>
                <p className="text-xs text-slate-500">Attendance</p>
                <p className="text-xl font-extrabold text-teal-600">{attRate === null ? "—" : `${attRate}%`}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Paid</p>
                <p className="text-xl font-extrabold">{formatINR(paid)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Due</p>
                <p className="text-xl font-extrabold text-rose-500">
                  {formatINR(pending)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Module Lock / Unlock Overrides */}
          <Card>
            <CardHeader>
              <CardTitle>Module Access & Admin Overrides</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {enrolledCourses.map((c) => {
                const prog = getCourseProgress(student._id, c._id);
                return (
                  <div key={c._id} className="mb-2">
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="truncate pr-2">{c.title}</span>
                      <span>
                        {prog.completedLessons}/{prog.totalLessons} ({prog.percentage}%)
                      </span>
                    </div>
                    <Progress value={prog.percentage} />
                  </div>
                );
              })}
              {modules
                .filter((m) => m.courseId === (enrolledCourses[0]?._id || "course_03_expert"))
                .map((m) => {
                  const status = isModuleUnlockedForStudent(m._id, student._id);
                  return (
                    <div
                      key={m._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div>
                        <p className="text-xs font-bold">{m.title}</p>
                        <p className="text-[11px] text-slate-500">{status.reason}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={status.unlocked ? "success" : "warning"}>
                          {status.unlocked ? "Unlocked" : "Locked"}
                        </Badge>
                        {status.unlocked ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              toggleStudentModuleOverride(student._id, m._id, "lock");
                              setRefresh((r) => r + 1);
                              toast.info(`Locked ${m.title} for ${student.name}`);
                            }}
                          >
                            <Lock className="h-3.5 w-3.5" /> Lock
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => {
                              toggleStudentModuleOverride(student._id, m._id, "unlock");
                              setRefresh((r) => r + 1);
                              toast.success(`Unlocked ${m.title} for ${student.name}`);
                            }}
                          >
                            <Unlock className="h-3.5 w-3.5" /> Force Unlock
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </CardContent>
          </Card>

          {/* Fee Ledger & Quiz History */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Fee Payment History</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {studentFees.map((f) => (
                  <div
                    key={f._id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60"
                  >
                    <div>
                      <p className="font-bold">{f.receiptNo}</p>
                      <p className="text-slate-500">
                        {formatDate(f.paidAt)} · {f.mode} · {f.note}
                      </p>
                    </div>
                    <span className="font-extrabold text-teal-600">
                      {formatINR(f.amount)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Quiz Attempts</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {studentQuizzes.length === 0 ? (
                  <p className="text-xs text-slate-500">No quiz attempts yet.</p>
                ) : (
                  studentQuizzes.map((qa) => (
                    <div
                      key={qa._id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <span>
                        Score: {qa.score}/{qa.totalQuestions} ({qa.percentage}%)
                      </span>
                      <Badge variant={qa.passed ? "success" : "destructive"}>
                        {qa.passed ? "Passed" : "Retry"}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Attendance Log ({studentAttendance.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-48 overflow-y-auto">
                {studentAttendance.length === 0 ? (
                  <p className="text-xs text-slate-500">No attendance marked yet.</p>
                ) : (
                  studentAttendance.map((a) => (
                    <div
                      key={a._id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <span>{formatDate(a.date)}</span>
                      <Badge
                        variant={
                          a.status === "present"
                            ? "success"
                            : a.status === "late"
                            ? "warning"
                            : "destructive"
                        }
                        className="uppercase"
                      >
                        {a.status}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
      <CertificateModal
        open={certOpen}
        onOpenChange={setCertOpen}
        student={student}
        course={courses.find((c) => c._id === certCourseId)}
        checks={certificate.checks}
        eligible={certEligible}
        certificate={certificate.certificate}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Remove ${student.name}?`}
        description="This will remove the student record from the directory."
        confirmLabel="Remove Student"
        onConfirm={() => {
          deleteStudent(student._id);
          toast.success(`${student.name} removed`);
          router.push("/admin/students");
        }}
      />
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Student Details</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateStudent(student._id, {
                ...editForm,
                totalFee: Number(editForm.totalFee),
              });
              setEditOpen(false);
              toast.success("Student profile updated!");
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold">Full Name</label>
              <Input
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Email</label>
                <Input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Education</label>
                <Input
                  value={editForm.education}
                  onChange={(e) => setEditForm({ ...editForm, education: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Phone</label>
                <Input
                  required
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Status</label>
                <Select
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      status: e.target.value as "active" | "completed" | "inquiry" | "dropped",
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="inquiry">Inquiry</option>
                  <option value="dropped">Dropped</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Batch</label>
                <Select
                  value={editForm.batchId}
                  onChange={(e) => setEditForm({ ...editForm, batchId: e.target.value })}
                >
                  {batches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Total Fee (₹)</label>
                <Input
                  type="number"
                  value={editForm.totalFee}
                  onChange={(e) =>
                    setEditForm({ ...editForm, totalFee: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <Button type="submit" className="w-full">
              Save Changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmIssueCert}
        onOpenChange={setConfirmIssueCert}
        title="Issue Official FETA Certificate?"
        description={`Generate an official certificate for ${student.name} (${student.rollNo}) — ${courses.find((c) => c._id === certCourseId)?.title ?? "course"}.${certEligible ? "" : " Not every condition is met yet; issue only if FETA has approved it."}`}
        confirmLabel="Issue Certificate"
        onConfirm={() => {
          const certNo = issueCertificate(student._id, certCourseId);
          setConfirmIssueCert(false);
          toast.success(`Issued Certificate ${certNo}!`);
        }}
      />
    </AppShell>
  );
}

export default function Student360Page() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading student profile...</div>}>
      <Student360Content />
    </Suspense>
  );
}
