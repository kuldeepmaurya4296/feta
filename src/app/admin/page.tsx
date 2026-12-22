"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  CreditCard,
  Mail,
  Megaphone,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { coursesWaitingForBatch, Enquiry, FORMAT_LABEL, getCourseFormat, paymentStatus } from "@/data";
import { formatDate, formatINR, safeUrl, plural } from "@/lib/utils";
import { validateUrl } from "@/lib/validation";
import { toast } from "sonner";

export default function AdminDashboardPage() {
  const {
    students: allStudents,
    batches: allBatches,
    courses,
    fees,
    attendance,
    submissions: allSubmissions,
    announcements,
    activeFaculty,
    getStudentCourseIds,
    getStudentFeeSummary,
    getStudentAttendanceRate,
    reviewSubmission,
    addAnnouncement,
    enquiries,
    updateEnquiry,
    deleteEnquiry,
    academy,
  } = useLMS();
  const attNeed = academy.certificateAttendancePercent;

  // Faculty view: the dashboard covers only this trainer's batches and their students.
  const batches = activeFaculty
    ? allBatches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : allBatches;
  const batchIdSet = new Set(batches.map((b) => b._id));
  const students = activeFaculty ? allStudents.filter((s) => batchIdSet.has(s.batchId)) : allStudents;
  const studentIdSet = new Set(students.map((s) => s._id));
  const submissions = activeFaculty ? allSubmissions.filter((s) => studentIdSet.has(s.studentId)) : allSubmissions;
  // The card shows what still needs a review; the full list is in the review queue.
  const pendingSubmissions = submissions.filter((s) => s.status === "pending");
  const publishedCourses = courses.filter((c) => c.published);
  const newEnquiries = enquiries.filter((e) => e.status === "new").length;

  const [annOpen, setAnnOpen] = useState(false);
  // Trainers post to their own batches; academy-wide notices come from FETA Admin.
  const blankNotice = { title: "", message: "", liveLink: "", batchId: activeFaculty ? "" : "all" };
  const [annForm, setAnnForm] = useState(blankNotice);
  const annBatchId = batches.some((b) => b._id === annForm.batchId)
    ? annForm.batchId
    : activeFaculty
    ? batches[0]?._id ?? ""
    : "all";
  const [reviewTarget, setReviewTarget] = useState<{
    id: string;
    studentName: string;
    status: "approved" | "needs_revision";
  } | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState("");

  const scopedAttendance = activeFaculty
    ? attendance.filter((a) => batchIdSet.has(a.batchId))
    : attendance;
  const scopedAnnouncements = activeFaculty
    ? announcements.filter((a) => a.batchId === "all" || batchIdSet.has(a.batchId))
    : announcements;
  const totalCollected = fees
    .filter((f) => paymentStatus(f) === "success")
    .reduce((s, f) => s + f.amount, 0);
  // Average only over students who have had at least one class marked.
  const markedRates = students
    .map((s) => getStudentAttendanceRate(s._id))
    .filter((r): r is number => r !== null);
  const avgAttendance = markedRates.length
    ? Math.round(markedRates.reduce((sum, r) => sum + r, 0) / markedRates.length)
    : null;

  const chartData = students.slice(0, 7).map((s) => {
    const fee = getStudentFeeSummary(s._id);
    return {
      name: s.name.split(" ")[0],
      Paid: fee.paidFee,
      Pending: fee.pendingDue,
    };
  });

  // Attendance trend grouped by date
  const uniqueDates = Array.from(new Set(scopedAttendance.map((a) => a.date))).sort();
  const attendanceTrend = uniqueDates.map((d) => {
    const dayRecs = scopedAttendance.filter((a) => a.date === d);
    const present = dayRecs.filter(
      (a) => a.status === "present" || a.status === "late"
    ).length;
    return {
      date: d.slice(5),
      Rate: dayRecs.length ? Math.round((present / dayRecs.length) * 100) : 100,
    };
  });

  const dueStudents = students
    .map((s) => {
      const fee = getStudentFeeSummary(s._id);
      return { student: s, paid: fee.paidFee, due: fee.pendingDue };
    })
    .filter((item) => item.due > 0)
    .sort((a, b) => b.due - a.due);
  const waitingForBatch = activeFaculty
    ? []
    : students
        .map((s) => {
          const ids = getStudentCourseIds(s._id);
          return { student: s, courses: coursesWaitingForBatch(s, courses.filter((c) => ids.includes(c._id)), batches) };
        })
        .filter((x) => x.courses.length > 0);
  const totalPending = dueStudents.reduce((sum, d) => sum + d.due, 0);

  const handleAddAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annForm.title.trim()) {
      toast.error("Announcement title is required.");
      return;
    }
    if (annForm.liveLink.trim()) {
      const urlErr = validateUrl(annForm.liveLink, false);
      if (urlErr) {
        toast.error(urlErr);
        return;
      }
    }
    if (!annBatchId) {
      toast.error("You have no batch to post to yet.");
      return;
    }
    const liveLink = annForm.liveLink.trim();
    addAnnouncement({
      title: annForm.title.trim(),
      message: annForm.message.trim(),
      liveLink: liveLink || undefined,
      batchId: annBatchId,
      type: liveLink ? "live_class" : "notice",
    });
    setAnnOpen(false);
    setAnnForm(blankNotice);
    toast.success("Announcement posted to Student Portal!");
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {activeFaculty ? `Hello, ${activeFaculty.name.split(" ")[0]}` : "FETA Admin Dashboard"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {activeFaculty
                ? "Your batches, students, daily attendance and practical reviews."
                : "Manage students, fees, daily attendance, courses & module unlocks."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAnnOpen(true)}>
              <Megaphone className="h-4 w-4 text-teal-600" /> Post Notice / Live Link
            </Button>
            <Link
              href="/admin/attendance"
              className={buttonVariants()}
            >
              <CalendarCheck className="h-4 w-4" /> Mark Attendance
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            index={0}
            title="Total Students"
            value={students.length}
            subtitle={(() => {
              const n = batches.filter((b) => b.status === "active").length;
              return `${n} active batch${n === 1 ? "" : "es"}`;
            })()}
            icon={Users}
            trend="FETA 30/60/90-Day"
            accent="teal"
          />
          {activeFaculty ? (
            <StatCard
              index={1}
              title="Practicals to review"
              value={submissions.filter((s) => s.status === "pending").length}
              subtitle={`${batches.length} batch(es) you run`}
              icon={ClipboardCheck}
              accent="emerald"
            />
          ) : (
            <StatCard
              index={1}
              title="Fees Collected"
              value={formatINR(totalCollected)}
              subtitle={`Pending: ${formatINR(totalPending)}`}
              icon={CreditCard}
              trend={`${plural(dueStudents.length, "student")} with dues`}
              accent="emerald"
            />
          )}
          <StatCard
            index={2}
            title="Avg Attendance"
            value={avgAttendance === null ? "—" : `${avgAttendance}%`}
            subtitle={`${attNeed}%+ required for certificate`}
            icon={CalendarCheck}
            accent="navy"
          />
          <StatCard
            index={3}
            title="Published Courses"
            value={publishedCourses.length}
            subtitle={(["offline", "live", "recorded"] as const)
              .map((k) => `${publishedCourses.filter((c) => getCourseFormat(c) === k).length} ${FORMAT_LABEL[k].split(" ")[0]}`)
              .join(" · ")}
            icon={BookOpen}
            accent="amber"
          />
        </div>

        {/* Charts Row */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Student Fee Status (Paid vs Pending)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Bar dataKey="Paid" fill="#0d9488" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Pending" fill="#e2e8f0" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Daily Attendance Trend (%)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={attendanceTrend}>
                    <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="Rate"
                      stroke="#0d9488"
                      fill="#0d9488"
                      fillOpacity={0.18}
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Widgets: Pending Dues + Practical Submissions */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-amber-500" /> Pending Course Fees ({dueStudents.length})
              </CardTitle>
              {!activeFaculty && (
                <Link
                  href="/admin/fees"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Manage Fees
                </Link>
              )}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {dueStudents.length === 0 ? (
                <p className="text-xs text-slate-500">All student fees are cleared!</p>
              ) : (
                dueStudents.slice(0, 6).map(({ student, paid, due }) => (
                  <div
                    key={student._id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <Link
                        href={`/admin/students/${student._id}`}
                        className="font-bold hover:text-teal-600"
                      >
                        {student.name}
                      </Link>
                      <p className="text-slate-500">
                        {student.rollNo} · Paid: {formatINR(paid)}
                      </p>
                    </div>
                    <Badge variant={paid === 0 ? "warning" : "destructive"}>
                      {paid === 0 ? `Pay Later: ${formatINR(due)}` : `Due: ${formatINR(due)}`}
                    </Badge>
                  </div>
                ))
              )}
              {dueStudents.length > 6 && (
                <p className="text-xs text-slate-500">
                  {dueStudents.length - 6} more{activeFaculty ? "." : " in Manage Fees."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Practical Submissions &amp; Latest Notice</CardTitle>
              <Link
                href="/admin/practicals"
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                Review Queue
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              {pendingSubmissions.length === 0 && (
                <p className="text-xs text-slate-500">No practicals waiting for review.</p>
              )}
              {pendingSubmissions.slice(0, 3).map((sub) => {
                const st = students.find((s) => s._id === sub.studentId);
                return (
                  <div
                    key={sub._id}
                    className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{st?.name || "Student"}</span>
                      <Badge variant="warning">pending</Badge>
                    </div>
                    <p className="mt-1 text-slate-500">{sub.notes}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      {safeUrl(sub.projectUrl, { allowRelative: false }) ? (
                        <a
                          href={safeUrl(sub.projectUrl, { allowRelative: false })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-teal-600 hover:underline truncate max-w-[180px]"
                        >
                          View Project Link
                        </a>
                      ) : (
                        <span className="text-slate-400">Invalid URL</span>
                      )}
                      {sub.status === "pending" && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-rose-600 border-rose-200 hover:bg-rose-50"
                            onClick={() => {
                              setReviewFeedback("");
                              setReviewTarget({
                                id: sub._id,
                                studentName: st?.name || "Student",
                                status: "needs_revision",
                              });
                            }}
                          >
                            Needs Revision
                          </Button>
                          <Button
                            size="sm"
                            variant="mint"
                            onClick={() => {
                              setReviewFeedback("Well done! Project meets FETA standards.");
                              setReviewTarget({
                                id: sub._id,
                                studentName: st?.name || "Student",
                                status: "approved",
                              });
                            }}
                          >
                            Approve
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {scopedAnnouncements[0] && (
                <div className="rounded-xl bg-teal-50/70 p-3 text-xs dark:bg-teal-950/40">
                  <p className="font-bold text-teal-800 dark:text-teal-200">
                    Latest Notice: {scopedAnnouncements[0].title}
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    {scopedAnnouncements[0].message}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {waitingForBatch.length > 0 && (
            <Card className="lg:col-span-12">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-amber-500" /> Waiting for a Batch ({waitingForBatch.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {waitingForBatch.map(({ student, courses: waiting }) => (
                  <div
                    key={student._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">
                        {student.name} <span className="font-normal text-slate-500">· {student.phone}</span>
                      </p>
                      <p className="text-slate-500">{waiting.map((c) => c.title).join(", ")}</p>
                    </div>
                    <Link href={`/admin/students/${student._id}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                      Assign batch
                    </Link>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {!activeFaculty && (
            <Card className="lg:col-span-12">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-teal-600" /> Website Enquiries ({newEnquiries} new)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {enquiries.length === 0 && (
                  <p className="text-xs text-slate-500">Messages from the Contact page appear here.</p>
                )}
                {enquiries.map((enq) => (
                  <div
                    key={enq._id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">
                        {enq.name} <span className="font-normal text-slate-500">· {formatDate(enq.createdAt)}</span>
                      </p>
                      <p className="text-slate-500">
                        <a href={`tel:${enq.phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-teal-600 hover:underline">
                          {enq.phone}
                        </a>
                        {enq.email && ` · ${enq.email}`}
                      </p>
                      <p className="mt-1 break-words text-slate-600 dark:text-slate-300">{enq.message}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Select
                        aria-label={`Status of enquiry from ${enq.name}`}
                        value={enq.status}
                        onChange={(e) => updateEnquiry(enq._id, e.target.value as Enquiry["status"])}
                        className="h-8 w-32 text-xs"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed</option>
                      </Select>
                      {enq.status === "closed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600"
                          onClick={() => {
                            deleteEnquiry(enq._id);
                            toast.success("Enquiry deleted");
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={annOpen} onOpenChange={setAnnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Post Batch Announcement / Live Class Link</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddAnnouncement} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Title *</label>
              <Input aria-label="Title"
                required
                placeholder="e.g. Today's Live Canva Workshop"
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Message</label>
              <Textarea aria-label="Message"
                placeholder="Session details..."
                value={annForm.message}
                onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Live Meet/Zoom URL</label>
                <Input aria-label="Live Meet/Zoom URL"
                  placeholder="https://meet.google.com/..."
                  value={annForm.liveLink}
                  onChange={(e) => setAnnForm({ ...annForm, liveLink: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Target Batch</label>
                <Select aria-label="Target Batch"
                  value={annBatchId}
                  onChange={(e) => setAnnForm({ ...annForm, batchId: e.target.value })}
                >
                  {!activeFaculty && <option value="all">All Batches</option>}
                  {batches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.code}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full">
              Publish Notice
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reviewTarget} onOpenChange={(v) => !v && setReviewTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewTarget?.status === "approved"
                ? `Approve ${reviewTarget.studentName}'s Project`
                : `Request Revision from ${reviewTarget?.studentName}`}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!reviewTarget) return;
              if (reviewTarget.status === "needs_revision" && !reviewFeedback.trim()) {
                toast.error("Please enter feedback explaining what needs revision.");
                return;
              }
              reviewSubmission(
                reviewTarget.id,
                reviewTarget.status,
                reviewFeedback.trim() || "Well done!"
              );
              toast.success(
                reviewTarget.status === "approved"
                  ? "Submission approved!"
                  : "Revision feedback sent to student!"
              );
              setReviewTarget(null);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold">
                Faculty Feedback {reviewTarget?.status === "needs_revision" ? "*" : "(Optional)"}
              </label>
              <Textarea
                rows={3}
                placeholder="Write constructive feedback..."
                value={reviewFeedback}
                onChange={(e) => setReviewFeedback(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={reviewTarget?.status === "needs_revision" ? "destructive" : "default"}
              >
                {reviewTarget?.status === "approved" ? "Confirm Approval" : "Send Revision Request"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
