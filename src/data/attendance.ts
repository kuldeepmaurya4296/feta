import { AttendanceRecord } from "./types";
import { initialBatches } from "./batches";
import { courseSyllabi } from "./curriculum";
import { buildSyllabusIndex, getBatchDayNumber } from "./lookup";

const { getCurriculumDay, getSyllabus } = buildSyllabusIndex(courseSyllabi);

/**
 * Classroom attendance, written as one roster line per class day.
 * Day number and topic are worked out from the batch calendar and the
 * curriculum (the same way the admin Attendance page does), so they never drift.
 * Today is left unmarked so the admin can demo marking it.
 */
type Mark = "P" | "L" | "A";
const STATUS: Record<Mark, AttendanceRecord["status"]> = { P: "present", L: "late", A: "absent" };

/** When the trainer usually marks the register (UTC), per batch. */
const MARKED_AT: Record<string, string> = {
  batch_feta_00: "08:10:00Z",
  batch_feta_01: "08:10:00Z",
  batch_feta_02: "15:10:00Z",
  batch_feta_03: "11:40:00Z",
};

const ROSTER: { date: string; batchId: string; marks: Record<string, Mark> }[] = [
  // Jul 2026 batch (completed)
  { date: "2026-07-20", batchId: "batch_feta_00", marks: { stu_06: "P" } },
  // Dec 2026 batches
  { date: "2026-12-02", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "P" } },
  { date: "2026-12-02", batchId: "batch_feta_02", marks: { stu_03: "P", stu_04: "P" } },
  { date: "2026-12-02", batchId: "batch_feta_03", marks: { stu_05: "P" } },
  { date: "2026-12-03", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "P" } },
  { date: "2026-12-03", batchId: "batch_feta_02", marks: { stu_03: "L", stu_04: "P" } },
  { date: "2026-12-03", batchId: "batch_feta_03", marks: { stu_05: "P" } },
  { date: "2026-12-04", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "P" } },
  { date: "2026-12-04", batchId: "batch_feta_02", marks: { stu_03: "A", stu_04: "P" } },
  { date: "2026-12-04", batchId: "batch_feta_03", marks: { stu_05: "P" } },
  { date: "2026-12-05", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "P" } },
  { date: "2026-12-05", batchId: "batch_feta_02", marks: { stu_03: "P", stu_04: "P" } },
  { date: "2026-12-05", batchId: "batch_feta_03", marks: { stu_05: "L" } },
  // Dec 06 is a Sunday. Sana (stu_07) joined Launchpad on Dec 06.
  { date: "2026-12-07", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "A" } },
  { date: "2026-12-07", batchId: "batch_feta_02", marks: { stu_03: "P", stu_04: "P" } },
  { date: "2026-12-07", batchId: "batch_feta_03", marks: { stu_05: "P", stu_07: "P" } },
  { date: "2026-12-08", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "P" } },
  { date: "2026-12-08", batchId: "batch_feta_02", marks: { stu_03: "P", stu_04: "L" } },
  { date: "2026-12-08", batchId: "batch_feta_03", marks: { stu_05: "P", stu_07: "P" } },
  { date: "2026-12-09", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "L" } },
  { date: "2026-12-09", batchId: "batch_feta_02", marks: { stu_03: "A", stu_04: "P" } },
  { date: "2026-12-09", batchId: "batch_feta_03", marks: { stu_05: "P", stu_07: "A" } },
  { date: "2026-12-10", batchId: "batch_feta_01", marks: { stu_01: "P", stu_02: "P" } },
  { date: "2026-12-10", batchId: "batch_feta_02", marks: { stu_03: "P", stu_04: "P" } },
  { date: "2026-12-10", batchId: "batch_feta_03", marks: { stu_05: "L", stu_07: "P" } },
  { date: "2026-12-11", batchId: "batch_feta_01", marks: { stu_01: "L", stu_02: "P" } },
  { date: "2026-12-11", batchId: "batch_feta_02", marks: { stu_03: "P", stu_04: "P" } },
  { date: "2026-12-11", batchId: "batch_feta_03", marks: { stu_05: "P", stu_07: "P" } },
];

const batchById = new Map(initialBatches.map((b) => [b._id, b]));

const markedAttendance: AttendanceRecord[] = ROSTER.flatMap(({ date, batchId, marks }) => {
  const batch = batchById.get(batchId)!;
  const courseId = batch.assignedCourseIds[0];
  const totalDays = getSyllabus(courseId)?.totalDays ?? 90;
  const dayNumber = getBatchDayNumber(batch, totalDays, new Date(`${date}T00:00:00`)) ?? undefined;
  const topicTitle = dayNumber ? getCurriculumDay(courseId, dayNumber)?.title : undefined;
  return Object.entries(marks).map(([studentId, mark]) => ({
    _id: `att_${date.slice(5).replace("-", "")}_${studentId}`,
    studentId,
    batchId,
    courseId,
    date,
    status: STATUS[mark],
    dayNumber,
    topicTitle,
    markedBy: "Admin",
    createdAt: `${date}T${MARKED_AT[batchId]}`,
  }));
});

export const initialAttendance: AttendanceRecord[] = [
  ...markedAttendance.map((a) => ({ ...a, source: "manual" as const })),
  // Live class Day 1 (live_01) — auto: watched 80% → present
  {
    _id: "att_live_01",
    studentId: "stu_09",
    batchId: "batch_feta_live_01",
    courseId: "course_02_professional_live",
    date: "2026-12-08",
    status: "present",
    source: "auto_live",
    watchedPercent: 80,
    liveSessionId: "live_01",
    dayNumber: 1,
    topicTitle: "FETA Orientation & E-Commerce Introduction",
    markedBy: "Auto (live watch time)",
    createdAt: "2026-12-08T16:00:00Z",
  },
];

