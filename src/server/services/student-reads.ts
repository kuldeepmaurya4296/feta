import "server-only";
import type { Certificate, Course, FeePayment, Refund, Student, SubmissionStatus } from "@/data/types";
import { practicalDueDate } from "@/data/lookup";
import { DEFAULT_PRACTICAL_DUE_DAYS } from "@/data/options";
import { moduleAccess, quizAccess, type ModuleAccess } from "@/lib/learningRules";
import type { SessionUser } from "../auth/session";
import { col } from "../db/collections";
import { HttpError } from "../http/errors";
import { indiaDate } from "./common";
import { courseView, enrolled, rulesData } from "./learning";
import { feeState } from "./payments";
import { studentOut } from "./people-read";

/**
 * What the student screens read through GraphQL (05-graphql-api.md §3): `me`, `myCourse` and `myFees`.
 * Each takes the student from the session, never from the query. The unlock and quiz rules are the
 * browser's own (`src/lib/learningRules.ts`), and the fee sums are `feeState`, so every screen agrees
 * with REST. No lesson body and no quiz answer is ever part of these.
 */

export const studentOf = (user: SessionUser | null) => {
  if (!user?.studentId) throw new HttpError("forbidden", "This is for students only.");
  return user.studentId;
};

/** Refunds Razorpay refused don't count (as in /me/account). */
const LIVE_REFUNDS = { status: { $ne: "failed" } } as const;

export type CourseSummary = Pick<Course, "_id" | "title" | "slug" | "format" | "thumbnailUrl" | "thumbnailGradient">;
export const COURSE_SUMMARY = { title: 1, slug: 1, format: 1, thumbnailUrl: 1, thumbnailGradient: 1 } as const;

/** One query for every course a request needs (the DataLoader's batch function). */
export async function coursesById(ids: readonly string[]): Promise<(CourseSummary | null)[]> {
  const docs = await col("courses").find({ _id: { $in: [...ids] } }, { projection: COURSE_SUMMARY }).toArray();
  const byId = new Map(docs.map((d) => [d._id, d as CourseSummary]));
  return ids.map((id) => byId.get(id) ?? null);
}

// ---------------------------------------------------------------------------------------------------------
// myFees
// ---------------------------------------------------------------------------------------------------------

export interface CourseFee {
  courseId: string;
  enrollmentId?: string;
  netFee: number;
  paid: number;
  due: number;
  status: "paid" | "partial" | "unpaid";
}

export interface MyFees {
  totalCourseFee: number;
  paid: number;
  due: number;
  courses: CourseFee[];
  /** The student's payments, newest first, without gateway ids. `refunded` is what came back on each. */
  payments: (FeePayment & { refunded: number })[];
  refunds: Omit<Refund, "by">[];
}

const PAYMENT_FIELDS = {
  receiptNo: 1, studentId: 1, courseId: 1, enrollmentId: 1, category: 1, channel: 1, status: 1, amount: 1,
  mode: 1, referenceId: 1, note: 1, paidAt: 1, createdAt: 1, refundedAmount: 1,
} as const;

