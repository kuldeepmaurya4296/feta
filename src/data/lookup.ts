import { courseSyllabi } from "./curriculum";
import { Batch, CourseSyllabus, CurriculumDay } from "./types";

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
