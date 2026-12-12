"use client";

import Image from "next/image";
import { useLMS } from "@/context/LMSContext";

export function BrandLoader({
  variant = "admin",
  label,
}: {
  variant?: "admin" | "student";
  label?: string;
}) {
  const { activeStudent } = useLMS();
  const studentName = (activeStudent?.name || "FETA Student").toUpperCase();
  const orbitText = `• ${studentName} • FETA LMS • ${studentName} • FETA `;

  if (variant === "student") {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <div className="relative flex h-52 w-52 items-center justify-center">
          {/* Rotating circular text ring with Student Name + FETA */}
          <svg
            viewBox="0 0 220 220"
            className="absolute inset-0 h-full w-full animate-[spin_9s_linear_infinite] motion-reduce:animate-none"
            aria-hidden="true"
          >
            <defs>
              <path
                id="student-feta-orbit"
                d="M 110, 110 m -82, 0 a 82,82 0 1,1 164,0 a 82,82 0 1,1 -164,0"
              />
            </defs>
            <text
              fill="currentColor"
              className="text-[11.5px] font-extrabold tracking-[0.2em] text-teal-600 dark:text-teal-400"
            >
              <textPath href="#student-feta-orbit" startOffset="0%">
                {orbitText}
              </textPath>
            </text>
          </svg>

          {/* Subtle inner dashed ring */}
          <div className="absolute h-32 w-32 rounded-full border-2 border-dashed border-teal-400/50 animate-[spin_14s_linear_infinite_reverse] motion-reduce:animate-none" />

          {/* Center FETA Logo + Badge */}
          <div className="relative flex h-24 w-24 flex-col items-center justify-center rounded-full border border-teal-200 bg-white shadow-lg dark:border-teal-800 dark:bg-slate-900">
            <Image
              src="/feta-logo.png"
              alt="FETA Logo"
              width={40}
              height={40}
              className="h-10 w-10 object-contain"
              priority
            />
            <span className="mt-0.5 text-[10px] font-black tracking-[0.22em] text-slate-900 dark:text-white">
              FETA
            </span>
          </div>
        </div>

        <p className="mt-4 text-xs font-bold tracking-wider text-slate-500 dark:text-slate-400">
          {label || `Loading ${activeStudent?.name || "Student"} Dashboard...`}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
      <div className="relative flex h-40 w-40 items-center justify-center">
        {/* Outer spinning gradient ring */}
        <div className="absolute inset-0 rounded-full border-4 border-teal-100 border-t-teal-600 border-r-emerald-500 animate-spin motion-reduce:animate-none dark:border-slate-800 dark:border-t-teal-400" />
        {/* Inner pulse ring */}
        <div className="absolute inset-3 rounded-full border border-teal-300/60 animate-pulse motion-reduce:animate-none dark:border-teal-700/60" />

        {/* Center FETA Logo & FETA Wordmark */}
        <div className="relative flex h-28 w-28 flex-col items-center justify-center rounded-full bg-white shadow-md dark:bg-slate-900">
          <Image
            src="/feta-logo.png"
            alt="FETA Logo"
            width={44}
            height={44}
            className="h-11 w-11 object-contain"
            priority
          />
          <span className="mt-1 text-sm font-black tracking-[0.26em] text-slate-900 dark:text-white">
            FETA
          </span>
        </div>
      </div>

      <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-300">
        {label || "Loading Admin Workspace..."}
      </p>
    </div>
  );
}
