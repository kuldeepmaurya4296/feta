"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";

export function FetaLogo({
  size = "md",
  showSubtitle = true,
  className,
}: {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  className?: string;
}) {
  const dim = size === "sm" ? 34 : size === "lg" ? 54 : 42;
  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      <div className="relative shrink-0 overflow-hidden rounded-full ring-2 ring-teal-500/20 shadow-sm">
        <Image
          src="/feta-logo.png"
          alt="FETA - Fakhri eCommerce Training Academy"
          width={dim}
          height={dim}
          className="object-cover"
          priority
        />
      </div>
      <div className="leading-none">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "font-extrabold tracking-tight text-slate-900 dark:text-white",
              size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg"
            )}
          >
            FETA
          </span>
          <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
            LMS
          </span>
        </div>
        {showSubtitle && (
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
            eCommerce Training Academy
          </p>
        )}
      </div>
    </div>
  );
}
