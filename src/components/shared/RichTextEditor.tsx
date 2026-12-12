"use client";

import { useEffect, useRef } from "react";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { safeUrl } from "@/lib/utils";
import {
  Bold,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  RemoveFormatting,
  Underline,
} from "lucide-react";

/**
 * Zero-dependency React native Rich Text Editor using browser contentEditable.
 * React 19 compatible & ultra-lightweight. Stores clean HTML string.
 */
const toolbarTools = [
  { icon: Heading3, label: "Heading", command: "formatBlock", arg: "H3" },
  { icon: Bold, label: "Bold", command: "bold" },
  { icon: Italic, label: "Italic", command: "italic" },
  { icon: Underline, label: "Underline", command: "underline" },
  { icon: List, label: "Bullet List", command: "insertUnorderedList" },
  { icon: ListOrdered, label: "Numbered List", command: "insertOrderedList" },
  { icon: Link2, label: "Insert Link", command: "__link__" },
  { icon: RemoveFormatting, label: "Clear", command: "removeFormat" },
] as const;

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write structured lesson notes, key takeaways, and action items...",
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeHtml(value || "");
    if (el.innerHTML !== clean) {
      el.innerHTML = clean;
    }
  }, [value]);

  const exec = (command: string, arg?: string) => {
    editorRef.current?.focus();
    if (command === "__link__") {
      const raw = window.prompt("Enter link URL (https://...):");
      const safe = raw ? safeUrl(raw) : "";
      if (safe) document.execCommand("createLink", false, safe);
    } else {
      document.execCommand(command, false, arg);
    }
    if (editorRef.current) {
      onChange(sanitizeHtml(editorRef.current.innerHTML));
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950">
        {toolbarTools.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.label}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec(t.command, "arg" in t ? t.arg : undefined);
              }}
              title={t.label}
              aria-label={t.label}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}
      </div>

      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label="Lesson notes editor"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={(e) => onChange(sanitizeHtml(e.currentTarget.innerHTML))}
        className="min-h-[140px] max-h-64 overflow-y-auto px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 focus:outline-none dark:text-slate-100 [&_h3]:text-base [&_h3]:font-extrabold [&_h3]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-teal-600 [&_a]:underline empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
      />
    </div>
  );
}
