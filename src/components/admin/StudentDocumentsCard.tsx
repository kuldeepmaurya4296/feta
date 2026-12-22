"use client";

import { useState } from "react";
import { BadgeCheck, ExternalLink, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConsentCheckbox, makeConsent } from "@/components/shared/ConsentCheckbox";
import { IdProofPicker, type IdProofDraft } from "@/components/shared/IdProofPicker";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { PRIVACY_POLICY_VERSION, type Student } from "@/data";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { openUploadedFile } from "@/lib/uploadAdapter";
import { toast } from "sonner";

/** ID proof and privacy consent on the admin student page. Staff can upload, check and record consent. */
export function StudentDocumentsCard({ student }: { student: Student }) {
  const { currentUser, privacyRequests } = useLMS();
  const { people } = useServices();
  const canEdit = can(currentUser?.role, "students.edit");
  const [draft, setDraft] = useState<IdProofDraft | null>(null);
  const [consentTick, setConsentTick] = useState(false);
  const idProof = student.documents?.find((d) => d.kind === "id_proof");
  const consent = student.consent;
  const openRequests = privacyRequests.filter((r) => r.studentId === student._id && r.status === "open");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-teal-600" /> Documents &amp; privacy
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div>
          <p className="text-xs font-semibold text-slate-500">ID proof</p>
          {idProof ? (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <span>
                {idProof.label} · <span className="text-xs text-slate-500">added {formatDate(idProof.uploadedAt)}</span>
              </span>
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openUploadedFile(idProof.url)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
                >
                  View <ExternalLink className="h-3 w-3" />
                </button>
                {idProof.verifiedAt ? (
                  <Badge variant="success">
                    <BadgeCheck className="h-3 w-3" /> Checked by {idProof.verifiedBy}
                  </Badge>
                ) : canEdit ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const res = await people.verifyDocument(student._id, idProof._id);
                      if (!res.ok) return toast.error(res.error.message);
                      toast.success("ID proof marked as checked");
                    }}
                  >
                    Mark as checked
                  </Button>
                ) : (
                  <Badge variant="warning">Not checked</Badge>
                )}
              </span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-amber-600">No ID proof yet.</p>
          )}
          {canEdit && (
            <div className="mt-2 space-y-2">
              <IdProofPicker idPrefix={`doc-${student._id}`} value={draft} onChange={setDraft} hint={idProof ? "Upload a new file to replace it." : undefined} />
              {draft && (
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await people.addIdProof(student._id, draft);
                    if (!res.ok) return toast.error(res.error.message);
                    setDraft(null);
                    toast.success("ID proof saved");
                  }}
                >
                  Save ID proof
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500">Privacy consent</p>
          {consent ? (
            <p className="mt-1 text-xs">
              Agreed on {formatDate(consent.acceptedAt)} ({consent.recordedBy === "self" ? "on the website" : "at the centre"}) · policy{" "}
              {consent.policyVersion}
              {consent.policyVersion !== PRIVACY_POLICY_VERSION && (
                <span className="ml-1 font-semibold text-amber-600">Older policy: ask again</span>
              )}
            </p>
          ) : (
            <p className="mt-1 text-xs text-amber-600">Not recorded.</p>
          )}
          {canEdit && (!consent || consent.policyVersion !== PRIVACY_POLICY_VERSION) && (
            <div className="mt-2 space-y-2">
              <ConsentCheckbox id={`consent-${student._id}`} checked={consentTick} onChange={setConsentTick} staff />
              <Button
                size="sm"
                variant="outline"
                disabled={!consentTick}
                onClick={async () => {
                  const res = await people.recordConsent(student._id, makeConsent("staff"));
                  if (!res.ok) return toast.error(res.error.message);
                  setConsentTick(false);
                  toast.success("Consent recorded");
                }}
              >
                Record consent
              </Button>
            </div>
          )}
          {openRequests.length > 0 && (
            <p className="mt-2 text-xs font-semibold text-amber-600">
              {openRequests.length} open privacy request{openRequests.length > 1 ? "s" : ""}: see Settings → Privacy requests.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