export async function myFees(user: SessionUser | null): Promise<MyFees> {
  const student = studentOf(user);
  const [enrollments, payments, refunds] = await Promise.all([
    col("enrollments").find({ studentId: student }, { projection: { courseId: 1 } }).toArray(),
    col("fees").find({ studentId: student }, { projection: PAYMENT_FIELDS }).sort({ paidAt: -1 }).limit(500).toArray(),
    col("refunds").find({ studentId: student, ...LIVE_REFUNDS }, { projection: { by: 0, status: 0, razorpayRefundId: 0, failureReason: 0 } }).sort({ refundedAt: -1 }).limit(500).toArray(),
  ]);
  const courseIds = [...new Set(enrollments.map((e) => e.courseId))];
  const courses = await Promise.all(
    courseIds.map(async (courseId): Promise<CourseFee> => {
      const s = await feeState(student, courseId);
      return {
        courseId,
        ...(s.enrollment?._id ? { enrollmentId: s.enrollment._id } : {}),
        netFee: s.netFee,
        paid: s.paid,
        due: s.due,
        // A ₹0 course (free or full scholarship) counts as paid, as on the page.
        status: s.due === 0 ? "paid" : s.paid > 0 ? "partial" : "unpaid",
      };
    })
  );
  return {
    totalCourseFee: courses.reduce((t, c) => t + c.netFee, 0),
    paid: courses.reduce((t, c) => t + c.paid, 0),
    due: courses.reduce((t, c) => t + c.due, 0),
    courses,
    payments: payments.map(({ refundedAmount, ...p }) => ({ ...(p as FeePayment), refunded: refundedAmount ?? 0 })),
    refunds: refunds as Omit<Refund, "by">[],
  };
}

// ---------------------------------------------------------------------------------------------------------
// myCourse
// ---------------------------------------------------------------------------------------------------------

export interface LessonState {
  _id: string;
  title: string;
  order: number;
  dayNumber: number;
  completed: boolean;
  bookmarked: boolean;
  hasPractical: boolean;
}

export interface QuizState {
  questionCount: number;
  passingScore: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  allowed: boolean;
  reason: string;
  blockedBy?: string;
  passed: boolean;
  attemptsUsed: number;
  attemptsLeft: number | null;
  best: number | null;
}

export interface PracticalState {
  lessonId: string;
  status: SubmissionStatus | "not_sent";
  dueDate?: string;
  late: boolean;
}

export interface ModuleState {
  module: { _id: string; title: string; order: number; dayRange: string; unlockRule: string };
  access: ModuleAccess;
  lessons: LessonState[];
  quiz: QuizState | null;
  practicals: PracticalState[];
}

export interface MyCourse {
  courseId: string;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  modules: ModuleState[];
}

export async function myCourse(user: SessionUser | null, courseId: string): Promise<MyCourse> {
  const student = studentOf(user);
  const enrollment = await enrolled(student, courseId);
  const [view, bookmarks, submissions, batch] = await Promise.all([
    courseView(student, courseId),
    col("bookmarks").find({ studentId: student }, { projection: { lessonId: 1 } }).toArray(),
    col("submissions").find({ studentId: student }, { projection: { lessonId: 1, status: 1, dueDate: 1, late: 1 } }).toArray(),
    enrollment.batchId ? col("batches").findOne({ _id: enrollment.batchId }, { projection: { startDate: 1, holidays: 1 } }) : null,
  ]);
  const data = rulesData(view);
  const done = new Set(view.learner.completedLessonIds);
  const saved = new Set(bookmarks.map((b) => b.lessonId));
  const sent = new Map(submissions.map((s) => [s.lessonId, s]));
  const today = indiaDate();
  const published = view.lessons.filter((l) => l.status !== "draft");

  const modules = [...view.modules]
    .sort((a, b) => a.order - b.order)
    .map((m): ModuleState => {
      const lessons = published.filter((l) => l.moduleId === m._id).sort((a, b) => a.order - b.order);
      const q = quizAccess(data, view.learner, m._id);
      return {
        module: { _id: m._id, title: m.title, order: m.order, dayRange: m.dayRange, unlockRule: m.unlockRule },
        access: moduleAccess(data, view.learner, m._id),
        lessons: lessons.map((l) => ({
          _id: l._id,
          title: l.title,
          order: l.order,
          dayNumber: l.dayNumber,
          completed: done.has(l._id),
          bookmarked: saved.has(l._id),
          hasPractical: Boolean(l.practicalPrompt),
        })),
        // Settings and counts only: the questions and answers stay on the server.
        quiz: q.quiz
          ? {
              questionCount: q.quiz.questions.length,
              passingScore: q.quiz.passingScore,
              timeLimitMinutes: q.quiz.timeLimitMinutes,
              maxAttempts: q.quiz.maxAttempts ?? 0,
              allowed: q.allowed,
              reason: q.reason,
              ...(q.blockedBy ? { blockedBy: q.blockedBy } : {}),
              passed: q.passed,
              attemptsUsed: q.attemptsUsed,
              attemptsLeft: q.attemptsLeft,
              best: q.best,
            }
          : null,
        practicals: lessons
          .filter((l) => l.practicalPrompt)
          .map((l) => {
            const s = sent.get(l._id);
            const dueDate = s?.dueDate ?? practicalDueDate(l, DEFAULT_PRACTICAL_DUE_DAYS, batch ?? undefined, enrollment.enrolledAt);
            return {
              lessonId: l._id,
              status: s?.status ?? "not_sent",
              ...(dueDate ? { dueDate } : {}),
              late: s ? Boolean(s.late) : Boolean(dueDate && today > dueDate),
            };
          }),
      };
    });

  const totalLessons = published.length;
  const completedLessons = published.filter((l) => done.has(l._id)).length;
  return {
    courseId,
    completedLessons,
    totalLessons,
    progressPercent: totalLessons ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0,
    modules,
  };
}

