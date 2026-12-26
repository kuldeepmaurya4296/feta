"use client";

import { useEffect, useState } from "react";
import { Radio, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { liveSessionState, liveWatchedPercent } from "@/data";
import { safeUrl } from "@/lib/utils";
import { toast } from "sonner";

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Next live class for one live course. Joining opens the meeting and starts the watch timer;
 * attendance is automatic (≥ 50% of the live window watched → present).
 */
export function LiveClassCard({ courseId }: { courseId: string }) {
  const { activeStudent, academy, liveSessions, liveWatchLogs, getStudentBatchIds } = useLMS();
  const { live } = useServices();
  const [now, setNow] = useState(() => new Date());

  // Refresh the watch % and live/ended state every 30 seconds.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const session = liveSessions
    .filter((s) => s.courseId === courseId && getStudentBatchIds(activeStudent._id).includes(s.batchId) && liveSessionState(s, now) !== "ended")
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];

  if (!session) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700">
        No live class scheduled right now. Your batch notices will list the next one.
      </div>
    );
  }

  const state = liveSessionState(session, now);
  const myLogs = liveWatchLogs.filter((l) => l.sessionId === session._id && l.studentId === activeStudent._id);
  const inClass = myLogs.some((l) => !l.leftAt);
  const watched = liveWatchedPercent(session, myLogs, now);

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge variant={state === "live" ? "destructive" : "warning"} className="text-[10px]">
              <Radio className="h-3 w-3" aria-hidden /> {state === "live" ? "Live now" : "Next live class"}
            </Badge>
            <span className="text-[11px] text-slate-500">{formatTime(session.startAt)}</span>
          </div>
          <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">{session.title}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Attendance is automatic: watch at least {academy.livePresentPercent}% of the class live.
            {(state === "live" || myLogs.length > 0) && ` You've watched ${watched}% so far.`}
          </p>
        </div>
        {inClass ? (
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await live.leave(session._id);
              if (!res.ok) return toast.error(res.error.message);
              toast.message("You left the live class. Rejoin any time before it ends.");
            }}
          >
            Leave class
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={state === "upcoming"}
            title={state === "upcoming" ? "Opens 15 minutes before the class" : undefined}
            onClick={async () => {
              // With the classroom on the API the link is given only when joining, so watch time is always counted.
              const res = await live.join(session._id);
              if (!res.ok) return toast.error(res.error.message);
              const given = res.data && typeof res.data === "object" && "joinUrl" in res.data ? res.data.joinUrl : "";
              const target = safeUrl(given || session.joinUrl, { allowRelative: false });
              if (!target) {
                toast.error("Invalid live class link. Please contact your mentor.");
                return;
              }
              window.open(target, "_blank", "noopener,noreferrer");
              toast.success("Joined — your watch time is being counted.");
            }}
          >
            <Video className="h-3.5 w-3.5" /> {state === "upcoming" ? "Opens soon" : "Join live class"}
          </Button>
        )}
      </div>
    </div>
  );
}
