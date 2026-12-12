"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { MediaUploader } from "@/components/shared/MediaUploader";

/**
 * 16:9 image field (YouTube thumbnail size). Shows the image the way cards crop it
 * and warns when the uploaded picture is not about 16:9.
 */
export function ThumbnailField({
  label = "Thumbnail",
  value,
  onChange,
  gradient = "from-teal-500 via-emerald-600 to-slate-900",
  title,
}: {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  gradient?: string;
  title?: string;
}) {
  const [size, setSize] = useState<{ url: string; w: number; h: number } | null>(null);
  const known = size && size.url === value ? size : null;
  const ratio = known ? known.w / known.h : null;
  const ok = ratio !== null && Math.abs(ratio - 16 / 9) < 0.08;

  return (
    <div className="space-y-2">
      <MediaUploader kind="image" label={`${label} · 1280 × 720 px (16:9), JPG/PNG/WebP, under 2 MB`} value={value} onChange={onChange} />
      <div className={`relative aspect-video w-full max-w-xs overflow-hidden rounded-xl bg-gradient-to-br ${gradient}`}>
        {value ? (
          <img
            src={value}
            alt="Thumbnail preview"
            className="absolute inset-0 h-full w-full object-cover"
            onLoad={(e) => setSize({ url: value, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          />
        ) : (
          <p className="absolute inset-0 flex items-end p-3 text-sm font-bold text-white">{title || "No image yet"}</p>
        )}
      </div>
      {known && (
        <p className={`flex items-center gap-1 text-[11px] font-semibold ${ok ? "text-emerald-600" : "text-amber-600"}`}>
          {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
          {known.w} × {known.h} px{ok ? " · 16:9, looks good" : " · not 16:9, cards will crop it"}
        </p>
      )}
    </div>
  );
}
