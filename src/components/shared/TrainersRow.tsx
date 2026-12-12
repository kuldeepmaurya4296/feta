"use client";

import { Avatar } from "@/components/shared/Avatar";
import { useLMS } from "@/context/LMSContext";
import { Course } from "@/data";

/** "Your trainers": photo, name and designation of the course's faculty. */
export function TrainersRow({ course, title = "Your trainers" }: { course: Course; title?: string }) {
  const { faculty } = useLMS();
  const trainers = faculty.filter((f) => (course.facultyIds ?? []).includes(f._id) && f.status !== "inactive");
  if (trainers.length === 0) return null;
  return (
    <section aria-label={title}>
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">{title}</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {trainers.map((f) => (
          <li key={f._id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <Avatar name={f.name} photoUrl={f.photoUrl} color={f.avatarColor} size="md" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{f.name}</p>
              <p className="text-xs text-slate-500">{f.designation}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {f.experienceYears} yrs experience · {f.languages.join(", ")}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
