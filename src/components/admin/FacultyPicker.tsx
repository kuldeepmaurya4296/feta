"use client";

import { useState } from "react";
import { Check, Search } from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";
import { Input } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { cn } from "@/lib/utils";

/**
 * Searchable multi-select of trainers. Trainers in `categoryId` are listed first;
 * `limitToIds` narrows the list (e.g. a batch only offers its course's trainers).
 */
export function FacultyPicker({
  value,
  onChange,
  categoryId,
  limitToIds,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  categoryId?: string;
  limitToIds?: string[];
}) {
  const { faculty } = useLMS();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const pool = faculty.filter(
    (f) => f.status !== "inactive" && (!limitToIds || limitToIds.length === 0 || limitToIds.includes(f._id))
  );
  const inCategory = (id: string) => !categoryId || pool.find((f) => f._id === id)?.categoryIds.includes(categoryId);
  const q = query.toLowerCase();
  const list = pool
    .filter((f) => !q || f.name.toLowerCase().includes(q) || f.skills.some((s) => s.toLowerCase().includes(q)))
    .filter((f) => showAll || q || value.includes(f._id) || inCategory(f._id))
    .sort((a, b) => Number(Boolean(inCategory(b._id))) - Number(Boolean(inCategory(a._id))));
  const hidden = pool.length - list.length;

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="relative border-b border-slate-100 p-2 dark:border-slate-800">
        <Search className="absolute left-4 top-4.5 h-3.5 w-3.5 text-slate-400" aria-hidden />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search trainer or skill…"
          aria-label="Search trainers"
          className="h-8 pl-8 text-xs"
        />
      </div>
      <div className="max-h-48 overflow-y-auto p-1">
        {list.length === 0 && <p className="p-3 text-xs text-slate-500">No trainers match.</p>}
        {list.map((f) => {
          const on = value.includes(f._id);
          return (
            <button
              key={f._id}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(f._id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs cursor-pointer",
                on ? "bg-teal-50 dark:bg-teal-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
              )}
            >
              <span
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                  on ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 dark:border-slate-600"
                )}
              >
                {on && <Check className="h-3 w-3" />}
              </span>
              <Avatar name={f.name} photoUrl={f.photoUrl} color={f.avatarColor} size="xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{f.name}</span>
                <span className="block truncate text-[11px] text-slate-500">{f.designation}</span>
              </span>
              {f.status === "on_leave" && <span className="text-[10px] font-semibold text-amber-600">On leave</span>}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800">
        <span>{value.length} selected</span>
        {!q && (hidden > 0 || showAll) && categoryId && (
          <button
            type="button"
            onClick={() => setShowAll((s) => !s)}
            className="font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
          >
            {showAll ? "Only this category" : `Show all (${hidden} more)`}
          </button>
        )}
      </div>
    </div>
  );
}
