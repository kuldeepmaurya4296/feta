import "server-only";
import { can } from "@/lib/permissions";
import { assertStudentInScope, batchScope, need, studentScope } from "../auth/rbac";
import type { SessionUser } from "../auth/session";
import { col } from "../db/collections";
import { HttpError } from "../http/errors";
import { indiaDate } from "./common";

/**
 * GraphQL `dashboard` and `student(id)` (05-graphql-api.md §3, M6): counts for the admin home page and one
 * student's whole picture, each in a few indexed queries. A trainer gets only their batches and students, and
 * nobody without `fees.view` gets money figures.
 */

export interface Dashboard {
  activeStudents: number;
  activeBatches: number;
  newEnquiries: number | null;
  followUpsDue: number | null;
  openPrivacyRequests: number | null;
  pendingPracticals: number;
  openTickets: number;
  liveClassesNext24h: number;
  todayAttendancePercent: number | null;
  collectedThisMonth: number | null;
  refundedThisMonth: number | null;
}

/** Same rule as fee sums elsewhere: pending and failed online payments don't count. */
const COUNTED = { status: { $nin: ["pending", "failed"] } } as const;

export async function dashboard(user: SessionUser): Promise<Dashboard> {
  need(user, "batches.view");
  const scope = await batchScope(user);
  const students = await studentScope(user);
  const inStudents = students ? { _id: { $in: [...students] } } : {};
  const ofStudents = students ? { studentId: { $in: [...students] } } : {};
  const inBatches = scope ? { batchId: { $in: scope } } : {};
  const today = indiaDate();
  const monthStart = `${today.slice(0, 7)}-01`;
  const now = new Date();
  const money = can(user.role, "fees.view");
  const enquiries = can(user.role, "enquiries.manage");
  const [activeStudents, activeBatches, newEnquiries, followUpsDue, openPrivacyRequests, pendingPracticals, openTickets, liveClassesNext24h, todayMarks, collected, refunded] = await Promise.all([
    col("students").countDocuments({ ...inStudents, status: "active" }),
    col("batches").countDocuments({ ...(scope ? { _id: { $in: scope } } : {}), status: "active" }),
    enquiries ? col("enquiries").countDocuments({ status: "new" }) : null,
    enquiries ? col("enquiries").countDocuments({ status: { $in: ["new", "contacted"] }, nextFollowUpOn: { $lte: today } }) : null,
    can(user.role, "privacy.manage") ? col("privacyRequests").countDocuments({ status: "open" }) : null,
    col("submissions").countDocuments({ ...ofStudents, status: "pending" }),
    col("supportTickets").countDocuments({ ...ofStudents, status: { $ne: "resolved" } }),
    col("liveSessions").countDocuments({ ...inBatches, startAt: { $gte: now.toISOString(), $lte: new Date(now.getTime() + 86_400_000).toISOString() } }),
    col("attendance")
      .aggregate<{ total: number; present: number }>([
        { $match: { ...inBatches, date: today } },
        { $group: { _id: null, total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] } } } },
      ])
      .toArray(),
    money
      ? col("fees").aggregate<{ total: number }>([{ $match: { ...COUNTED, paidAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray()
      : null,
    money
      ? col("refunds").aggregate<{ total: number }>([{ $match: { status: { $ne: "failed" }, refundedAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray()
      : null,
  ]);
  const t = todayMarks[0];
  return {
    activeStudents,
    activeBatches,
    newEnquiries,
    followUpsDue,
    openPrivacyRequests,
    pendingPracticals,
    openTickets,
    liveClassesNext24h,
    todayAttendancePercent: t?.total ? Math.round((t.present / t.total) * 100) : null,
    collectedThisMonth: collected ? (collected[0]?.total ?? 0) : null,
    refundedThisMonth: refunded ? (refunded[0]?.total ?? 0) : null,
  };
}

export interface Student360 {
  student: { _id: string; name: string; rollNo: string; status: string; email: string; phone: string; city: string; joinedAt: string };
  courses: {
    courseId: string;
    title: string;
    batchId: string | null;
    lessonsDone: number;
    lessonsTotal: number;
    attendancePercent: number | null;
    netFee: number | null;
    paid: number | null;
    due: number | null;
    certificateNo: string | null;
  }[];
  quizAttempts: number;
  pendingPracticals: number;
  openTickets: number;
}

/** One student for staff (Student 360). A trainer only for students in their batches; money only with fees.view. */
export async function student360(user: SessionUser, studentId: string): Promise<Student360> {
  need(user, "students.view");
  await assertStudentInScope(user, studentId);
  const s = await col("students").findOne({ _id: studentId }, { projection: { name: 1, rollNo: 1, status: 1, email: 1, phone: 1, city: 1, joinedAt: 1 } });
  if (!s) throw new HttpError("not_found", "This student doesn't exist.");
  const money = can(user.role, "fees.view");
  const enrolments = await col("enrollments").find({ studentId }, { projection: { courseId: 1, batchId: 1, netFee: 1 } }).toArray();
  const courseIds = enrolments.map((e) => e.courseId);
  const [courses, lessons, progress, marks, fees, certificates, quizAttempts, pendingPracticals, openTickets] = await Promise.all([
    col("courses").find({ _id: { $in: courseIds } }, { projection: { title: 1 } }).toArray(),
    col("lessons").aggregate<{ _id: string; n: number }>([{ $match: { courseId: { $in: courseIds }, status: { $ne: "draft" } } }, { $group: { _id: "$courseId", n: { $sum: 1 } } }]).toArray(),
    col("lessonProgress").aggregate<{ _id: string; n: number }>([{ $match: { studentId, completedAt: { $exists: true } } }, { $group: { _id: "$courseId", n: { $sum: 1 } } }]).toArray(),
    col("attendance").aggregate<{ _id: string; total: number; present: number }>([
      { $match: { studentId } },
      { $group: { _id: "$courseId", total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] } } } },
    ]).toArray(),
    money ? col("fees").find({ studentId, ...COUNTED }, { projection: { courseId: 1, amount: 1, refundedAmount: 1 } }).toArray() : null,
    col("certificates").find({ studentId }, { projection: { courseId: 1, certificateNo: 1 } }).toArray(),
    col("quizAttempts").countDocuments({ studentId, status: { $ne: "in_progress" } }),
    col("submissions").countDocuments({ studentId, status: "pending" }),
    col("supportTickets").countDocuments({ studentId, status: { $ne: "resolved" } }),
  ]);
  const title = new Map(courses.map((c) => [c._id, c.title]));
  const total = new Map(lessons.map((l) => [l._id, l.n]));
  const done = new Map(progress.map((p) => [p._id, p.n]));
  const att = new Map(marks.map((m) => [m._id, m.total ? Math.round((m.present / m.total) * 100) : null]));
  const cert = new Map(certificates.map((c) => [c.courseId, c.certificateNo]));
  return {
    student: { _id: s._id, name: s.name, rollNo: s.rollNo, status: s.status, email: s.email ?? "", phone: s.phone ?? "", city: s.city ?? "", joinedAt: s.joinedAt ?? "" },
    courses: enrolments.map((e) => {
      const paid = fees ? fees.filter((f) => f.courseId === e.courseId).reduce((t, f) => t + f.amount - (f.refundedAmount ?? 0), 0) : null;
      return {
        courseId: e.courseId,
        title: title.get(e.courseId) ?? "",
        batchId: e.batchId ?? null,
        lessonsDone: done.get(e.courseId) ?? 0,
        lessonsTotal: total.get(e.courseId) ?? 0,
        attendancePercent: att.get(e.courseId) ?? null,
        netFee: money ? (e.netFee ?? 0) : null,
        paid,
        due: money && paid !== null ? Math.max(0, (e.netFee ?? 0) - paid) : null,
        certificateNo: cert.get(e.courseId) ?? null,
      };
    }),
    quizAttempts,
    pendingPracticals,
    openTickets,
  };
}
