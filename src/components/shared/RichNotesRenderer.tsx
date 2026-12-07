"use client";

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-teal-100/80 px-1.5 py-0.5 font-mono text-xs text-teal-900 dark:bg-teal-950 dark:text-teal-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function RichNotesRenderer({ content }: { content: string }) {
  const lines = (content || "").split("\n");

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1" />;

        if (line.startsWith("### ")) {
          return (
            <h4
              key={i}
              className="pt-2 text-base font-extrabold tracking-tight text-slate-900 dark:text-white"
            >
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <h3
              key={i}
              className="pt-2 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white"
            >
              {line.slice(3)}
            </h3>
          );
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <div key={i} className="flex items-start gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
              <span>{renderInline(line.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s/.test(line)) {
          const dotIdx = line.indexOf(".");
          const num = line.slice(0, dotIdx + 1);
          const rest = line.slice(dotIdx + 1).trim();
          return (
            <div key={i} className="flex items-start gap-2 pl-2">
              <span className="font-bold text-teal-600 shrink-0">{num}</span>
              <span>{renderInline(rest)}</span>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}
