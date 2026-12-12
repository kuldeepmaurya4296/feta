import Link from "next/link";
import { Clock, Radio, School, Signal, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Course, CourseCategory, CourseFormat, FORMAT_LABEL, getCourseFormat } from "@/data";
import { CATEGORY_TINT, findCategory } from "@/lib/courseFilters";
import { cn, formatINR } from "@/lib/utils";

const FORMAT_ICON: Record<CourseFormat, typeof School> = {
  offline: School,
  live: Radio,
  recorded: Video,
};

export function FormatBadge({ format, className }: { format: CourseFormat; className?: string }) {
  const Icon = FORMAT_ICON[format];
  return (
    <Badge
      variant={format === "recorded" ? "secondary" : format === "live" ? "warning" : "default"}
      className={cn("text-[10px]", className)}
    >
      <Icon className="h-3 w-3" aria-hidden /> {FORMAT_LABEL[format]}
    </Badge>
  );
}

export function CategoryChip({ category, className }: { category?: CourseCategory; className?: string }) {
  if (!category) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold",
        CATEGORY_TINT[category.color] ?? CATEGORY_TINT.slate,
        className
      )}
    >
      {category.name}
    </span>
  );
}

/**
 * One card for owned courses (progress + status) and catalog courses (price + reason).
 * The whole title is the link; extra buttons go in `actions`.
 */
export function CourseCard({
  course,
  categories,
  href,
  progress,
  statusLabel,
  statusVariant = "secondary",
  meta,
  reason,
  showPrice,
  actions,
}: {
  course: Course;
  categories: CourseCategory[];
  href: string;
  progress?: number;
  statusLabel?: string;
  statusVariant?: "default" | "secondary" | "success" | "warning" | "destructive" | "navy";
  /** Small line under the title, e.g. "Next: Day 7 · Listing basics". */
  meta?: React.ReactNode;
  /** Why this course is recommended. */
  reason?: string;
  showPrice?: boolean;
  actions?: React.ReactNode;
}) {
  const format = getCourseFormat(course);
  const category = findCategory(course, categories);
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className={`relative aspect-video overflow-hidden bg-gradient-to-br ${course.thumbnailGradient}`}>
        {course.thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={course.thumbnailUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-85" />
        )}
        <div className="relative z-10 flex items-start justify-between gap-2 p-3">
          <CategoryChip category={category} />
          {statusLabel && (
            <Badge variant={statusVariant} className="text-[10px]">
              {statusLabel}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <FormatBadge format={format} />
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <Clock className="h-3 w-3" aria-hidden /> {course.duration}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <Signal className="h-3 w-3" aria-hidden /> {course.level}
          </span>
        </div>
        <Link
          href={href}
          className="mt-2 font-bold leading-snug text-slate-900 hover:text-teal-700 dark:text-white dark:hover:text-teal-300"
        >
          {course.title}
        </Link>
        {meta ? (
          <div className="mt-1 text-xs text-slate-500">{meta}</div>
        ) : (
          <p className="mt-1 line-clamp-2 text-xs text-slate-500">{course.subtitle}</p>
        )}
        {reason && (
          <p className="mt-2 text-[11px] font-semibold text-teal-700 dark:text-teal-300">★ {reason}</p>
        )}

        {typeof progress === "number" && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-500">
              <span>Progress</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} />
          </div>
        )}

        {showPrice && (
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-lg font-extrabold text-teal-600">{formatINR(course.offerPrice)}</span>
            {course.price > course.offerPrice && (
              <span className="text-xs text-slate-400 line-through">{formatINR(course.price)}</span>
            )}
          </div>
        )}

        {actions && <div className="mt-auto flex gap-2 pt-4">{actions}</div>}
      </div>
    </div>
  );
}
