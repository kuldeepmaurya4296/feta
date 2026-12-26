"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { BellRing, Download, ExternalLink, Search, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/shared/Avatar";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { FileList } from "@/components/shared/FileAttachments";
import { useLMS } from "@/context/LMSContext";
import { useAction } from "@/hooks/useAction";
import { useServices } from "@/services";
import { useQueryState } from "@/hooks/useQueryState";
import { toISODate } from "@/data";
import { downloadCsv, formatDate, safeUrl } from "@/lib/utils";

const PAGE_SIZE = 10;
const FILTER_KEYS = ["q", "status", "course", "batch", "page"] as const;

function AdminPracticalsContent() {
  const {
    submissions: allSubmissions,
    students: allStudents,
    batches: allBatches,
    courses,
    lessons,
    activeFaculty,
    getStudentBatchIds,
    getStudentCourseIds,
    getPracticalDueDate,
  } = useLMS();
  const { learning } = useServices();
  const review = useAction(learning.reviewPractical);
  const [showOverdue, setShowOverdue] = useState(false);

  const { values, setValues, clear } = useQueryState(FILTER_KEYS);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [confirmTarget, setConfirmTarget] = useState<{
    id: string;
    studentName: string;
    status: "approved" | "needs_revision";
    feedback: string;
  } | null>(null);

  const scopedBatches = activeFaculty
    ? allBatches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : allBatches;
  const batchIdSet = new Set(scopedBatches.map((b) => b._id));
  const scopedStudents = activeFaculty
    ? allStudents.filter((s) => getStudentBatchIds(s._id).some((id) => batchIdSet.has(id)))
    : allStudents;
  const studentMap = new Map(scopedStudents.map((s) => [s._id, s]));
  const lessonMap = new Map(lessons.map((l) => [l._id, l]));
  const courseMap = new Map(courses.map((c) => [c._id, c]));

  const scopedSubmissions = allSubmissions.filter((sub) => studentMap.has(sub.studentId));
  const q = values.q.trim().toLowerCase();

  const filtered = scopedSubmissions.filter((sub) => {
    const st = studentMap.get(sub.studentId);
    const les = lessonMap.get(sub.lessonId);
    if (!st) return false;
    if (values.status && sub.status !== values.status) return false;
    if (values.batch && !getStudentBatchIds(st._id).includes(values.batch)) return false;
    if (values.course && les?.courseId !== values.course) return false;
    if (
      q &&
      !st.name.toLowerCase().includes(q) &&
      !st.rollNo.toLowerCase().includes(q) &&
      !(les?.title || "").toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  // Practicals past their due date that the student has not sent yet.
  const today = toISODate(new Date());
  const submittedKeys = new Set(allSubmissions.map((s) => `${s.studentId}:${s.lessonId}`));
  const overdue = scopedStudents
    .filter((s) => s.status === "active")
    .flatMap((s) => {
      const courseIds = new Set(getStudentCourseIds(s._id));
      return lessons
        .filter((l) => l.practicalPrompt && l.status !== "draft" && courseIds.has(l.courseId) && !submittedKeys.has(`${s._id}:${l._id}`))
        .map((l) => ({ student: s, lesson: l, due: getPracticalDueDate(s._id, l._id) }))
        .filter((r): r is typeof r & { due: string } => Boolean(r.due && r.due < today));
    })
    .sort((a, b) => a.due.localeCompare(b.due));
  const [reminding, setReminding] = useState(false);
  const remind = async (rows: typeof overdue) => {
    if (reminding) return;
    setReminding(true);
    let sent = 0;
    let failed: string | null = null;
    // One at a time, so a limit or a lost connection stops the run instead of failing every row.
    for (const r of rows) {
      const res = await learning.sendPracticalReminder(r.student._id, r.lesson._id, r.due);
      if (!res.ok) {
        failed = res.error.message;
        break;
      }
      sent += res.data;
    }
    setReminding(false);
    if (failed) toast.error(sent ? `Sent ${sent}, then stopped: ${failed}` : failed);
    else if (sent === 0) toast.error("No message went out. Check Settings → Messages.");
    else toast.success(`Sent ${sent} reminder message${sent === 1 ? "" : "s"}`);
  };

  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(lastPage, Math.max(1, Math.floor(Number(values.page)) || 1));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasFilters = Boolean(values.q || values.status || values.course || values.batch);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Practicals Review Queue
          </h1>
          <p className="text-sm text-slate-500">
            Review student practical submissions, share mentor feedback, and approve projects.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            downloadCsv(
              "feta-practicals.csv",
              ["Student", "Roll No", "Course", "Lesson", "Status", "Submitted", "Due", "Late", "URL"],
              filtered.map((sub) => {
                const st = studentMap.get(sub.studentId);
                const les = lessonMap.get(sub.lessonId);
                const crs = les ? courseMap.get(les.courseId) : undefined;
                return [
                  st?.name ?? "",
                  st?.rollNo ?? "",
                  crs?.title ?? "",
                  les?.title ?? "",
                  sub.status,
                  sub.submittedAt.slice(0, 10),
                  sub.dueDate ?? "",
                  sub.late ? "Yes" : "",
                  sub.projectUrl,
                ];
              })
            );
            toast.success("Practicals CSV exported");
          }}
        >
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total</p>
          <p className="mt-1 text-2xl font-extrabold">{scopedSubmissions.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pending</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">
            {scopedSubmissions.filter((s) => s.status === "pending").length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Approved</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">
            {scopedSubmissions.filter((s) => s.status === "approved").length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Needs Revision</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-600">
            {scopedSubmissions.filter((s) => s.status === "needs_revision").length}
          </p>
        </div>
      </div>

      {overdue.length > 0 && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={showOverdue}
                onClick={() => setShowOverdue((v) => !v)}
                className="text-sm font-bold text-rose-600 hover:underline cursor-pointer"
              >
                {overdue.length} practical{overdue.length === 1 ? "" : "s"} overdue, not sent yet {showOverdue ? "▴" : "▾"}
              </button>
              <Button size="sm" variant="outline" disabled={reminding} onClick={() => remind(overdue)}>
                <BellRing className="h-3.5 w-3.5" /> Remind all
              </Button>
            </div>
            {showOverdue && (
              <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {overdue.slice(0, 30).map((r) => (
                  <li key={`${r.student._id}:${r.lesson._id}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <Link href={`/admin/students/${r.student._id}`} className="font-semibold hover:text-teal-600">
                        {r.student.name}
                      </Link>{" "}
                      · Day {r.lesson.dayNumber}: {r.lesson.title} · <span className="text-rose-600">due {formatDate(r.due)}</span>
                    </span>
                    <Button size="sm" variant="ghost" disabled={reminding} onClick={() => remind([r])}>
                      Remind
                    </Button>
                  </li>
                ))}
                {overdue.length > 30 && <li className="py-2 text-slate-500">{overdue.length - 30} more…</li>}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={values.q}
                onChange={(e) => setValues({ q: e.target.value, page: "" })}
                placeholder="Search student, roll no, or lesson..."
                aria-label="Search practical submissions"
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Select
              aria-label="Filter by status"
              value={values.status}
              onChange={(e) => setValues({ status: e.target.value, page: "" })}
              className="w-full sm:w-40 h-9 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="approved">Approved</option>
              <option value="needs_revision">Needs Revision</option>
            </Select>
            <Select
              aria-label="Filter by course"
              value={values.course}
              onChange={(e) => setValues({ course: e.target.value, page: "" })}
              className="w-full sm:w-48 h-9 text-xs"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by batch"
              value={values.batch}
              onChange={(e) => setValues({ batch: e.target.value, page: "" })}
              className="w-full sm:w-44 h-9 text-xs"
            >
              <option value="">All Batches</option>
              {scopedBatches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.code}
                </option>
              ))}
            </Select>
          </div>
          {hasFilters && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Showing {filtered.length} submission(s)</span>
              <button
                type="button"
                onClick={clear}
                className="font-semibold text-teal-600 hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {paginated.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No practical submissions match"
          description={
            hasFilters
              ? "Try clearing or adjusting your filters."
              : "Student project submissions will appear here for review."
          }
          action={
            hasFilters ? (
              <Button size="sm" variant="outline" onClick={clear}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {paginated.map((sub) => {
            const st = studentMap.get(sub.studentId)!;
            const les = lessonMap.get(sub.lessonId);
            const crs = les ? courseMap.get(les.courseId) : undefined;
            const href = safeUrl(sub.projectUrl, { allowRelative: false });
            const draftFeedback = feedbackMap[sub._id] ?? "";

            return (
              <Card key={sub._id}>
                <CardContent className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={st.name} photoUrl={st.photoUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/admin/students/${st._id}`}
                            className="font-bold text-sm text-slate-900 hover:text-teal-600 dark:text-white"
                          >
                            {st.name}
                          </Link>
                          <span className="font-mono text-xs text-slate-500">{st.rollNo}</span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {crs?.title ? `${crs.title} · ` : ""}
                          {les ? `Day ${les.dayNumber}: ${les.title}` : "Practical Task"} ·{" "}
                          {formatDate(sub.submittedAt)}
                          {sub.dueDate && ` · due ${formatDate(sub.dueDate)}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {sub.late && <Badge variant="warning">Late</Badge>}
                      <Badge
                        variant={
                          sub.status === "approved"
                            ? "success"
                            : sub.status === "pending"
                            ? "warning"
                            : "destructive"
                        }
                      >
                        {sub.status === "needs_revision" ? "Needs Revision" : sub.status}
                      </Badge>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          Open Project <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : sub.projectUrl ? (
                        <Badge variant="secondary">Invalid URL</Badge>
                      ) : null}
                    </div>
                  </div>

                  {sub.files?.length ? <FileList files={sub.files} /> : null}

                  {sub.notes && (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                      {sub.notes}
                    </p>
                  )}

                  {sub.adminFeedback && (
                    <p className="rounded-xl bg-teal-50/70 p-3 text-xs text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                      <span className="font-bold">Mentor Feedback: </span>
                      {sub.adminFeedback}
                    </p>
                  )}

                  {sub.status === "pending" && (
                    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                      <Input
                        aria-label={`Feedback for ${st.name}`}
                        placeholder="Add mentor feedback (optional for approve, recommended for revision)..."
                        value={draftFeedback}
                        onChange={(e) =>
                          setFeedbackMap((m) => ({ ...m, [sub._id]: e.target.value }))
                        }
                        className="h-9 text-xs flex-1"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-rose-600 border-rose-200 hover:bg-rose-50"
                          onClick={() =>
                            setConfirmTarget({
                              id: sub._id,
                              studentName: st.name,
                              status: "needs_revision",
                              feedback:
                                draftFeedback.trim() ||
                                "Please review the rubric and resubmit.",
                            })
                          }
                        >
                          Needs Revision
                        </Button>
                        <Button
                          size="sm"
                          variant="mint"
                          onClick={() =>
                            setConfirmTarget({
                              id: sub._id,
                              studentName: st.name,
                              status: "approved",
                              feedback:
                                draftFeedback.trim() ||
                                "Well done! Project meets FETA standards.",
                            })
                          }
                        >
                          Approve
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <PaginationBar
        page={page}
        totalItems={filtered.length}
        pageSize={PAGE_SIZE}
        onPageChange={(p) => setValues({ page: p > 1 ? String(p) : "" })}
      />

      <ConfirmDialog
        open={!!confirmTarget}
        onOpenChange={(v) => !v && setConfirmTarget(null)}
        title={
          confirmTarget?.status === "approved"
            ? `Approve ${confirmTarget?.studentName}'s project?`
            : `Request revision from ${confirmTarget?.studentName}?`
        }
        description={confirmTarget?.feedback || ""}
        confirmLabel={confirmTarget?.status === "approved" ? "Approve" : "Send Revision"}
        destructive={confirmTarget?.status === "needs_revision"}
        onConfirm={async () => {
          if (confirmTarget) {
            const res = await review.run({
              submissionId: confirmTarget.id,
              status: confirmTarget.status,
              feedback: confirmTarget.feedback,
            });
            if (res.ok) toast.success(confirmTarget.status === "approved" ? "Practical approved!" : "Revision requested.");
          }
          setConfirmTarget(null);
        }}
      />
    </div>
  );
}

export default function AdminPracticalsPage() {
  return (
    <>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading practicals...</div>}>
        <AdminPracticalsContent />
      </Suspense>
    </>
  );
}
