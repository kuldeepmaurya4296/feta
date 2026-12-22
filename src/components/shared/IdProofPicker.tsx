"use client";

import { useState } from "react";
import { FileCheck2, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { ID_PROOF_OPTIONS } from "@/data";
import type { IdProofType, StudentDocument } from "@/data/types";
import { formatFileSize, uploadDocument } from "@/lib/uploadAdapter";
import { toast } from "sonner";

export type IdProofDraft = Omit<StudentDocument, "_id" | "uploadedAt" | "kind" | "idType"> & { kind: "id_proof"; idType: IdProofType };

/** Pick an ID type and upload a photo or small PDF of it. Gives back the document to save, or null. */
export function IdProofPicker({
  idPrefix,
  value,
  onChange,
  hint,
}: {
  idPrefix: string;
  value: IdProofDraft | null;
  onChange: (doc: IdProofDraft | null) => void;
  hint?: string;
}) {
  const [idType, setIdType] = useState<IdProofType>(value?.idType ?? "aadhaar");
  const [uploading, setUploading] = useState(false);
  const label = (type: IdProofType) => ID_PROOF_OPTIONS.find((o) => o.value === type)?.label ?? "ID proof";

  const handleFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadDocument(file);
      onChange({ kind: "id_proof", idType, label: label(idType), url: res.url, fileName: res.fileName, sizeBytes: res.sizeBytes });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read this file.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <label htmlFor={`${idPrefix}-type`} className="text-xs font-semibold">
            ID proof
          </label>
          <Select
            id={`${idPrefix}-type`}
            value={idType}
            onChange={(e) => {
              const next = e.target.value as IdProofType;
              setIdType(next);
              if (value) onChange({ ...value, idType: next, label: label(next) });
            }}
          >
            {ID_PROOF_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end">
          <label className="w-full rounded-xl focus-within:ring-2 focus-within:ring-teal-500/60">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="sr-only"
              aria-label={`Upload ${label(idType)}`}
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <span className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <UploadCloud className="h-3.5 w-3.5" /> {uploading ? "Reading…" : value ? "Replace file" : "Upload file"}
            </span>
          </label>
        </div>
      </div>
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
          <span className="flex min-w-0 items-center gap-2">
            <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="truncate">
              {value.label}: {value.fileName}
              {value.sizeBytes ? ` (${formatFileSize(value.sizeBytes)})` : ""}
            </span>
          </span>
          <Button type="button" variant="ghost" size="sm" aria-label="Remove ID proof" onClick={() => onChange(null)}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">{hint ?? "A photo or PDF (under 700 KB) of the front side."}</p>
      )}
    </div>
  );
}
