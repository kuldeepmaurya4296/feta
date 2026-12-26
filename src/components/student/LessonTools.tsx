"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, MessageCircleQuestion, NotebookPen } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { Lesson } from "@/data";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/**
 * Study tools under a lesson: save it for revision, keep private notes,
 * or ask a doubt that is linked to this lesson.
 */
export function LessonTools({ lesson }: { lesson: Lesson }) {
  const { activeProgress } = useLMS();
  const { learning } = useServices();
  const saved = activeProgress.bookmarkedLessonIds?.includes(lesson._id) ?? false;
  const existing = activeProgress.lessonNotes?.[lesson._id];
  const [open, setOpen] = useState(Boolean(existing));
  const [text, setText] = useState(existing?.text ?? "");
  const dirty = text.trim() !== (existing?.text ?? "");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={saved ? "mint" : "outline"}
          aria-pressed={saved}
          onClick={async () => {
            const res = await learning.toggleBookmark(lesson._id);
            if (!res.ok) return toast.error(res.error.message);
            toast.success(res.data ? "Saved to My Library" : "Removed from My Library");
          }}
        >
          {saved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
          {saved ? "Saved" : "Save lesson"}
        </Button>
        <Button size="sm" variant={open ? "mint" : "outline"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <NotebookPen className="h-3.5 w-3.5" /> My notes{existing ? " ✓" : ""}
        </Button>
        <Link
          href={`/student/support?course=${lesson.courseId}&lesson=${lesson._id}`}
          className={buttonVariants({ size: "sm", variant: "outline" })}
        >
          <MessageCircleQuestion className="h-3.5 w-3.5" /> Ask a doubt
        </Link>
      </div>

      {open && (
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <label htmlFor={`note-${lesson._id}`} className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Private notes for Day {lesson.dayNumber} (only you can see these)
          </label>
          <Textarea
            id={`note-${lesson._id}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Key points, steps to remember, questions for your trainer…"
            className="mt-1.5 min-h-[90px]"
          />
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>{existing ? `Last saved ${new Date(existing.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "Not saved yet"}</span>
            <div className="flex gap-2">
              {existing && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const res = await learning.saveNote(lesson._id, "");
                    if (!res.ok) return toast.error(res.error.message);
                    setText("");
                    toast.message("Note deleted");
                  }}
                >
                  Delete
                </Button>
              )}
              <Button
                size="sm"
                disabled={!dirty}
                className={cn(!dirty && "opacity-60")}
                onClick={async () => {
                  const res = await learning.saveNote(lesson._id, text);
                  if (!res.ok) return toast.error(res.error.message);
                  toast.success("Note saved");
                }}
              >
                Save note
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
