"use client";

import { Suspense } from "react";
import Link from "next/link";
import { Bookmark, BookmarkX, ExternalLink, FileText, NotebookPen, PlayCircle } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { TabStrip } from "@/components/student/CourseSections";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { Lesson } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { safeUrl } from "@/lib/utils";
import { toast } from "sonner";

type Tab = "saved" | "notes" | "files";

/** Revision corner: saved lessons, personal notes and every file from the student's courses. */
function LibraryContent() {
  const { activeStudent, courses, lessons, getStudentCourseIds, isModuleUnlockedForStudent, activeProgress } = useLMS();
  const { learning } = useServices();
  const { values, setValues, clear } = useQueryState(["tab", "q", "course", "type"] as const);

  const myCourseIds = getStudentCourseIds(activeStudent._id);
  const lessonById = new Map(lessons.map((l) => [l._id, l]));
  const courseTitle = (id: string) => courses.find((c) => c._id === id)?.title ?? "";
  const owned = (l?: Lesson): l is Lesson => Boolean(l && myCourseIds.includes(l.courseId));

  const saved = (activeProgress.bookmarkedLessonIds ?? []).map((id) => lessonById.get(id)).filter(owned);
  const notes = Object.entries(activeProgress.lessonNotes ?? {})
    .map(([id, note]) => ({ lesson: lessonById.get(id), note }))
    .filter((x): x is { lesson: Lesson; note: { text: string; updatedAt: string } } => owned(x.lesson))
    .sort((a, b) => b.note.updatedAt.localeCompare(a.note.updatedAt));
  const files = lessons
    .filter((l) => myCourseIds.includes(l.courseId) && isModuleUnlockedForStudent(l.moduleId, activeStudent._id).unlocked)
    .flatMap((l) => [
      ...(l.pdfUrl ? [{ label: l.pdfTitle || `${l.title} notes`, url: l.pdfUrl, type: "pdf", lesson: l }] : []),
      ...l.resources.map((r) => ({ label: r.label, url: r.url, type: r.type as string, lesson: l })),
    ]);

  const tab: Tab = (["saved", "notes", "files"] as Tab[]).includes(values.tab as Tab) ? (values.tab as Tab) : "saved";
  const q = values.q.trim().toLowerCase();
  const matches = (l: Lesson, extra = "") =>
    (!values.course || l.courseId === values.course) &&
    (!q || `${l.title} ${courseTitle(l.courseId)} ${extra}`.toLowerCase().includes(q));

  const savedRows = saved.filter((l) => matches(l));
  const noteRows = notes.filter(({ lesson, note }) => matches(lesson, note.text));
  const fileRows = files.filter((f) => matches(f.lesson, f.label) && (!values.type || f.type === values.type));
  const lessonHref = (l: Lesson) => `/student/learn/${l.courseId}?lesson=${l._id}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">My Library</h1>
        <p className="text-sm text-slate-500">Saved lessons, your own notes and course files, ready for revision.</p>
      </div>

      <TabStrip
        label="Library sections"
        value={tab}
        onChange={(v) => setValues({ tab: v === "saved" ? "" : v, type: "" })}
        tabs={[
          { value: "saved", label: "Saved lessons", count: saved.length },
          { value: "notes", label: "My notes", count: notes.length },
          { value: "files", label: "Files", count: files.length },
        ]}
      />

      <FilterBar
        search={values.q}
        onSearch={(v) => setValues({ q: v })}
        placeholder={tab === "notes" ? "Search your notes" : tab === "files" ? "Search files" : "Search saved lessons"}
        values={values}
        onChange={(k, v) => setValues({ [k]: v })}
        onClear={() => setValues({ q: "", course: "", type: "" })}
        resultLabel={`${tab === "saved" ? savedRows.length : tab === "notes" ? noteRows.length : fileRows.length} items`}
        selects={[
          {
            key: "course",
            label: "Course",
            options: courses.filter((c) => myCourseIds.includes(c._id)).map((c) => ({ value: c._id, label: c.title })),
          },
          ...(tab === "files"
            ? [
                {
                  key: "type",
                  label: "Type",
                  options: [
                    { value: "pdf", label: "PDF notes" },
                    { value: "template", label: "Templates" },
                    { value: "sheet", label: "Sheets" },
                    { value: "link", label: "Links" },
                  ],
                },
              ]
            : []),
        ]}
      />

      {tab === "saved" &&
        (savedRows.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title={saved.length ? "No saved lessons match" : "No saved lessons yet"}
            description="Tap “Save lesson” in any lesson to keep it here for revision."
            action={saved.length ? <Button size="sm" variant="outline" onClick={clear}>Clear filters</Button> : undefined}
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {savedRows.map((l) => (
              <li key={l._id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <PlayCircle className="h-5 w-5 shrink-0 text-teal-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <Link href={lessonHref(l)} className="block truncate font-semibold text-slate-900 hover:text-teal-700 dark:text-white">
                    Day {l.dayNumber} · {l.title}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {courseTitle(l.courseId)} · {l.durationMinutes} min
                    {activeProgress.completedLessonIds.includes(l._id) ? " · Completed" : ""}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${l.title} from saved`}
                  onClick={async () => {
                    const res = await learning.toggleBookmark(l._id);
                    if (!res.ok) return toast.error(res.error.message);
                    toast.message("Removed from My Library");
                  }}
                >
                  <BookmarkX className="h-4 w-4 text-slate-500" />
                </Button>
              </li>
            ))}
          </ul>
        ))}

      {tab === "notes" &&
        (noteRows.length === 0 ? (
          <EmptyState
            icon={NotebookPen}
            title={notes.length ? "No notes match" : "No notes yet"}
            description="Open a lesson and use “My notes” to write down key points."
          />
        ) : (
          <ul className="space-y-3">
            {noteRows.map(({ lesson, note }) => (
              <li key={lesson._id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={lessonHref(lesson)} className="font-semibold text-slate-900 hover:text-teal-700 dark:text-white">
                    Day {lesson.dayNumber} · {lesson.title}
                  </Link>
                  <span className="text-[11px] text-slate-500">
                    {new Date(note.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{courseTitle(lesson.courseId)}</p>
                <p className="mt-2 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{note.text}</p>
                <Link href={lessonHref(lesson)} className="mt-2 inline-block text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300">
                  Edit in lesson →
                </Link>
              </li>
            ))}
          </ul>
        ))}

      {tab === "files" &&
        (fileRows.length === 0 ? (
          <EmptyState icon={FileText} title="No files match" description="Files from unlocked modules appear here." />
        ) : (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {fileRows.map((f, i) => (
              <li key={`${f.lesson._id}-${i}`} className="flex items-center gap-3 px-4 py-3 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-teal-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{f.label}</p>
                  <p className="truncate text-xs text-slate-500">
                    {courseTitle(f.lesson.courseId)} · Day {f.lesson.dayNumber}
                  </p>
                </div>
                <Badge variant="secondary" className="text-[10px] uppercase">{f.type}</Badge>
                {safeUrl(f.url, { allowBlob: true, allowRelative: true }) && (
                  <a
                    href={safeUrl(f.url, { allowBlob: true, allowRelative: true })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

export default function StudentLibraryPage() {
  return (
    <>
      <Suspense fallback={null}>
        <LibraryContent />
      </Suspense>
    </>
  );
}
