"use client";

import { Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { LIVE_PRESENT_THRESHOLD, liveSessionState, liveWatchedPercent } from "@/data";
import { toast } from "sonner";

/**
 * Live batches: attendance is automatic. Each student's watch % comes from join/leave times;
 * "Finalize" writes the attendance (≥ 50% of the live class watched → present).
 */
export function LiveSessionsPanel({ batchId }: { batchId: string }) {
  const { liveSessions, liveWatchLogs, students, finalizeLiveSession } = useLMS();
  const sessions = liveSessions
    .filter((s) => s.batchId === batchId)
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
  const batchStudents = students.filter((s) => s.batchId === batchId);
  const now = new Date();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-rose-500" aria-hidden /> Live classes · automatic attendance
        </CardTitle>
        <p className="text-xs text-slate-500">
          A student is present when they watched at least {LIVE_PRESENT_THRESHOLD}% of the class while it was live.
          Finalize a class after it ends to save attendance.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {sessions.length === 0 && <p className="text-xs text-slate-500">No live classes scheduled for this batch.</p>}
        {sessions.map((session) => {
          const state = liveSessionState(session, now);
          const rows = batchStudents.map((s) => ({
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
                      {state === "live" ? "Live now" : state === "ended" ? "Ended · not finalized" : "Upcoming"}
                    </Badge>
                  )}
                  {state === "ended" && (
                    <Button
                      size="sm"
                      variant={session.finalizedAt ? "outline" : "default"}
                      onClick={() => {
                        const r = finalizeLiveSession(session._id);
                        toast.success(`Attendance saved: ${r.present} present, ${r.absent} absent`);
                      }}
                    >
                      {session.finalizedAt ? "Recalculate" : "Finalize attendance"}
                    </Button>
                  )}
                </div>
              </div>
              {state !== "upcoming" && rows.length > 0 && (
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {rows.map(({ student, pct }) => (
                    <li key={student._id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/60">
                      <span className="truncate">{student.name}</span>
                      <span className={pct >= LIVE_PRESENT_THRESHOLD ? "font-semibold text-emerald-600" : "font-semibold text-rose-500"}>
                        {pct}% · {pct >= LIVE_PRESENT_THRESHOLD ? "present" : "absent"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
