/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

const SIZE = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl",
} as const;

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Profile photo, or initials on the person's colour when there is no photo. */
export function Avatar({
  name,
  photoUrl,
  color = "bg-slate-600",
  size = "md",
  className,
}: {
  name: string;
  photoUrl?: string;
  color?: string;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={cn("shrink-0 rounded-full object-cover bg-slate-100 dark:bg-slate-800", SIZE[size], className)}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white",
        SIZE[size],
        color,
        className
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** Overlapping avatars, e.g. the trainers on a course card. */
export function AvatarStack({
  people,
  max = 3,
  size = "xs",
}: {
  people: { _id: string; name: string; photoUrl?: string; avatarColor: string }[];
  max?: number;
  size?: keyof typeof SIZE;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="inline-flex items-center -space-x-1.5" title={people.map((p) => p.name).join(", ")}>
      {shown.map((p) => (
        <Avatar
          key={p._id}
          name={p.name}
          photoUrl={p.photoUrl}
          color={p.avatarColor}
          size={size}
          className="ring-2 ring-white dark:ring-slate-900"
        />
      ))}
      {extra > 0 && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full bg-slate-200 font-bold text-slate-700 ring-2 ring-white dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-900",
            SIZE[size]
          )}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
