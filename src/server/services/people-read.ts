import "server-only";
import type { Coupon, Enrollment, FeePayment, FeeReminder, Refund, Student } from "@/data/types";
import { can } from "@/lib/permissions";
import { fail, ok, type Result } from "@/lib/result";
import type { SessionUser } from "../auth/session";
import { col, type StudentDoc } from "../db/collections";

/**
 * What the browser store needs about students and money (M3), in one request per screen load. Staff get the
 * people they may see; a student gets only their own records. Big files sent with a registration (an ID proof
 * photo) are replaced by a link, so the list stays small.
 */

export interface PeopleSnapshot {
  students: Student[];
  enrollments: Enrollment[];
  fees?: FeePayment[];
  refunds?: Refund[];
  coupons?: (Coupon & { usedCount: number })[];
  feeReminders?: FeeReminder[];
}

const isData = (url?: string) => Boolean(url?.startsWith("data:"));
const fileLink = (studentId: string, which: string) => `/api/v1/students/${studentId}/files/${which}`;

/** The student as the browser keeps it: no search field, and links instead of embedded files. */
export function studentOut(doc: StudentDoc): Student {
  const { nameLower, ...s } = doc;
  void nameLower;
  return {
    ...s,
    ...(isData(s.photoUrl) ? { photoUrl: fileLink(s._id, "photo") } : {}),
    ...(s.documents ? { documents: s.documents.map((d) => (isData(d.url) ? { ...d, url: fileLink(s._id, d._id) } : d)) } : {}),
  };
}

const LIMIT = 5000;
/** Refunds Razorpay refused don't count; the browser has no "failed" refund to show yet. */
const LIVE_REFUNDS = { status: { $ne: "failed" } } as const;

/** GET /admin/people. A trainer sees only students in batches they run, and no money. */
export async function staffPeople(user: SessionUser): Promise<Result<PeopleSnapshot>> {
  let studentFilter: Record<string, unknown> = {};
  let enrolmentFilter: Record<string, unknown> = {};
  if (user.role === "trainer") {
    const batches = await col("batches").find({ facultyIds: user.facultyId ?? "-" }, { projection: { _id: 1 } }).toArray();
    const enrolments = await col("enrollments").find({ batchId: { $in: batches.map((b) => b._id) } }, { projection: { studentId: 1 } }).toArray();
    const ids = [...new Set(enrolments.map((e) => e.studentId))];
    studentFilter = { _id: { $in: ids } };
    enrolmentFilter = { studentId: { $in: ids } };
  }
  const money = can(user.role, "fees.view");
  const [students, enrollments, fees, refunds, coupons, feeReminders] = await Promise.all([
    col("students").find(studentFilter).sort({ createdAt: -1 }).limit(LIMIT).toArray(),
    col("enrollments").find(enrolmentFilter, { projection: { feeVersion: 0 } }).limit(LIMIT * 3).toArray(),
    money ? col("fees").find({}).sort({ createdAt: -1 }).limit(LIMIT * 4).toArray() : null,
    money ? col("refunds").find(LIVE_REFUNDS).limit(LIMIT).toArray() : null,
    can(user.role, "coupons.manage") ? col("coupons").find({}).limit(500).toArray() : null,
    money ? col("feeReminders").find({}).sort({ sentAt: -1 }).limit(LIMIT).toArray() : null,
  ]);
  return ok({
    students: students.map(studentOut),
    enrollments,
    ...(fees ? { fees } : {}),
    ...(refunds ? { refunds } : {}),
    ...(coupons ? { coupons } : {}),
    ...(feeReminders ? { feeReminders } : {}),
  });
}

/** GET /me/account: the signed-in student's own profile, courses, payments and refunds. */
export async function myAccount(user: SessionUser): Promise<Result<PeopleSnapshot>> {
  if (!user.studentId) return fail("forbidden", "This is for students only.");
  const studentId = user.studentId;
  const [student, enrollments, fees, refunds, feeReminders] = await Promise.all([
    col("students").findOne({ _id: studentId }),
    col("enrollments").find({ studentId }, { projection: { feeVersion: 0 } }).toArray(),
    col("fees").find({ studentId }).sort({ createdAt: -1 }).toArray(),
    col("refunds").find({ studentId, ...LIVE_REFUNDS }).toArray(),
    col("feeReminders").find({ studentId }).sort({ sentAt: -1 }).limit(50).toArray(),
  ]);
  if (!student) return fail("not_found", "Your student record wasn't found. Please contact the FETA front desk.");
  return ok({ students: [studentOut(student)], enrollments, fees, refunds, feeReminders });
}

/**
 * GET /students/:id/files/:which: a photo or document that came inline with a registration. The student
 * themselves or staff who may see students; served as a download-safe file (no scripts, no sniffing).
 */
export async function studentFile(user: SessionUser, studentId: string, which: string): Promise<Response | Result<never>> {
  const mine = user.studentId === studentId;
  if (!mine && !can(user.role, "students.view")) return fail("not_found", "File not found.");
  if (!mine && user.role === "trainer") {
    const visible = await staffPeople(user);
    if (!visible.ok || !visible.data.students.some((s) => s._id === studentId)) return fail("not_found", "File not found.");
  }
  const student = await col("students").findOne({ _id: studentId }, { projection: { photoUrl: 1, documents: 1 } });
  const url = which === "photo" ? student?.photoUrl : student?.documents?.find((d) => d._id === which)?.url;
  const m = url ? /^data:([a-z/+.-]+);base64,(.+)$/.exec(url) : null;
  if (!m) return fail("not_found", "File not found.");
  const bytes = Buffer.from(m[2], "base64");
  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": m[1],
      "content-length": String(bytes.length),
      "cache-control": "private, max-age=300",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
      "content-disposition": "inline",
    },
  });
}
