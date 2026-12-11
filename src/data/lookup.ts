import { courseSyllabi } from "./curriculum";
import {
  Batch,
  Course,
  CourseFormat,
  CourseSyllabus,
  CurriculumDay,
  FeePayment,
  LiveSession,
  LiveWatchLog,
} from "./types";

/**
 * Fast lookups. The curriculum is static, so its indexes are built once at
 * module load and every read is an O(1) Map / array access — no .find() scans.
 */

/** Build an id → document Map from any collection (use with useMemo for live state). */
export function indexById<T extends { _id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item._id, item]));
}

/** Group a collection by a key, e.g. lessons by moduleId. */
export function groupBy<T, K extends string>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

const syllabusByCourseId = new Map<string, CourseSyllabus>(
  courseSyllabi.map((s) => [s.courseId, s])
);

/** dayTable.get(courseId)[day] → the topic taught on that program day. */
const dayTable = new Map<string, (CurriculumDay | undefined)[]>(
  courseSyllabi.map((s) => {
    const table: (CurriculumDay | undefined)[] = new Array(s.totalDays + 1);
    for (const entry of s.days) {
      for (let d = entry.day; d <= (entry.dayEnd ?? entry.day); d++) table[d] = entry;
    }
    return [s.courseId, table];
  })
);

const daysByModuleId = groupBy(
  courseSyllabi.flatMap((s) => s.days),
  (d) => d.moduleId
);

export function getSyllabus(courseId: string): CourseSyllabus | undefined {
  return syllabusByCourseId.get(courseId);
}

export function getCurriculumDay(courseId: string, day: number): CurriculumDay | undefined {
  return dayTable.get(courseId)?.[day];
}

export function getModuleCurriculum(moduleId: string): CurriculumDay[] {
  return daysByModuleId.get(moduleId) ?? [];
}

/** "Day 10" or "Days 10–15". */
export function formatDayRange(d: Pick<CurriculumDay, "day" | "dayEnd">): string {
  return d.dayEnd && d.dayEnd !== d.day ? `Days ${d.day}–${d.dayEnd}` : `Day ${d.day}`;
}

/**
 * Which program day a batch is on (skipping Sundays & batch holidays).
 * Returns null before the batch starts; caps at totalDays after it ends.
 */
export function getBatchDayNumber(
  batch: Pick<Batch, "startDate" | "holidays">,
  totalDays: number,
  today: Date = new Date()
): number | null {
  const start = new Date(`${batch.startDate}T00:00:00`);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (now.getTime() < start.getTime()) return null;

  const holidaySet = new Set(batch.holidays || []);
  let classDays = 0;
  const cursor = new Date(start);
  while (cursor.getTime() <= now.getTime()) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(
      cursor.getDate()
    ).padStart(2, "0")}`;
    if (cursor.getDay() !== 0 && !holidaySet.has(iso)) {
      classDays += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return Math.min(Math.max(classDays, 1), totalDays);
}

// ---------------------------------------------------------------------------
// Course format & attendance rules — every page asks these, never deliveryMode.
// ---------------------------------------------------------------------------
export const FORMAT_LABEL: Record<CourseFormat, string> = {
  offline: "Offline Classroom",
  live: "Live Online",
  recorded: "Recorded",
};

export function getCourseFormat(c: Pick<Course, "format" | "deliveryMode">): CourseFormat {
  return c.format ?? (c.deliveryMode === "offline" ? "offline" : "recorded");
}

/** Attendance exists only for offline classroom and live online classes. */
export function requiresAttendance(c: Pick<Course, "format" | "deliveryMode">): boolean {
  const f = getCourseFormat(c);
  return f === "offline" || f === "live";
}

/** Batch-based courses have a class schedule ("Day X today"). Recorded ones are self-paced. */
export const isScheduledCourse = requiresAttendance;

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
/** Older rows have no status/channel/category: they were successful centre installments. */
export function paymentStatus(f: Pick<FeePayment, "status">) {
  return f.status ?? "success";
}
export function paymentChannel(f: Pick<FeePayment, "channel">) {
  return f.channel ?? "centre";
}
export function paymentCategory(f: Pick<FeePayment, "category">) {
  return f.category ?? "installment";
}
/** Only successful payments count towards what a student has paid. */
export function countsAsPaid(f: Pick<FeePayment, "status">): boolean {
  return paymentStatus(f) === "success";
}

// ---------------------------------------------------------------------------
// Live classes: present if the student watched ≥ 50% of the class while live.
// ---------------------------------------------------------------------------
export const LIVE_PRESENT_THRESHOLD = 50;

/** upcoming → live (startAt–endAt) → ended. Students may join from 15 minutes before the start. */
export function liveSessionState(
  session: Pick<LiveSession, "startAt" | "endAt">,
  now: Date = new Date()
): "upcoming" | "joinable" | "live" | "ended" {
  const t = now.getTime();
  const start = new Date(session.startAt).getTime();
  const end = new Date(session.endAt).getTime();
  if (t >= end) return "ended";
  if (t >= start) return "live";
  if (t >= start - 15 * 60_000) return "joinable";
  return "upcoming";
}

/** % of the live window (startAt–endAt) the student watched, overlapping visits counted once. */
export function liveWatchedPercent(
  session: Pick<LiveSession, "startAt" | "endAt">,
  logs: Pick<LiveWatchLog, "joinedAt" | "leftAt">[],
  now: Date = new Date()
): number {
  const start = Date.parse(session.startAt);
  const end = Date.parse(session.endAt);
  const total = end - start;
  if (total <= 0) return 0;
  const ranges = logs
    .map((l) => [
      Math.max(start, Date.parse(l.joinedAt)),
      Math.min(end, l.leftAt ? Date.parse(l.leftAt) : Math.min(end, now.getTime())),
    ])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let watched = 0;
  let cursor = start;
  for (const [a, b] of ranges) {
    const from = Math.max(a, cursor);
    if (b > from) {
      watched += b - from;
      cursor = b;
    }
  }
  return Math.round((watched / total) * 100);
}

/** YYYY-MM-DD in local time. */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Consecutive days with activity, ending today or yesterday. */
export function learningStreak(activityDates: string[] = [], today: Date = new Date()): number {
  const set = new Set(activityDates);
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!set.has(toISODate(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(toISODate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
