"use client";

import { useState } from "react";
import { BellRing, Pencil, Plus, Radio, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useLMS } from "@/context/LMSContext";
import { LiveSession, enrolledByDate, getBatchDayNumber, liveSessionState, liveWatchedPercent, toISODate } from "@/data";
import { toast } from "sonner";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/**
 * Live batches: schedule classes here; attendance is automatic. Each student's watch % comes
 * from join/leave times; "Finalize" writes the attendance (academy setting, default ≥ 50% → present).
 */
export function LiveSessionsPanel({ batchId }: { batchId: string }) {
  const {
    batches,
    courses,
    liveSessions,
    liveWatchLogs,
    enrollments,
    academy,
    getSyllabus,
    getCurriculumDay,
    getBatchStudents,
  } = useLMS();
  const { live } = useServices();
  const { perform, pending } = usePerform();
  const threshold = academy.livePresentPercent;
  const batch = batches.find((b) => b._id === batchId);
  const batchCourses = courses.filter((c) => (batch?.assignedCourseIds ?? []).includes(c._id));
  const sessions = liveSessions
    .filter((s) => s.batchId === batchId)
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
  const batchStudents = getBatchStudents(batchId, true);
  const now = new Date();

  const blank = () => ({
    courseId: batchCourses[0]?._id ?? "",
    date: toISODate(new Date()),
    start: "11:00",
    end: "13:00",
    title: "",
    joinUrl: "",
  });
  // null = form closed, "" = new class, otherwise the session being edited.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(blank);
  const [deleteTarget, setDeleteTarget] = useState<LiveSession | null>(null);

  // Program day + syllabus topic for the chosen date (used for the default title and attendance).
  const syllabus = getSyllabus(form.courseId);
  const dayNumber =
    batch && syllabus ? getBatchDayNumber(batch, syllabus.totalDays, new Date(`${form.date}T00:00:00`)) ?? undefined : undefined;
  const topic = dayNumber ? getCurriculumDay(form.courseId, dayNumber) : undefined;

  const openEdit = (s: LiveSession) => {
    setForm({
      courseId: s.courseId,
      date: toISODate(new Date(s.startAt)),
      start: hhmm(s.startAt),
      end: hhmm(s.endAt),
      title: s.title,
      joinUrl: s.joinUrl,
    });
    setEditingId(s._id);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const startAt = new Date(`${form.date}T${form.start}:00`);
    const endAt = new Date(`${form.date}T${form.end}:00`);
    if (!form.courseId) return toast.error("Assign a course to this batch first.");
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return toast.error("Choose the date and times.");
    if (!(endAt > startAt)) return toast.error("End time must be after the start time.");
    if (!/^https?:\/\//.test(form.joinUrl.trim())) return toast.error("Add the Zoom / Meet link (https://…).");
    const title = form.title.trim() || (topic ? `Day ${dayNumber}: ${topic.title}` : "Live class");
    const data = {
      courseId: form.courseId,
      batchId,
      title,
      dayNumber,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      joinUrl: form.joinUrl.trim(),
    };
    const res = await perform<unknown>(
      () => (editingId ? live.updateLiveSession(editingId, data) : live.addLiveSession(data)),
      editingId ? "Live class updated" : "Live class scheduled"
    );
    if (res.ok) setEditingId(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-rose-500" aria-hidden /> Live classes · automatic attendance
        </CardTitle>
        <p className="text-xs text-slate-500">
          A student is present when they watched at least {threshold}% of the class while it was live.
          Finalize a class after it ends to save attendance.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {editingId === null ? (
          <Button
            size="sm"
            onClick={() => {
              setForm(blank());
              setEditingId("");
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Schedule live class
          </Button>
        ) : (
          <form
            onSubmit={save}
            className="grid gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:grid-cols-4 dark:border-teal-900 dark:bg-teal-950/30"
          >
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Course</label>
              <Select aria-label="Course" value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
                {batchCourses.length === 0 && <option value="">No course assigned to this batch</option>}
                {batchCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold">Date</label>
              <Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold">Start</label>
                <Input aria-label="Start" type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold">End</label>
                <Input aria-label="End" type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Title</label>
              <Input aria-label="Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={topic ? `Day ${dayNumber}: ${topic.title}` : "Live class"}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Zoom / Meet link</label>
              <Input aria-label="Zoom / Meet link"
                value={form.joinUrl}
                onChange={(e) => setForm({ ...form, joinUrl: e.target.value })}
                placeholder="https://meet.google.com/…"
              />
            </div>
            <p className="text-[11px] text-slate-500 sm:col-span-4">
              {dayNumber ? `Program day ${dayNumber}${topic ? ` · ${topic.title}` : ""}` : "This date is outside the batch calendar."}
            </p>
            <div className="flex justify-end gap-2 sm:col-span-4">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                {editingId ? "Save class" : "Schedule class"}
              </Button>
            </div>
          </form>
        )}
        {sessions.length === 0 && <p className="text-xs text-slate-500">No live classes scheduled for this batch.</p>}
        {sessions.map((session) => {
          const state = liveSessionState(session, now);
          const classDate = toISODate(new Date(session.startAt));
          const expected = batchStudents.filter((s) => enrolledByDate(s, enrollments, session.courseId, classDate));
          const rows = expected.map((s) => ({
            student: s,
            pct: liveWatchedPercent(
              session,
              liveWatchLogs.filter((l) => l.sessionId === session._id && l.studentId === s._id),
              now
            ),
          }));
          return (
            <div key={session._id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{session.title}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(session.startAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {session.finalizedAt ? (
                    <Badge variant="success">Attendance saved</Badge>
                  ) : (
                    <Badge variant={state === "live" ? "destructive" : state === "ended" ? "warning" : "secondary"}>
                      {state === "live" ? "Live now" : state === "ended" ? "Ended · not finalized" : state === "joinable" ? "Starting soon" : "Upcoming"}
                    </Badge>
                  )}
                  {(state === "upcoming" || state === "joinable") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={async () => {
                        const res = await perform(() => live.sendLiveReminder(session._id));
                        if (!res.ok) return;
                        const n = res.data;
                        if (n === 0) toast.error("No active students in this batch to remind.");
                        else toast.success(`Reminder sent to ${n} student${n === 1 ? "" : "s"}`);
                      }}
                    >
                      <BellRing className="h-3.5 w-3.5" /> Remind
                    </Button>
                  )}
                  {!session.finalizedAt && (
                    <>
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Edit class" onClick={() => openEdit(session)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-rose-600"
                        aria-label="Delete class"
                        onClick={() => setDeleteTarget(session)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  {state === "ended" && (
                    <Button
                      size="sm"
                      variant={session.finalizedAt ? "outline" : "default"}
                      disabled={pending}
                      onClick={async () => {
                        const r = await perform(() => live.finalizeLiveSession(session._id));
                        if (r.ok) toast.success(`Attendance saved: ${r.data.present} present, ${r.data.absent} absent`);
                      }}
                    >
                      {session.finalizedAt ? "Recalculate" : "Finalize attendance"}
                    </Button>
                  )}
                </div>
              </div>
              {(state === "live" || state === "ended") && rows.length > 0 && (
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {rows.map(({ student, pct }) => (
                    <li key={student._id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/60">
                      <span className="truncate">{student.name}</span>
                      <span className={pct >= threshold ? "font-semibold text-emerald-600" : "font-semibold text-rose-500"}>
                        {pct}% · {pct >= threshold ? "present" : "absent"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </CardContent>
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title}"?`}
        description="Students will no longer see this class. Watch time recorded for it is removed too."
        confirmLabel="Delete class"
        destructive
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          void perform(() => live.deleteLiveSession(target._id), "Live class deleted").then((r) => {
            if (r.ok && target._id === editingId) setEditingId(null);
          });
        }}
      />
    </Card>
  );
}
