import {
  BookOpen,
  Briefcase,
  GraduationCap,
  Megaphone,
  Monitor,
  Palette,
  Rocket,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";
import type { CourseCategory } from "@/data";
import { CATEGORY_TINT } from "@/lib/courseFilters";
import { cn } from "@/lib/utils";

/** lucide-react component for each name in CATEGORY_ICONS. */
const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  ShoppingCart,
  Rocket,
  Palette,
  Megaphone,
  Monitor,
  Briefcase,
  GraduationCap,
  BookOpen,
};

/** A category's icon on its colour tint. Unknown icon names fall back to a book. */
export function CategoryIcon({
  category,
  className,
}: {
  category: Pick<CourseCategory, "icon" | "color">;
  className?: string;
}) {
  const Icon = CATEGORY_ICON_MAP[category.icon] ?? BookOpen;
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
        CATEGORY_TINT[category.color] ?? CATEGORY_TINT.slate,
        className
      )}
      aria-hidden
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}
