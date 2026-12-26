import "server-only";
import type { AttendanceStatus } from "@/data/types";
import { batchFor, need } from "../auth/rbac";
import type { SessionUser } from "../auth/session";
import { col } from "../db/collections";
import { HttpError } from "../http/errors";

/**
 * GraphQL `batch(id)` (05-graphql-api.md §3): one batch's roster with attendance rates, classes, notices and a
 * date range of marks, in a handful of indexed queries. A trainer gets only their own batches.
 */

export interface BatchWorkspace {
  batch: { _id: string; name: string; code: string; startDate: string; endDate: string; timing: string; capacity: number; status: string; mode?: string; assignedCourseIds: string[]; holidays: string[] };
  students: { _id: string; name: string; rollNo: string; status: string; attendancePercent: number | null }[];
  liveSessions: { _id: string; title: string; courseId: string; startAt: string; endAt: string; finalizedAt?: string }[];
  notices: { _id: string; title: string; type: string; createdAt: string }[];
}

export async function batchWorkspace(user: SessionUser, batchId: string): Promise<BatchWorkspace> {
  need(user, "batches.view");
  const b = await batchFor(user, batchId);
  const enrolments = await col("enrollments").find({ batchId }, { projection: { studentId: 1 } }).toArray();
  const ids = [...new Set(enrolments.map((e) => e.studentId))];
  const [students, marks, liveSessions, notices] = await Promise.all([
    col("students").find({ _id: { $in: ids } }, { projection: { name: 1, rollNo: 1, status: 1 } }).sort({ name: 1 }).toArray(),
    col("attendance").aggregate<{ _id: string; total: number; present: number }>([
      { $match: { batchId } },
      { $group: { _id: "$studentId", total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] } } } },
    ]).toArray(),
    col("liveSessions").find({ batchId }, { projection: { title: 1, courseId: 1, startAt: 1, endAt: 1, finalizedAt: 1 } }).sort({ startAt: -1 }).limit(50).toArray(),
    col("announcements").find({ batchId: { $in: [batchId, "all"] } }, { projection: { title: 1, type: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(20).toArray(),
  ]);
  const rate = new Map(marks.map((m) => [m._id, m.total ? Math.round((m.present / m.total) * 100) : null]));
  return {
    batch: { _id: b._id, name: b.name, code: b.code, startDate: b.startDate, endDate: b.endDate, timing: b.timing, capacity: b.capacity, status: b.status, mode: b.mode, assignedCourseIds: b.assignedCourseIds, holidays: b.holidays ?? [] },
    students: students.map((s) => ({ _id: s._id, name: s.name, rollNo: s.rollNo, status: s.status, attendancePercent: rate.get(s._id) ?? null })),
    liveSessions,
    notices,
  };
}

/** Marks in a date range, at most 62 days. */
export async function batchAttendance(user: SessionUser, batchId: string, from: string, to: string): Promise<{ studentId: string; date: string; status: AttendanceStatus }[]> {
  need(user, "batches.view");
  await batchFor(user, batchId);
  const span = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (!(span >= 0 && span <= 62)) throw new HttpError("invalid", "Ask for 62 days or fewer.");
  return col("attendance").find({ batchId, date: { $gte: from, $lte: to } }, { projection: { _id: 0, studentId: 1, date: 1, status: 1 } }).limit(20_000).toArray();
}
