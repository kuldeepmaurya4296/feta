"use client";

import { useState } from "react";
import { Paperclip, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UploadedFile } from "@/data/types";
import { formatFileSize, openUploadedFile, uploadDocument } from "@/lib/uploadAdapter";
import { toast } from "sonner";

/** A list of uploaded files (photos or small PDFs) with an upload button. */
export function FileAttachments({
  id,
  files,
  onChange,
  max = 3,
}: {
  id: string;
  files: UploadedFile[];
  onChange: (files: UploadedFile[]) => void;
  max?: number;
}) {
  const [uploading, setUploading] = useState(false);

  const add = async (picked: FileList | null) => {
    if (!picked?.length) return;
    const room = max - files.length;
    if (room <= 0) return toast.error(`You can attach up to ${max} files.`);
    setUploading(true);
    const added: UploadedFile[] = [];
    for (const file of Array.from(picked).slice(0, room)) {
      try {
        const res = await uploadDocument(file);
        added.push({ name: res.fileName, url: res.url, sizeBytes: res.sizeBytes, type: file.type });
      } catch (err) {
        toast.error(err instanceof Error ? `${file.name}: ${err.message}` : `Could not read ${file.name}.`);
      }
    }
    setUploading(false);
    if (added.length) onChange([...files, ...added]);
  };

  return (
    <div className="space-y-2">
      {files.length > 0 && <FileList files={files} onRemove={(i) => onChange(files.filter((_, j) => j !== i))} />}
      {files.length < max && (
        <label htmlFor={id} className="inline-flex rounded-xl focus-within:ring-2 focus-within:ring-teal-500/60">
          <input
            id={id}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="sr-only"
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
          <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <UploadCloud className="h-3.5 w-3.5" /> {uploading ? "Reading…" : "Attach photo or PDF"}
          </span>
        </label>
      )}
    </div>
  );
}

/** Uploaded files as links that open in a new tab. */
export function FileList({ files, onRemove }: { files: UploadedFile[]; onRemove?: (index: number) => void }) {
  return (
    <ul className="space-y-1">
      {files.map((f, i) => (
        <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => openUploadedFile(f.url)}
            className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-teal-600 hover:underline cursor-pointer"
          >
            <Paperclip className="h-3 w-3 shrink-0" />
            <span className="truncate">{f.name}</span>
            {f.sizeBytes ? <span className="font-normal text-slate-500">({formatFileSize(f.sizeBytes)})</span> : null}
          </button>
          {onRemove && (
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
