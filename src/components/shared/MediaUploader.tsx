"use client";

import { useRef, useState } from "react";
import {
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  formatFileSize,
  MediaKind,
  uploadMediaAsset,
} from "@/lib/uploadAdapter";
import { cn, safeUrl } from "@/lib/utils";
import { toast } from "sonner";

const acceptMap: Record<MediaKind, string> = {
  image: "image/png,image/jpeg,image/webp,image/gif",
  video: "video/mp4,video/webm,video/quicktime",
  pdf: "application/pdf",
};

const labelMap: Record<MediaKind, string> = {
  image: "Image",
  video: "Video",
  pdf: "PDF",
};

export function MediaUploader({
  kind,
  label,
  value,
  onChange,
  placeholder,
}: {
  kind: MediaKind;
  label: string;
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
}) {
  const [mode, setMode] = useState<"url" | "upload">("url");
  const [uploading, setUploading] = useState(false);
  const [meta, setMeta] = useState<{ name: string; size: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const Icon =
    kind === "image" ? ImageIcon : kind === "video" ? Film : FileText;

  const handleFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      if (value.startsWith("blob:")) URL.revokeObjectURL(value);
      const res = await uploadMediaAsset(file, kind);
      onChange(res.url);
      setMeta({ name: res.fileName, size: res.sizeBytes });
      if (res.url.startsWith("blob:")) {
        toast.warning(`${labelMap[kind]} added for this visit only. Paste a link to keep it after a reload.`);
      } else {
        toast.success(`${labelMap[kind]} added (${res.fileName})`);
      }
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not read this file.");
    } finally {
      setUploading(false);
      // Let the same file be picked again.
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Icon className="h-3.5 w-3.5 text-teal-600" />
          {label}
        </label>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            aria-pressed={mode === "url"}
            onClick={() => setMode("url")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer",
              mode === "url"
                ? "bg-teal-600 text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
            )}
          >
            <Link2 className="h-3 w-3" /> URL
          </button>
          <button
            type="button"
            aria-pressed={mode === "upload"}
            onClick={() => setMode("upload")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer",
              mode === "upload"
                ? "bg-teal-600 text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
            )}
          >
            <UploadCloud className="h-3 w-3" /> Upload
          </button>
        </div>
      </div>

      {mode === "url" ? (
        <Input
          aria-label={`${label} link`}
          value={value.startsWith("data:") ? "" : value}
          onChange={(e) => {
            if (value.startsWith("blob:")) URL.revokeObjectURL(value);
            setMeta(null);
            onChange(e.target.value);
          }}
          placeholder={
            placeholder ||
            (kind === "image"
              ? "https://.../thumbnail.jpg"
              : kind === "video"
              ? "YouTube, Vimeo, Loom, Drive, or .mp4 URL"
              : "https://.../workbook.pdf")
          }
          className="h-9 text-xs bg-white dark:bg-slate-900"
        />
      ) : (
        <div className="relative">
          <input
            ref={inputRef}
            type="file"
            accept={acceptMap[kind]}
            className="sr-only"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-teal-400/60 bg-white px-4 py-4 text-center hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:bg-slate-900 dark:hover:bg-teal-950/20 cursor-pointer transition-colors"
          >
            <UploadCloud className="h-6 w-6 text-teal-600 mb-1" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {uploading
                ? "Preparing preview..."
                : `Click to upload ${labelMap[kind]}`}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              {kind === "image"
                ? "Saved in this browser"
                : `Works until the page is reloaded. Use a link for a permanent ${labelMap[kind]}.`}
            </p>
          </button>
        </div>
      )}

      {/* Live Preview */}
      {value && (
        <div className="relative flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            {kind === "image" && safeUrl(value, { allowBlob: true, allowRelative: true, allowImageData: true }) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={safeUrl(value, { allowBlob: true, allowRelative: true, allowImageData: true })}
                alt={label}
                className="h-12 w-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : kind === "video" && value.startsWith("blob:") ? (
              <video
                src={value}
                className="h-12 w-16 rounded-lg object-cover bg-slate-950 shrink-0"
                muted
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600 dark:bg-teal-950">
                <Icon className="h-5 w-5" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Badge variant="secondary" className="text-[10px] uppercase">
                  {value.startsWith("blob:") ? "Until reload" : value.startsWith("data:") ? "Uploaded File" : "Linked URL"}
                </Badge>
                {meta && (
                  <span className="text-[10px] text-slate-400">
                    {formatFileSize(meta.size)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-[11px] font-medium text-slate-600 dark:text-slate-300 max-w-[260px]">
                {meta ? meta.name : value.startsWith("data:") ? "Uploaded image" : value}
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              if (value.startsWith("blob:")) URL.revokeObjectURL(value);
              setMeta(null);
              onChange("");
            }}
            className="text-rose-500 hover:text-rose-600 shrink-0"
            aria-label="Clear media"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