// ---------------------------------------------------------------------------------------------------------
// me
// ---------------------------------------------------------------------------------------------------------

export interface MyEnrolment {
  _id: string;
  courseId: string;
  batchId?: string;
  enrolledAt?: string;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
}

export interface Me {
  student: Pick<Student, "_id" | "name" | "rollNo" | "email" | "phone" | "city" | "photoUrl" | "status" | "joinedAt">;
  enrollments: MyEnrolment[];
  feePaid: number;
  feeDue: number;
  certificates: Certificate[];
}

export async function me(user: SessionUser | null): Promise<Me> {
  const student = studentOf(user);
  const [doc, enrollments, certificates] = await Promise.all([
    col("students").findOne({ _id: student }),
    col("enrollments").find({ studentId: student }, { projection: { courseId: 1, batchId: 1, enrolledAt: 1 } }).toArray(),
    col("certificates").find({ studentId: student }).toArray(),
  ]);
  if (!doc) throw new HttpError("not_found", "Your student record was not found. Please contact the FETA front desk.");
  const courseIds = enrollments.map((e) => e.courseId);
  const [lessons, done, fees] = await Promise.all([
    col("lessons").find({ courseId: { $in: courseIds }, status: { $ne: "draft" } }, { projection: { courseId: 1 } }).toArray(),
    col("lessonProgress").find({ studentId: student, completedAt: { $exists: true } }, { projection: { lessonId: 1 } }).toArray(),
    Promise.all(courseIds.map((id) => feeState(student, id))),
  ]);
  const doneIds = new Set(done.map((d) => d.lessonId));
  const s = studentOut(doc);
  return {
    student: { _id: s._id, name: s.name, rollNo: s.rollNo, email: s.email, phone: s.phone, city: s.city, photoUrl: s.photoUrl, status: s.status, joinedAt: s.joinedAt },
    enrollments: enrollments.map((e) => {
      const mine = lessons.filter((l) => l.courseId === e.courseId);
      const completed = mine.filter((l) => doneIds.has(l._id)).length;
      return {
        _id: e._id,
        courseId: e.courseId,
        ...(e.batchId ? { batchId: e.batchId } : {}),
        ...(e.enrolledAt ? { enrolledAt: e.enrolledAt } : {}),
        completedLessons: completed,
        totalLessons: mine.length,
        progressPercent: mine.length ? Math.min(100, Math.round((completed / mine.length) * 100)) : 0,
      };
    }),
    feePaid: fees.reduce((t, f) => t + f.paid, 0),
    feeDue: fees.reduce((t, f) => t + f.due, 0),
    certificates,
  };
}
