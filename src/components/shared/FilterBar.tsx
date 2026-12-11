"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { CourseCategory } from "@/data";
import { CATEGORY_DOT } from "@/lib/courseFilters";
import { cn } from "@/lib/utils";

export interface FilterSelect {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}

/**
 * Search box + dropdown filters. Values come from the caller (usually useQueryState),
 * the search box is debounced so typing stays smooth while the URL updates.
 */
export function FilterBar({
  search,
  onSearch,
  placeholder = "Search…",
  selects = [],
  values,
  onChange,
  onClear,
  resultLabel,
  children,
}: {
  search: string;
  onSearch: (q: string) => void;
  placeholder?: string;
  selects?: FilterSelect[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onClear?: () => void;
  /** e.g. "4 courses" */
  resultLabel?: string;
  children?: React.ReactNode;
}) {
  const [text, setText] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);
  // Clearing filters from outside empties the box too.
  if (search !== prevSearch) {
    setPrevSearch(search);
    if (search === "") setText("");
  }

  useEffect(() => {
    if (text === search) return;
    const t = setTimeout(() => onSearch(text), 250);
    return () => clearTimeout(t);
  }, [text, search, onSearch]);

  const active = Boolean(search) || selects.some((s) => values[s.key]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden />
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="pl-9"
          />
        </div>
        {selects.map((s) => (
          <Select
            key={s.key}
            value={values[s.key] ?? ""}
            onChange={(e) => onChange(s.key, e.target.value)}
            aria-label={s.label}
            className="w-auto min-w-[140px] text-xs"
          >
            <option value="">{s.label}: All</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        ))}
        {children}
      </div>
      {(active || resultLabel) && (
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500" aria-live="polite">
          <span>{resultLabel}</span>
          {active && onClear && (
            <button
              type="button"
              onClick={() => {
                setText("");
                onClear();
              }}
              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
            >
              <X className="h-3 w-3" aria-hidden /> Clear filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Category pills with course counts; "All" clears the filter. */
export function CategoryChips({
  items,
  value,
  onChange,
  total,
}: {
  items: { category: CourseCategory; count: number }[];
  value: string;
  onChange: (id: string) => void;
  total: number;
}) {
  const pill = (selected: boolean) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
      selected
        ? "border-teal-600 bg-teal-600 text-white"
        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    );
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
      <button type="button" aria-pressed={!value} className={pill(!value)} onClick={() => onChange("")}>
        All <span className="opacity-70">{total}</span>
      </button>
      {items.map(({ category, count }) => (
        <button
          key={category._id}
          type="button"
          aria-pressed={value === category._id}
          className={pill(value === category._id)}
          onClick={() => onChange(value === category._id ? "" : category._id)}
        >
          {value !== category._id && (
            <span
              className={cn("h-2 w-2 rounded-full", CATEGORY_DOT[category.color] ?? CATEGORY_DOT.slate)}
              aria-hidden
            />
          )}
          {category.name} <span className="opacity-70">{count}</span>
        </button>
      ))}
    </div>
  );
}
