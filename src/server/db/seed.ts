import "server-only";
import type { AnyBulkWriteOperation, Db, Document } from "mongodb";
import {
  courseSyllabi,
  initialAcademy,
  initialAccounts,
  initialActivityDays,
  initialAnnouncements,
  initialAssessmentResults,
  initialAssessments,
  initialAttendance,
  initialBatches,
  initialBillingSettings,
  initialBookmarks,
  initialCategories,
  initialCertificates,
  initialCoupons,
  initialCourses,
  initialEnquiries,
  initialEnrollments,
  initialFaculty,
  initialFaqs,
  initialFeeReminders,
  initialFees,
  initialGuestLectures,
  initialLanding,
  initialLessonNotes,
  initialLessonProgress,
  initialLessons,
  initialLevels,
  initialLiveSessions,
  initialLiveWatchLogs,
  initialModuleOverrides,
  initialModules,
  initialNotificationSettings,
  initialQuizAttempts,
  initialQuizzes,
  initialReels,
  initialRefunds,
  initialRoadmap,
  initialStudents,
  initialSubmissions,
  initialSupportTickets,
  seatsTaken,
} from "@/data";
import { DEMO_PASSWORD } from "@/lib/demoAuth";
import { phoneDigits } from "@/lib/validation";
import { hashPassword } from "../auth/password";
import type { CollectionName } from "./collections";
import { countersFromExisting, raiseCounter, type NumberKind } from "./counters";
import { ensureIndexes } from "./indexes";
import type { SettingsDoc, UserDoc } from "./types";
import type { LiveWatchLog } from "@/data/types";

/**
 * Fills a database from src/data/*, the same data the browser demo starts with, so the API and the
 * browser behave the same on day one. Safe to run again: documents are replaced by _id.
 * Never for Production: it creates demo accounts with the shared demo password.
 */

/** Production database names. Seeding them is refused. */
export const PROTECTED_DB_NAMES = new Set(["feta_lms"]);

export interface SeedOptions {
  /** Drop the whole database first. */
  reset?: boolean;
  /** Password for seed accounts that have one in the demo. */
  demoPassword?: string;
}

export type SeedReport = { collection: string; documents: number }[];

const lowerEmail = (email?: string) => {
  const v = email?.trim().toLowerCase();
  return v ? v : undefined;
};

async function buildUsers(password: string): Promise<UserDoc[]> {
  const users: UserDoc[] = [];
  // One at a time: each scrypt hash takes about 32 MiB.
  for (const a of initialAccounts) {
    const email = lowerEmail(a.email);
    const phone = a.phone ? phoneDigits(a.phone) : undefined;
    users.push({
      _id: a._id,
      role: a.role,
      status: a.status,
      name: a.name,
      ...(email ? { email } : {}),
      emailVerified: false,
      ...(phone ? { phone } : {}),
      phoneVerified: false,
      ...(a.passwordHash ? { passwordHash: await hashPassword(password) } : {}),
      tokenVersion: 0,
      ...(a.studentId ? { studentId: a.studentId } : {}),
      ...(a.facultyId ? { facultyId: a.facultyId } : {}),
      createdAt: new Date(a.createdAt),
      updatedAt: new Date(a.createdAt),
      ...(a.lastLoginAt ? { lastSignInAt: new Date(a.lastLoginAt) } : {}),
    });
  }
  return users;
}

