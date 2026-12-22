"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import type { PrivacyRequest } from "@/data/types";
import { downloadJson, formatDate } from "@/lib/utils";
import { toast } from "sonner";

const STATUS: Record<PrivacyRequest["status"], { label: string; variant: "warning" | "success" | "secondary" }> = {
  open: { label: "Open", variant: "warning" },
  completed: { label: "Done", variant: "success" },
  rejected: { label: "Turned down", variant: "secondary" },
};

/**
 * Students' requests to download or delete their data (DPDP Act). A download request is answered with a
 * JSON file of everything held about them. A deletion removes the student and all their records.
 */
export function PrivacyRequestsPanel() {
  const { privacyRequests, students } = useLMS();
  const { settings, people } = useServices();
  const [active, setActive] = useState<{ request: PrivacyRequest; action: "complete" | "reject" } | null>(null);
  const [note, setNote] = useState("");
  const student = (id: string) => students.find((s) => s._id === id);
  const sorted = [...privacyRequests].sort((a, b) =>
    a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === "open" ? -1 : 1
  );

  const finish = async () => {
    if (!active) return;
    const { request, action } = active;
    if (action === "reject") {
      if (!note.trim()) return toast.error("Write why the request is turned down. The student sees this.");
      const res = await settings.resolvePrivacyRequest(request._id, "rejected", note);
      if (!res.ok) return toast.error(res.error.message);
      toast.success("Request turned down");
    } else if (request.type === "export") {
      const s = student(request.studentId);
      const data = await settings.exportStudentData(request.studentId);
      if (!data.ok) return toast.error(data.error.message);
      downloadJson(`feta-data-${s?.rollNo ?? request.studentId}.json`, data.data);
      await settings.resolvePrivacyRequest(request._id, "completed", note || "Data file shared with the student.");
      toast.success("Data file downloaded. Share it with the student.");
    } else {
      const name = student(request.studentId)?.name ?? "The student";
      const res = await settings.resolvePrivacyRequest(request._id, "completed", note || "Student data deleted.");
      if (!res.ok) return toast.error(res.error.message);
      const gone = await people.deleteStudent(request.studentId);
      if (!gone.ok) return toast.error(gone.error.message);
      toast.success(`${name}'s data was deleted`);
    }
    setActive(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacy requests ({privacyRequests.filter((r) => r.status === "open").length} open)</CardTitle>
        <p className="text-xs text-slate-500">
          Under the DPDP Act, students can ask for a copy of their data or ask for it to be deleted. Reply within 30 days.
        </p>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No requests yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {sorted.map((r) => {
              const s = student(r.studentId);
              return (
                <li key={r._id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">
                      {s ? (
                        <Link href={`/admin/students/${s._id}`} className="hover:text-teal-600">
                          {s.name}
                        </Link>
                      ) : (
                        "Deleted student"
                      )}{" "}
                      wants to {r.type === "export" ? "download their data" : "delete their data"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Asked {formatDate(r.createdAt)}
                      {r.reason ? ` · “${r.reason}”` : ""}
                    </p>
                    {r.resolution && (
                      <p className="text-xs text-slate-500">
                        {r.resolvedBy}: {r.resolution}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                    {r.status === "open" && s && (
                      <>
                        <Button
                          size="sm"
                          variant={r.type === "deletion" ? "destructive" : "default"}
                          onClick={() => {
                            setActive({ request: r, action: "complete" });
                            setNote("");
                          }}
                        >
                          {r.type === "export" ? "Download data" : "Delete data"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActive({ request: r, action: "reject" });
                            setNote("");
                          }}
                        >
                          Turn down
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!active} onOpenChange={(v) => !v && setActive(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {active?.action === "reject"
                ? "Turn down this request?"
                : active?.request.type === "export"
                  ? "Download the student's data"
                  : `Delete all data of ${student(active?.request.studentId ?? "")?.name ?? "this student"}?`}
            </DialogTitle>
            <DialogDescription>
              {active?.action === "reject"
                ? "Say why, for example fees still due or records the law needs us to keep."
                : active?.request.type === "export"
                  ? "A JSON file with their profile, enrolments, payments, attendance, progress and certificates is saved. Send it to the student."
                  : "This removes the student, their login, payments, attendance, progress and certificates. It can't be undone."}
            </DialogDescription>
          </DialogHeader>
          <div>
            <label htmlFor="privacy-note" className="text-xs font-semibold">
              {active?.action === "reject" ? "Reason" : "Note (optional)"}
            </label>
            <Textarea id="privacy-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActive(null)}>
              Cancel
            </Button>
            <Button variant={active?.action === "complete" && active.request.type === "deletion" ? "destructive" : "default"} onClick={finish}>
              {active?.action === "reject" ? "Turn down" : active?.request.type === "export" ? "Download and mark done" : "Delete everything"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
