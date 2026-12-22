"use client";

import { ExternalLink, Film } from "lucide-react";
import { useDeadUpload } from "@/hooks/useDeadUpload";
import { parseVideoUrl } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export function UniversalVideoPlayer({
  url,
  title,
  thumbnailUrl,
}: {
  url: string;
  title: string;
  thumbnailUrl?: string;
}) {
  const parsed = parseVideoUrl(url);

  const deadUpload = useDeadUpload(parsed.embedUrl);

  if (!parsed.embedUrl || deadUpload) {
    return (
      <div className="flex aspect-video flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-900">
        <Film className="mb-2 h-10 w-10 text-slate-400" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          {deadUpload
            ? "This video was uploaded for preview only and is no longer available. Ask your trainer for the link."
            : "No video link attached to this lesson yet"}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-lg dark:border-slate-800">
        {parsed.provider === "mp4" ? (
          <video
            src={parsed.embedUrl}
            poster={thumbnailUrl}
            controls
            className="h-full w-full object-contain"
          />
        ) : parsed.provider === "external" ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
            <Film className="mb-3 h-10 w-10 text-teal-400" />
            <p className="text-base font-semibold">{title}</p>
            <p className="mt-1 text-xs text-slate-400">
              External video resource
            </p>
            <a
              href={parsed.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            >
              Open Video <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <iframe
            src={parsed.embedUrl}
            title={title}
            className="h-full w-full"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <Badge variant="default" className="shrink-0 uppercase">
            {parsed.provider}
          </Badge>
          <span className="min-w-0 truncate sm:max-w-md">{title}</span>
        </div>
        {parsed.originalUrl && (
          <a
            href={parsed.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded font-semibold text-teal-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:text-teal-400"
          >
            Open Original Link <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
