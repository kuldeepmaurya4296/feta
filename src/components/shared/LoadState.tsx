"use client";

import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppError } from "@/lib/result";

/** What a section shows while its data loads, or when loading failed. */
export function LoadState({
  loading,
  error,
  onRetry,
  label = "Loading…",
}: {
  loading?: boolean;
  error?: AppError;
  onRetry?: () => void;
  label?: string;
}) {
  if (error) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <AlertCircle className="mx-auto h-6 w-6 text-amber-500" />
        <p className="mt-2 text-sm font-semibold">Couldn&apos;t load this</p>
        <p className="mt-1 text-xs text-slate-500">{error.message}</p>
        {onRetry && (
          <Button size="sm" variant="outline" className="mt-3" onClick={onRetry}>
            <RotateCcw className="h-4 w-4" /> Try again
          </Button>
        )}
      </div>
    );
  }
  if (!loading) return null;
  return (
    <p role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </p>
  );
}
