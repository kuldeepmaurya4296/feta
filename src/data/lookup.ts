import type {
  Batch,
  Course,
  CourseFormat,
  CourseModule,
  CourseSyllabus,
  CurriculumDay,
  Enrollment,
  FeePayment,
  LiveSession,
  LiveWatchLog,
  Student,
} from "./types";

/**
 * Fast lookups: indexes are built once per list, then every read is an O(1)
 * Map / array access — no .find() scans.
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

/**
 * Syllabus lookups over a list of syllabi (the store passes its live list, so
 * admin edits show everywhere). Each read is an O(1) Map / array access.
 */
export function buildSyllabusIndex(syllabi: CourseSyllabus[]) {
  const byCourseId = new Map(syllabi.map((s) => [s.courseId, s]));
  /** dayTable.get(courseId)[day] → the topic taught on that program day. */
  const dayTable = new Map<string, (CurriculumDay | undefined)[]>(
    syllabi.map((s) => {
      const table: (CurriculumDay | undefined)[] = new Array(s.totalDays + 1);
      for (const entry of s.days) {
        for (let d = entry.day; d <= (entry.dayEnd ?? entry.day); d++) table[d] = entry;
      }
      return [s.courseId, table];
    })
  );
  const byModuleId = groupBy(
    syllabi.flatMap((s) => s.days),
    (d) => d.moduleId
  );
  return {
    getSyllabus: (courseId: string): CourseSyllabus | undefined => byCourseId.get(courseId),
    getCurriculumDay: (courseId: string, day: number): CurriculumDay | undefined =>
      dayTable.get(courseId)?.[day],
    getModuleCurriculum: (moduleId: string): CurriculumDay[] =>
      [...(byModuleId.get(moduleId) ?? [])].sort((a, b) => a.day - b.day),
  };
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

/** True when the batch meets on this date: after it starts, before it ends, not a Sunday or holiday. */
export function isBatchClassDay(
  batch: Pick<Batch, "startDate" | "endDate" | "holidays">,
  date: Date = new Date()
): boolean {
  const iso = toISODate(date);
  return (
    iso >= batch.startDate &&
    (!batch.endDate || iso <= batch.endDate) &&
    date.getDay() !== 0 &&
    !(batch.holidays ?? []).includes(iso)
  );
}

/** Seats in use: only active students hold one (dropped, completed and inquiry students do not). */
export function seatsTaken(students: Pick<Student, "batchId" | "status">[], batchId: string): number {
  return students.filter((s) => s.batchId === batchId && s.status === "active").length;
}

/** False for classes held before the student took the course: they can't be absent from those. */
export function enrolledByDate(
  student: Pick<Student, "_id" | "joinedAt">,
  enrollments: Pick<Enrollment, "studentId" | "courseId" | "enrolledAt">[],
  courseId: string,
  date: string
): boolean {
  const enrolment = enrollments.find((e) => e.studentId === student._id && e.courseId === courseId);
  return (enrolment ? toISODate(new Date(enrolment.enrolledAt)) : student.joinedAt.slice(0, 10)) <= date;
}

/** Batches a new student can pick for a course: they teach it and have not finished. */
export function openBatchesForCourse(batches: Batch[], courseId: string): Batch[] {
  return batches.filter((b) => b.status !== "completed" && (b.assignedCourseIds ?? []).includes(courseId));
}

/**
 * Offline and live courses the student joined that no batch teaches them yet.
 * Buying online does not pick a batch, so the centre has to assign one.
 */
export function coursesWaitingForBatch(
  student: Pick<Student, "batchId" | "status">,
  studentCourses: Course[],
  batches: Pick<Batch, "_id" | "assignedCourseIds">[]
): Course[] {
  if (student.status !== "active" && student.status !== "inquiry") return [];
  const taught = batches.find((b) => b._id === student.batchId)?.assignedCourseIds ?? [];
  return studentCourses.filter((c) => requiresAttendance(c) && !taught.includes(c._id));
}

// ---------------------------------------------------------------------------
// Module order — quiz and completion rules always look at the module just before.
// ---------------------------------------------------------------------------
export function previousModule(modules: CourseModule[], mod: CourseModule): CourseModule | undefined {
  return modules
    .filter((m) => m.courseId === mod.courseId && m._id !== mod._id && m.order < mod.order)
    .sort((a, b) => b.order - a.order)[0];
}

export function nextModule(modules: CourseModule[], mod: CourseModule): CourseModule | undefined {
  return modules
    .filter((m) => m.courseId === mod.courseId && m._id !== mod._id && m.order > mod.order)
    .sort((a, b) => a.order - b.order)[0];
}

/** Order for an item added at the end (highest + 1, so deleting items never causes repeats). */
export function nextOrder(items: { order: number }[]): number {
  return items.reduce((max, i) => Math.max(max, i.order), 0) + 1;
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
// Live classes: present if the student watched enough of the class while live
// (the % is an academy setting, default 50).
// ---------------------------------------------------------------------------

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
