"use client";

import { useState } from "react";
import { Download, FileText, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDeadUpload } from "@/hooks/useDeadUpload";
import { isUploadedFileUrl, safeUrl } from "@/lib/utils";

export function PdfViewer({
  url,
  title = "Lesson_Workbook.pdf",
}: {
  url?: string;
  title?: string;
}) {
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);

  const safePdfUrl = safeUrl(url || "", { allowBlob: true, allowRelative: true });

  const deadUpload = useDeadUpload(safePdfUrl);
  // Browsers refuse to show PDFs in sandboxed frames, so only non-PDF pages (e.g. Drive previews) get one.
  // Lesson PDFs uploaded to the server (/api/v1/files/<id>) are PDF only.
  const isPdfFile = safePdfUrl.startsWith("blob:") || isUploadedFileUrl(safePdfUrl) || /\.pdf($|[?#])/i.test(safePdfUrl);

  if (!safePdfUrl || deadUpload) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center dark:border-slate-700 dark:bg-slate-900/60">
        <FileText className="mb-3 h-10 w-10 text-slate-400" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {deadUpload
            ? "This PDF was uploaded for preview only and is no longer available"
            : "No PDF Workbook attached for this lesson"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Check the Reading Notes or Resources tab for additional study material.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-teal-600" />
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[200px] sm:max-w-xs">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setZoom((z) => Math.max(70, z - 15))}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <span className="text-xs font-mono text-slate-500 w-10 text-center">
            {zoom}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setZoom((z) => Math.min(160, z + 15))}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((e) => !e)}
            aria-label="Toggle height"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
          <a
            href={safePdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </a>
        </div>
      </div>

      <div
        className={`w-full overflow-auto bg-slate-100 dark:bg-slate-950 transition-all ${
          expanded ? "h-[640px]" : "h-[420px]"
        }`}
      >
        <iframe
          src={`${safePdfUrl}#toolbar=0`}
          title={title}
          sandbox={isPdfFile ? undefined : "allow-same-origin allow-scripts"}
          className="h-full w-full origin-top-left transition-transform"
          style={{
            transform: `scale(${zoom / 100})`,
            width: `${10000 / zoom}%`,
            height: `${10000 / zoom}%`,
          }}
        />
      </div>
    </div>
  );
}
