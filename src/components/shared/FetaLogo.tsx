"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";

export function FetaLogo({
  size = "md",
  showSubtitle = true,
  inverted = false,
  className,
}: {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  inverted?: boolean;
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
        <span
          className={cn(
            "block font-extrabold tracking-tight",
            inverted ? "text-white" : "text-slate-900 dark:text-white",
            size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg"
          )}
        >
          FETA
        </span>
        {showSubtitle && (
          <p
            className={cn(
              "mt-0.5 hidden sm:block text-[10px] font-semibold uppercase tracking-[0.12em]",
              inverted ? "text-white/80" : "text-slate-500 dark:text-slate-400"
            )}
          >
            Fakhri e-Commerce Training Academy
          </p>
        )}
      </div>
    </div>
  );
}
