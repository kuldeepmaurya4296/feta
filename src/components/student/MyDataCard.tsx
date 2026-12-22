"use client";

import { useState } from "react";
import { Download, FileCheck2, ShieldCheck, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IdProofPicker, type IdProofDraft } from "@/components/shared/IdProofPicker";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { downloadJson, formatDate } from "@/lib/utils";
import { toast } from "sonner";

const REQUEST_STATUS = {
  open: { label: "Waiting", variant: "warning" },
  completed: { label: "Done", variant: "success" },
  rejected: { label: "Turned down", variant: "secondary" },
} as const;

/** The student's ID proof, a copy of their data, and a deletion request (DPDP Act). */
export function MyDataCard() {
  const { activeStudent, privacyRequests } = useLMS();
  const { people, settings } = useServices();
  const [draft, setDraft] = useState<IdProofDraft | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reason, setReason] = useState("");
  const idProof = activeStudent.documents?.find((d) => d.kind === "id_proof");
  const myRequests = privacyRequests
    .filter((r) => r.studentId === activeStudent._id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-teal-600" /> Documents &amp; my data
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        <div>
          <p className="text-xs font-semibold text-slate-500">ID proof</p>
          {idProof ? (
            <p className="mt-1 flex flex-wrap items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-emerald-600" /> {idProof.label}
              <Badge variant={idProof.verifiedAt ? "success" : "warning"}>
                {idProof.verifiedAt ? "Checked by the centre" : "Waiting for the centre to check"}
              </Badge>
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Not added yet. The centre needs one for your admission.</p>
          )}
          {!idProof?.verifiedAt && (
            <div className="mt-2 space-y-2">
              <IdProofPicker idPrefix="my-id" value={draft} onChange={setDraft} />
              {draft && (
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await people.addIdProof(activeStudent._id, draft);
                    if (!res.ok) return toast.error(res.error.message);
                    setDraft(null);
                    toast.success("ID proof sent to the centre");
                  }}
                >
                  Send ID proof
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500">My data</p>
          <p className="mt-1 text-xs text-slate-500">
            Download everything FETA keeps about you, or ask for it to be deleted.
            {activeStudent.consent && ` You agreed to the privacy policy on ${formatDate(activeStudent.consent.acceptedAt)}.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const res = await settings.exportMyData();
                if (!res.ok) return toast.error(res.error.message);
                downloadJson(`my-feta-data-${activeStudent.rollNo}.json`, res.data);
                toast.success("Your data file is downloading");
              }}
            >
              <Download className="h-3.5 w-3.5" /> Download my data
            </Button>
            <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" /> Ask to delete my data
            </Button>
          </div>
          {myRequests.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-xs">
              {myRequests.map((r) => (
                <li key={r._id} className="flex flex-wrap items-center gap-2">
                  <Badge variant={REQUEST_STATUS[r.status].variant}>{REQUEST_STATUS[r.status].label}</Badge>
                  {r.type === "deletion" ? "Delete my data" : "Copy of my data"} · asked {formatDate(r.createdAt)}
                  {r.resolution && <span className="text-slate-500">· {r.resolution}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ask FETA to delete your data?</DialogTitle>
            <DialogDescription>
              The centre will contact you within 30 days. Deleting removes your login, progress, attendance and certificates.
              Records the law needs us to keep (such as fee receipts) may be kept.
            </DialogDescription>
          </DialogHeader>
          <div>
            <label htmlFor="delete-reason" className="text-xs font-semibold">Reason (optional)</label>
            <Textarea id="delete-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                const res = await settings.requestMyDataDeletion(reason);
                if (!res.ok) return toast.error(res.error.message);
                setDeleteOpen(false);
                setReason("");
                toast.success("Request sent. The centre will contact you.");
              }}
            >
              Send request
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
