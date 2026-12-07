"use client";

import { useState } from "react";
import { CheckCheck, Download } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AttendanceToggle } from "@/components/shared/AttendanceToggle";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { downloadCsv } from "@/lib/utils";
import { toast } from "sonner";

export default function AdminAttendancePage() {
  const {
    batches,
    students,
    attendance,
    setAttendanceStatus,
    markAllPresent,
    getStudentAttendanceRate,
  } = useLMS();

  const [batchId, setBatchId] = useState(batches[0]?._id || "batch_feta_01");
  const [date, setDate] = useState("2026-12-07");

  const batchStudents = students.filter((s) => s.batchId === batchId);

  const presentToday = batchStudents.filter((s) => {
    const rec = attendance.find(
      (a) => a.studentId === s._id && a.batchId === batchId && a.date === date
    );
    return rec?.status === "present" || rec?.status === "late";
  }).length;

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Daily Attendance Tracker
            </h1>
            <p className="text-sm text-slate-500">
              One-click toggle to mark Present, Late, or Absent for any batch.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `feta-attendance-${date}.csv`,
                  ["Roll No", "Student Name", "Date", "Status", "Overall %"],
                  batchStudents.map((s) => {
                    const rec = attendance.find(
                      (a) => a.studentId === s._id && a.batchId === batchId && a.date === date
                    );
                    return [
                      s.rollNo,
                      s.name,
                      date,
                      rec?.status || "unmarked",
                      getStudentAttendanceRate(s._id) ?? "",
                    ];
                  })
                )
              }
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button
              onClick={() => {
                markAllPresent(batchId, date);
                toast.success("Marked all students Present for " + date);
              }}
            >
              <CheckCheck className="h-4 w-4" /> Mark All Present
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base">
              Showing {batchStudents.length} Students · {presentToday} Present on {date}
            </CardTitle>
            <div className="flex flex-wrap gap-3">
              <Select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-60"
              >
                {batches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-44"
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            {batchStudents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No students assigned to this batch yet.
              </p>
            ) : (
              batchStudents.map((s) => {
                const record = attendance.find(
                  (a) =>
                    a.studentId === s._id &&
                    a.batchId === batchId &&
                    a.date === date
                );
                const rate = getStudentAttendanceRate(s._id);
                return (
                  <div
                    key={s._id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4 transition-colors hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold text-white ${s.avatarColor}`}
                      >
                        {s.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {s.name}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono">{s.rollNo}</span>
                          <span>·</span>
                          <Badge variant={rate === null ? "secondary" : rate >= 75 ? "success" : "warning"}>
                            {rate === null ? "No classes yet" : `Overall: ${rate}%`}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <AttendanceToggle
                      id={`${s._id}-${date}`}
                      value={record?.status}
                      onChange={(status) => {
                        setAttendanceStatus(s._id, batchId, date, status);
                        toast.success(`${s.name} marked ${status}`);
                      }}
                    />
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
