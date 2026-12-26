"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { API_ADMIN } from "@/lib/demo";
import { useServices } from "@/services";
import type { JobStatus } from "@/services/officeApi";

const JOB_LABEL: Record<string, string> = {
  outbox: "Send queued messages (every 5 min)",
  reconcile: "Check pending online payments (hourly)",
  "live-reminders": "Live class reminders (every 15 min)",
  "live-finalize": "Live class attendance (every 15 min)",
  "practical-reminders": "Practical reminders (daily 9:00)",
  "fee-reminders": "Fee reminders (daily 10:00)",
  "daily-stats": "Daily numbers (daily 00:30)",
  cleanup: "Clean-up (daily 01:30)",
  "backup-export": "Backup to storage (daily 02:30)",
  "security-alerts": "Security and health check (hourly)",
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Not run yet";

/** Scheduled jobs and today's email count. Shown only when the server runs the admin part of the API. */
export function JobsCard() {
  const { settings } = useServices();
  const [status, setStatus] = useState<JobStatus | null>(null);

  useEffect(() => {
    if (!API_ADMIN) return;
    let live = true;
    void settings.jobStatus().then((r) => live && r.ok && setStatus(r.data));
    return () => {
      live = false;
    };
    // Load once when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!status) return null;
  const { sent, limit } = status.emailsToday;
  const near = sent >= Math.floor(limit * 0.9);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Scheduled jobs</CardTitle>
        <p className={`text-xs ${near ? "font-semibold text-amber-600" : "text-slate-500"}`}>
          Emails sent today: {sent} of {limit}.{near ? " Near the daily limit: reminders wait until tomorrow; receipts and sign-in codes still go." : ""}
        </p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {status.jobs.map((j) => (
            <li key={j.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{JOB_LABEL[j.name] ?? j.name}</span>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                {when(j.lastFinishedAt ?? j.lastStartedAt)}
                {j.lastStatus && (
                  <Badge variant={j.lastStatus === "failed" ? "destructive" : "secondary"} title={j.lastError ?? undefined}>
                    {j.lastStatus === "ok" ? "OK" : j.lastStatus === "running" ? "Running" : "Failed"}
                  </Badge>
                )}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
