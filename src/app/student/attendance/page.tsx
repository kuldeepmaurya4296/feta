"use client";

import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { formatDate } from "@/lib/utils";

export default function StudentAttendancePage() {
  const { activeStudent, attendance, getStudentAttendanceRate } = useLMS();
  const records = attendance
    .filter((a) => a.studentId === activeStudent._id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const rate = getStudentAttendanceRate(activeStudent._id);

  return (
    <AppShell portal="student">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">My Attendance</h1>
            <p className="text-sm text-slate-500">
              75%+ attendance is required for official FETA Certification.
            </p>
          </div>
          <Badge
            variant={rate === null ? "secondary" : rate >= 75 ? "success" : "warning"}
            className="text-sm px-4 py-1.5"
          >
            {rate === null ? "No classes marked yet" : `Overall: ${rate}%`}
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Daily Attendance Log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {records.length === 0 ? (
              <p className="text-xs text-slate-500">No attendance marked yet.</p>
            ) : (
              records.map((r) => (
                <div
                  key={r._id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold">{formatDate(r.date)}</span>
                    {(r.dayNumber || r.topicTitle) && (
                      <p className="text-xs text-slate-500">
                        {r.dayNumber ? `Day ${r.dayNumber}` : ""}{r.dayNumber && r.topicTitle ? " · " : ""}{r.topicTitle}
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
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
