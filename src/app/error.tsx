"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center dark:bg-slate-950">
      <div className="max-w-md rounded-3xl border border-rose-200 bg-white p-3 shadow-sm sm:p-4 dark:border-rose-900/60 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs text-slate-500">
          {error.message || "An unexpected UI error occurred while loading this view."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button size="sm" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" /> Try Again
          </Button>
          <Link
            href="/"
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
