"use client";

import { useState } from "react";
import { CheckCircle2, LifeBuoy, Mic2, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FieldError } from "@/components/shared/FieldError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { toISODate } from "@/data";
import { formatDate } from "@/lib/utils";
import { validateNumberRange, validateRequired } from "@/lib/validation";
import { toast } from "sonner";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";

export default function AdminGuestLecturesPage() {
  const {
    batches: allBatches,
    students: allStudents,
    guestLectures: allGuestLectures,
    supportTickets: allSupportTickets,
    activeFaculty,
    getSyllabus,
    getStudentBatchIds,
  } = useLMS();
  const { people, learning } = useServices();
  const { perform } = usePerform();

  // Viewing as a trainer: only their batches, those batches' students and their tickets.
  const batches = activeFaculty
    ? allBatches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : allBatches;
  const batchIds = new Set(batches.map((b) => b._id));
  const students = activeFaculty ? allStudents.filter((s) => getStudentBatchIds(s._id).some((id) => batchIds.has(id))) : allStudents;
  const studentIds = new Set(students.map((s) => s._id));
  const guestLectures = activeFaculty
    ? allGuestLectures.filter((g) => batchIds.has(g.batchId))
    : allGuestLectures;
  const scopedTickets = activeFaculty
    ? allSupportTickets.filter((t) => studentIds.has(t.studentId))
    : allSupportTickets;
  // Unanswered requests first.
  const ticketRank = { open: 0, scheduled: 1, resolved: 2 } as const;
  const supportTickets = [...scopedTickets].sort((a, b) => ticketRank[a.status] - ticketRank[b.status]);

  const blankForm = () => ({
    courseId: batches[0]?.assignedCourseIds?.[0] ?? "",
    batchId: batches[0]?._id || "",
    dayNumber: 1,
    title: "",
    speakerName: "",
    speakerRole: "",
    scheduledDate: toISODate(new Date()),
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(blankForm);
  const openCreate = () => {
    setEditingId(null);
    setForm(blankForm());
    setErrors({});
    setCreateOpen(true);
  };
  const openEdit = (gl: (typeof guestLectures)[number]) => {
    setEditingId(gl._id);
    setForm({
      courseId: gl.courseId,
      batchId: gl.batchId,
      dayNumber: gl.dayNumber,
      title: gl.title,
      speakerName: gl.speakerName,
      speakerRole: gl.speakerRole,
      scheduledDate: gl.scheduledDate,
    });
    setErrors({});
    setCreateOpen(true);
  };
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const [replyTicketId, setReplyTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyStatus, setReplyStatus] = useState<"scheduled" | "resolved">("resolved");

  // The lecture belongs to the course the chosen batch teaches; its day must fit that course.
  const formBatch = batches.find((b) => b._id === form.batchId);
  const batchCourseIds = formBatch?.assignedCourseIds ?? [];
  const formCourseId = batchCourseIds.includes(form.courseId) ? form.courseId : batchCourseIds[0] ?? form.courseId;
  const maxDay = getSyllabus(formCourseId)?.totalDays ?? 90;

  const handleAddLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      title: validateRequired(form.title, "Lecture title"),
      speakerName: validateRequired(form.speakerName, "Speaker name"),
      speakerRole: validateRequired(form.speakerRole, "Speaker role"),
      dayNumber: validateNumberRange(Number(form.dayNumber), 1, maxDay, "Day number"),
      batchId: formBatch ? null : "Choose a batch",
      scheduledDate: form.scheduledDate ? null : "Choose a date",
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    const payload = {
      ...form,
      courseId: formCourseId,
      dayNumber: Number(form.dayNumber),
      title: form.title.trim(),
      speakerName: form.speakerName.trim(),
      speakerRole: form.speakerRole.trim(),
    };
    const res = await perform<unknown>(
      () => (editingId ? people.updateGuestLecture(editingId, payload) : people.addGuestLecture(payload)),
      editingId ? "Guest lecture updated" : "Guest lecture scheduled!"
    );
    if (!res.ok) return;
    setCreateOpen(false);
    setForm(blankForm());
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Guest Lectures &amp; Extended Support Queue
            </h1>
            <p className="text-sm text-slate-500">
              Schedule guest sessions for any batch, mark who attended, and answer support &amp; doubt tickets.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Guest Lecture
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Mic2 className="h-4 w-4 text-teal-600" /> Guest Lectures ({guestLectures.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {guestLectures.length === 0 && (
                <p className="text-xs text-slate-500">No guest lectures scheduled yet.</p>
              )}
              {guestLectures.map((gl) => {
                const batchStudents = students.filter(
                  (s) => getStudentBatchIds(s._id).includes(gl.batchId) && (s.status === "active" || gl.attendedStudentIds.includes(s._id))
                );
                return (
                  <div
                    key={gl._id}
                    className="rounded-xl border border-slate-200 p-4 text-xs space-y-3 dark:border-slate-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Badge variant="default" className="mb-1">Day {gl.dayNumber}</Badge>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{gl.title}</p>
                        <p className="text-slate-500">
                          {gl.speakerName} ({gl.speakerRole}) · {formatDate(gl.scheduledDate)} ·{" "}
                          {allBatches.find((b) => b._id === gl.batchId)?.code ?? "No batch"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" aria-label="Edit lecture" onClick={() => openEdit(gl)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-500"
                          aria-label="Delete lecture"
                          onClick={() => setDeleteTarget({ id: gl._id, title: gl.title })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {batchStudents.length === 0 && (
                        <p className="text-[11px] text-slate-500">No active students in this batch.</p>
                      )}
                      {batchStudents.map((s) => {
                        const present = gl.attendedStudentIds.includes(s._id);
                        return (
                          <button
                            key={s._id}
                            type="button"
                            onClick={async () => {
                              const res = await perform(() => people.toggleGuestLectureAttendance(gl._id, s._id));
                              if (res.ok) toast.info(`${s.name}: ${present ? "marked absent" : "marked attended"}`);
                            }}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                              present
                                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                                : "border-slate-200 text-slate-500 dark:border-slate-800"
                            }`}
                          >
                            {present && <CheckCircle2 className="h-3 w-3" />}
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <LifeBuoy className="h-4 w-4 text-teal-600" /> Support &amp; Doubt Queue ({supportTickets.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {supportTickets.length === 0 && (
                <p className="text-xs text-slate-500">No support requests. Students raise them from Support.</p>
              )}
              {supportTickets.map((t) => {
                const st = students.find((s) => s._id === t.studentId);
                return (
                  <div
                    key={t._id}
                    className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-2 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {st?.name || "Student"} · {t.topic}
                      </span>
                      <Badge
                        variant={
                          t.status === "resolved"
                            ? "success"
                            : t.status === "scheduled"
                            ? "default"
                            : "warning"
                        }
                      >
                        {t.status}
                      </Badge>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{t.message}</p>
                    {t.preferredDate && (
                      <p className="text-[11px] text-slate-500">Slot Requested: {t.preferredDate}</p>
                    )}
                    {t.adminReply && (
                      <p className="rounded-lg bg-teal-50/70 p-2 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                        Reply: {t.adminReply}
                      </p>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setReplyTicketId(t._id);
                        setReplyText(t.adminReply || "");
                        setReplyStatus(t.type === "extended_support" ? "scheduled" : "resolved");
                      }}
                    >
                      Reply / Update Status
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Guest Lecture" : "Schedule Guest Lecture"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddLecture} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Lecture Title *</label>
              <Input aria-label="Lecture Title"
                value={form.title}
                onChange={(e) => {
                  setErrors((p) => ({ ...p, title: null }));
                  setForm({ ...form, title: e.target.value });
                }}
                aria-invalid={errors.title ? true : undefined}
              />
              <FieldError message={errors.title} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Speaker Name *</label>
                <Input aria-label="Speaker Name"
                  value={form.speakerName}
                  onChange={(e) => {
                    setErrors((p) => ({ ...p, speakerName: null }));
                    setForm({ ...form, speakerName: e.target.value });
                  }}
                  aria-invalid={errors.speakerName ? true : undefined}
                />
                <FieldError message={errors.speakerName} />
              </div>
              <div>
                <label className="text-xs font-semibold">Speaker Role *</label>
                <Input aria-label="Speaker Role"
                  value={form.speakerRole}
                  onChange={(e) => {
                    setErrors((p) => ({ ...p, speakerRole: null }));
                    setForm({ ...form, speakerRole: e.target.value });
                  }}
                  aria-invalid={errors.speakerRole ? true : undefined}
                />
                <FieldError message={errors.speakerRole} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Day # *</label>
                <Input aria-label="Day #"
                  type="number"
                  min={1}
                  max={maxDay}
                  value={form.dayNumber}
                  onChange={(e) => setForm({ ...form, dayNumber: Number(e.target.value) })}
                />
                <FieldError message={errors.dayNumber} />
              </div>
              <div>
                <label className="text-xs font-semibold">Date</label>
                <Input aria-label="Date"
                  type="date"
                  value={form.scheduledDate}
                  onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
                />
                <FieldError message={errors.scheduledDate} />
              </div>
              <div>
                <label className="text-xs font-semibold">Batch</label>
                <Select aria-label="Batch"
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                >
                  {batches.map((b) => (
                    <option key={b._id} value={b._id}>{b.code}</option>
                  ))}
                </Select>
                <FieldError message={errors.batchId} />
              </div>
            </div>
            <Button type="submit" className="w-full">{editingId ? "Save Changes" : "Schedule Lecture"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!replyTicketId} onOpenChange={(v) => !v && setReplyTicketId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Respond to Support Ticket</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!replyTicketId) return;
              if (!replyText.trim()) {
                toast.error("Please enter a mentor reply.");
                return;
              }
              const res = await perform(
                () => learning.updateSupportTicket(replyTicketId, { status: replyStatus, adminReply: replyText.trim() }),
                "Support ticket updated!"
              );
              if (res.ok) setReplyTicketId(null);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold">Status</label>
              <Select aria-label="Status"
                value={replyStatus}
                onChange={(e) => setReplyStatus(e.target.value as "scheduled" | "resolved")}
              >
                <option value="scheduled">Scheduled (Slot Confirmed)</option>
                <option value="resolved">Resolved</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold">Mentor Reply *</label>
              <Textarea aria-label="Mentor Reply"
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write guidance or confirm slot timing..."
              />
            </div>
            <Button type="submit" className="w-full">Save Response</Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title}"?`}
        description="This guest lecture and its attendance log will be removed."
        confirmLabel="Delete Lecture"
        destructive
        onConfirm={() => {
          if (deleteTarget) void perform(() => people.deleteGuestLecture(deleteTarget.id), "Guest lecture deleted.");
        }}
      />
    </>
  );
}
