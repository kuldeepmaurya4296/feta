"use client";

import { useMemo, useState } from "react";
import { CalendarDays, CheckCheck, Download, Eye, TableProperties } from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";
import { AttendanceToggle } from "@/components/shared/AttendanceToggle";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { LiveSessionsPanel } from "@/components/admin/LiveSessionsPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { Student, getBatchDayNumber, toISODate } from "@/data";
import { downloadCsv, formatDate, plural } from "@/lib/utils";
import { toast } from "sonner";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";

export default function AdminAttendancePage() {
  const {
    batches: allBatches,
    students,
    attendance,
    activeFaculty,
    getStudentAttendanceRate,
    getSyllabus,
    getCurriculumDay,
    academy,
    getStudentBatchIds,
  } = useLMS();
  const { attendance: marks } = useServices();
  const { perform } = usePerform();
  const attNeed = academy.certificateAttendancePercent;
  // Faculty view: a trainer marks attendance for their own batches only.
  const batches = activeFaculty
    ? allBatches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : allBatches;

  const [viewMode, setViewMode] = useState<"daily" | "register">("daily");
  const [rawBatchId, setBatchId] = useState(batches[0]?._id ?? "");
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);
  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);

  // Switching "Viewing as" can leave a batch selected that this trainer doesn't run.
  const batchId =
    batches.some((b) => b._id === rawBatchId) ? rawBatchId : (batches[0]?._id ?? rawBatchId);
  const selectedBatch = batches.find((b) => b._id === batchId);
  const primaryCourseId = selectedBatch?.assignedCourseIds?.[0] ?? "";
  const syllabus = getSyllabus(primaryCourseId);
  const selectedDateObj = new Date(`${date}T00:00:00`);
  const isSunday = selectedDateObj.getDay() === 0;
  const isHoliday = (selectedBatch?.holidays || []).includes(date);
  const batchDay =
    selectedBatch && syllabus
      ? getBatchDayNumber(selectedBatch, syllabus.totalDays, selectedDateObj)
      : null;
  const dayTopic =
    batchDay && syllabus ? getCurriculumDay(primaryCourseId, batchDay) : undefined;
  const batchStarted = Boolean(selectedBatch) && date >= (selectedBatch?.startDate ?? "");
  const attMeta = {
    dayNumber: batchDay ?? undefined,
    topicTitle: dayTopic?.title,
  };

  const batchStudents = useMemo(
    () => students.filter((s) => getStudentBatchIds(s._id).includes(batchId) && s.status === "active"),
    [students, batchId, getStudentBatchIds]
  );

  const batchRecords = useMemo(
    () => attendance.filter((a) => a.batchId === batchId),
    [attendance, batchId]
  );

  // The register also keeps students who finished, left or moved but have records here.
  const registerStudents = useMemo(() => {
    const withRecords = new Set(batchRecords.map((a) => a.studentId));
    return students.filter((s) => (getStudentBatchIds(s._id).includes(batchId) && s.status === "active") || withRecords.has(s._id));
  }, [students, batchId, batchRecords, getStudentBatchIds]);

  const allBatchDates = useMemo(
    () =>
      Array.from(new Set(batchRecords.map((a) => a.date))).sort((a, b) =>
        b.localeCompare(a)
      ),
    [batchRecords]
  );

  const presentToday = batchStudents.filter((s) => {
    const rec = batchRecords.find((a) => a.studentId === s._id && a.date === date);
    return rec?.status === "present" || rec?.status === "late";
  }).length;

  const historyRecords = useMemo(() => {
    if (!historyStudent) return [];
    return attendance
      .filter((a) => a.studentId === historyStudent._id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, historyStudent]);

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Attendance Management
            </h1>
            <p className="text-sm text-slate-500">
              Mark daily attendance or inspect the complete batch attendance register.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode("daily")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "daily"
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" /> Daily Marking
              </button>
              <button
                type="button"
                onClick={() => setViewMode("register")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "register"
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                <TableProperties className="h-3.5 w-3.5" /> Complete Register ({plural(allBatchDates.length, "Day")})
              </button>
            </div>

            <Button
              variant="outline"
              onClick={() => {
                if (viewMode === "register") {
                  const orderedDates = [...allBatchDates].reverse();
                  downloadCsv(
                    `feta-complete-attendance-${selectedBatch?.code || batchId}.csv`,
                    ["Roll No", "Student Name", ...orderedDates, "Present", "Late", "Absent", "Overall %"],
                    registerStudents.map((s) => {
                      const recs = batchRecords.filter((r) => r.studentId === s._id);
                      const p = recs.filter((r) => r.status === "present").length;
                      const l = recs.filter((r) => r.status === "late").length;
                      const a = recs.filter((r) => r.status === "absent").length;
                      return [
                        s.rollNo,
                        s.name,
                        ...orderedDates.map(
                          (d) => recs.find((r) => r.date === d)?.status?.[0]?.toUpperCase() || "-"
                        ),
                        p,
                        l,
                        a,
                        getStudentAttendanceRate(s._id) ?? "",
                      ];
                    })
                  );
                } else {
                  downloadCsv(
                    `feta-attendance-${date}.csv`,
                    ["Roll No", "Student Name", "Date", "Status", "Overall %"],
                    batchStudents.map((s) => {
                      const rec = batchRecords.find(
                        (a) => a.studentId === s._id && a.date === date
                      );
                      return [
                        s.rollNo,
                        s.name,
                        date,
                        rec?.status || "unmarked",
                        getStudentAttendanceRate(s._id) ?? "",
                      ];
                    })
                  );
                }
                toast.success("Attendance CSV exported!");
              }}
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>

            {viewMode === "daily" && (
              <Button onClick={() => setConfirmMarkAll(true)} disabled={batchStudents.length === 0 || !batchStarted}>
                <CheckCheck className="h-4 w-4" /> Mark All Present
              </Button>
            )}
          </div>
        </div>

        {selectedBatch?.mode === "live" && <LiveSessionsPanel key={selectedBatch._id} batchId={selectedBatch._id} />}

        {viewMode === "daily" ? (
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Showing {plural(batchStudents.length, "Student")} · {presentToday} Present on {date}
                </CardTitle>
                <p className="mt-1 text-xs text-slate-500">
                  {!selectedBatch ? (
                    "No batch to mark."
                  ) : !batchStarted ? (
                    <span className="font-semibold text-amber-600">
                      This batch starts on {formatDate(selectedBatch.startDate)}. Pick a later date to mark attendance.
                    </span>
                  ) : isSunday || isHoliday ? (
                    <span className="font-semibold text-amber-600">
                      Note: {date} is a {isSunday ? "Sunday" : "Batch Holiday"}.
                    </span>
                  ) : batchDay && syllabus ? (
                    <span>
                      Day {batchDay} of {syllabus.totalDays}
                      {dayTopic ? ` · ${dayTopic.title}` : ""}
                    </span>
                  ) : (
                    "This batch's course has no day plan yet. Attendance can still be marked."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Select
                  aria-label="Batch"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="w-full sm:w-60"
                >
                  {batches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
                <Input
                  aria-label="Attendance date"
                  type="date"
                  value={date}
                  max={toISODate(new Date())}
                  // Attendance is for today or earlier; ignore a cleared or future date.
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v && v <= toISODate(new Date())) setDate(v);
                  }}
                  className="w-full sm:w-44"
                />
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {batchStudents.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No active students in this batch yet.
                </p>
              ) : (
                batchStudents.map((s) => {
                  const record = batchRecords.find(
                    (a) => a.studentId === s._id && a.date === date
                  );
                  const rate = getStudentAttendanceRate(s._id);
                  return (
                    <div
                      key={s._id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4 transition-colors hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={s.name} photoUrl={s.photoUrl} color={s.avatarColor} size="md" />
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {s.name}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono">{s.rollNo}</span>
                            <span>·</span>
                            <Badge variant={rate === null ? "secondary" : rate >= attNeed ? "success" : "warning"}>
                              {rate === null ? "No classes yet" : `Overall: ${rate}%`}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setHistoryStudent(s)}
                        >
                          <Eye className="h-3.5 w-3.5" /> Full Log
                        </Button>
                        {batchStarted && (
                          <AttendanceToggle
                            id={`${s._id}-${date}`}
                            value={record?.status}
                            onChange={(status) => {
                              void perform(() => marks.setAttendanceStatus(s._id, batchId, date, status, attMeta), `${s.name} marked ${status}`);
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Complete Attendance Register — {selectedBatch?.name}
                </CardTitle>
                <p className="mt-1 text-xs text-slate-500">
                  Click any date header to edit that day&apos;s attendance, or click a student to view their complete log.
                </p>
              </div>
              <Select
                aria-label="Batch"
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full sm:w-64"
              >
                {batches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </CardHeader>

            <CardContent className="overflow-x-auto">
              {allBatchDates.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No attendance dates recorded for this batch yet.
                </p>
              ) : (
                <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-3 pr-4 font-bold sticky left-0 bg-white dark:bg-slate-900">
                        Student
                      </th>
                      {allBatchDates.map((d) => (
                        <th key={d} className="px-2.5 py-3 text-center font-semibold whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setDate(d);
                              setViewMode("daily");
                            }}
                            className="hover:text-teal-600 hover:underline cursor-pointer"
                            title="Click to edit this date"
                          >
                            {d.slice(5)}
                          </button>
                        </th>
                      ))}
                      <th className="px-3 py-3 text-center font-bold">P / L / A</th>
                      <th className="pl-3 py-3 text-right font-bold">Overall %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {registerStudents.map((s) => {
                      const recs = batchRecords.filter((r) => r.studentId === s._id);
                      const p = recs.filter((r) => r.status === "present").length;
                      const l = recs.filter((r) => r.status === "late").length;
                      const a = recs.filter((r) => r.status === "absent").length;
                      const rate = getStudentAttendanceRate(s._id);
                      return (
                        <tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 pr-4 sticky left-0 bg-white dark:bg-slate-900">
                            <button
                              type="button"
                              onClick={() => setHistoryStudent(s)}
                              className="text-left hover:text-teal-600 cursor-pointer"
                            >
                              <p className="font-bold text-slate-900 dark:text-white">{s.name}</p>
                              <p className="font-mono text-[10px] text-slate-400">{s.rollNo}</p>
                            </button>
                          </td>
                          {allBatchDates.map((d) => {
                            const rec = recs.find((r) => r.date === d);
                            return (
                              <td key={d} className="px-2.5 py-3 text-center">
                                {rec ? (
                                  <span
                                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold uppercase ${
                                      rec.status === "present"
                                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                        : rec.status === "late"
                                        ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                                        : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                                    }`}
                                    title={`${d}: ${rec.status}${rec.topicTitle ? ` (${rec.topicTitle})` : ""}`}
                                  >
                                    {rec.status[0]}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-3 text-center font-mono whitespace-nowrap">
                            <span className="text-emerald-600 font-bold">{p}</span> /{" "}
                            <span className="text-amber-600 font-bold">{l}</span> /{" "}
                            <span className="text-rose-600 font-bold">{a}</span>
                          </td>
                          <td className="pl-3 py-3 text-right">
                            <Badge variant={rate === null ? "secondary" : rate >= attNeed ? "success" : "warning"}>
                              {rate === null ? "—" : `${rate}%`}
                            </Badge>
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
        )}
      </div>

      <Dialog open={!!historyStudent} onOpenChange={(v) => !v && setHistoryStudent(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Complete Attendance Log — {historyStudent?.name} ({historyStudent?.rollNo})
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5">
            {historyRecords.length === 0 ? (
              <p className="text-xs text-slate-500">No attendance marked for this student yet.</p>
            ) : (
              historyRecords.map((r) => (
                <div
                  key={r._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{formatDate(r.date)}</p>
                    {(r.dayNumber || r.topicTitle) && (
                      <p className="text-slate-500">
                        {r.dayNumber ? `Day ${r.dayNumber}` : ""}
                        {r.dayNumber && r.topicTitle ? " · " : ""}
                        {r.topicTitle}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant={
                      r.status === "present"
                        ? "success"
                        : r.status === "late"
                        ? "warning"
                        : "destructive"
                    }
                    className="uppercase"
                  >
                    {r.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmMarkAll}
        onOpenChange={setConfirmMarkAll}
        title="Mark All Students Present?"
        description={`Mark all ${batchStudents.length} students in ${selectedBatch?.code || "this batch"} as Present for ${date}${dayTopic ? ` (Day ${batchDay}: ${dayTopic.title})` : ""}.`}
        confirmLabel="Mark All Present"
        onConfirm={() => {
          setConfirmMarkAll(false);
          void perform(() => marks.markAllPresent(batchId, date, attMeta), `Marked all students Present for ${date}`);
        }}
      />
    </>
  );
}