/** Every collection's seed documents, with the fields the server adds (03-database.md §1). */
export async function buildSeed(password = DEMO_PASSWORD): Promise<Partial<Record<CollectionName, Document[]>>> {
  const lessonCourse = new Map(initialLessons.map((l) => [l._id, l.courseId]));
  const enrolmentBatch = new Map(initialEnrollments.map((e) => [`${e.studentId}:${e.courseId}`, e.batchId]));

  const students = initialStudents.map((s) => {
    const email = lowerEmail(s.email);
    return { ...s, email: email ?? "", phone: phoneDigits(s.phone), nameLower: s.name.trim().toLowerCase() };
  });

  const settings: SettingsDoc[] = [
    { _id: "academy", ...initialAcademy },
    { _id: "billing", ...initialBillingSettings },
    { _id: "notifications", ...initialNotificationSettings },
    { _id: "landing", ...initialLanding },
  ];

  return {
    users: await buildUsers(password),
    students,
    faculty: initialFaculty,
    enrollments: initialEnrollments,
    enquiries: initialEnquiries,
    courses: initialCourses,
    modules: initialModules,
    lessons: initialLessons,
    quizzes: initialQuizzes,
    categories: initialCategories,
    levels: initialLevels,
    syllabi: courseSyllabi.map((s) => ({ ...s, _id: s.courseId })),
    batches: initialBatches.map((b) => ({ ...b, seatsTaken: seatsTaken(initialStudents, initialEnrollments, b._id) })),
    lessonProgress: initialLessonProgress.map((p) => ({ ...p, courseId: lessonCourse.get(p.lessonId) ?? "" })),
    bookmarks: initialBookmarks,
    lessonNotes: initialLessonNotes,
    activityDays: initialActivityDays,
    moduleOverrides: initialModuleOverrides,
    quizAttempts: initialQuizAttempts.map((a) => ({ ...a, status: "submitted" })),
    submissions: initialSubmissions.map((s) => {
      const batchId = enrolmentBatch.get(`${s.studentId}:${lessonCourse.get(s.lessonId)}`);
      return batchId ? { ...s, batchId } : s;
    }),
    attendance: initialAttendance,
    liveSessions: initialLiveSessions,
    liveWatchLogs: mergeWatchLogs(initialLiveWatchLogs),
    announcements: initialAnnouncements,
    assessments: initialAssessments,
    assessmentResults: initialAssessmentResults,
    certificates: initialCertificates,
    guestLectures: initialGuestLectures,
    supportTickets: initialSupportTickets,
    fees: initialFees.map((f) => ({ ...f, refundedAmount: initialRefunds.filter((r) => r.paymentId === f._id).reduce((t, r) => t + r.amount, 0) })),
    refunds: initialRefunds,
    coupons: initialCoupons.map((c) => ({
      ...c,
      code: c.code.toUpperCase(),
      usedCount: initialEnrollments.filter((e) => e.couponUsed?.toUpperCase() === c.code.toUpperCase()).length,
    })),
    feeReminders: initialFeeReminders,
    settings,
    reels: initialReels,
    faqs: initialFaqs,
    roadmap: initialRoadmap,
  };
}

/** Folds the browser's one-log-per-visit into one document per student and session (03-database.md). */
export function mergeWatchLogs(logs: LiveWatchLog[]) {
  const groups = new Map<string, LiveWatchLog[]>();
  for (const l of logs) groups.set(`${l.sessionId}:${l.studentId}`, [...(groups.get(`${l.sessionId}:${l.studentId}`) ?? []), l]);
  return [...groups.values()].map((visits) => {
    visits.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
    const closed = visits.filter((v) => v.leftAt);
    const open = visits.find((v) => !v.leftAt);
    const minutes = closed.reduce((t, v) => t + Math.max(0, (Date.parse(v.leftAt!) - Date.parse(v.joinedAt)) / 60_000), 0);
    const last = closed.at(-1);
    return {
      _id: visits[0]._id,
      sessionId: visits[0].sessionId,
      studentId: visits[0].studentId,
      joinedAt: open?.joinedAt ?? visits[0].joinedAt,
      ...(open ? {} : last ? { leftAt: last.leftAt } : {}),
      minutes: Math.round(minutes),
    };
  });
}

/** Counters start after the highest number already in the seed, so new numbers never repeat one. */
async function syncCounters(database: Db) {
  const sources: [NumberKind, (string | undefined)[]][] = [
    ["roll", initialStudents.map((s) => s.rollNo)],
    ["certificate", initialCertificates.map((c) => c.certificateNo)],
    ["receipt", initialFees.map((f) => f.receiptNo)],
    ["transaction", initialFees.map((f) => f.receiptNo)],
    ["refund", initialRefunds.map((r) => r.refundNo)],
  ];
  for (const [kind, values] of sources) {
    for (const [id, value] of countersFromExisting(kind, values)) await raiseCounter(id, value, database);
  }
}

export async function seedDatabase(database: Db, opts: SeedOptions = {}): Promise<SeedReport> {
  if (PROTECTED_DB_NAMES.has(database.databaseName)) {
    throw new Error(`Refusing to seed "${database.databaseName}": it is the production database name.`);
  }
  if (opts.reset) await database.dropDatabase();
  // Indexes first, so duplicate phones, roll numbers or receipt numbers in the seed fail loudly.
  await ensureIndexes(database);

  const seed = await buildSeed(opts.demoPassword);
  const report: SeedReport = [];
  for (const [name, docs] of Object.entries(seed)) {
    if (!docs?.length) continue;
    const ops: AnyBulkWriteOperation<Document>[] = docs.map((doc) => ({
      replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
    }));
    await database.collection(name).bulkWrite(ops, { ordered: false });
    report.push({ collection: name, documents: docs.length });
  }
  await syncCounters(database);
  return report;
}
