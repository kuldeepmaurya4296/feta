import "server-only";
import type { IndexOptions, Db, IndexSpecification } from "mongodb";
import type { CollectionName } from "./collections";

/**
 * Every index backs a real query (docs/backend/03-database.md §1). Don't add indexes "just in case".
 * Optional unique strings (email, receipt number) use a partial filter `{ $gt: "" }`, so documents without
 * the field, or with "", don't collide with each other.
 */
type IndexDef = { key: IndexSpecification; options?: IndexOptions };

const unique = (field: string, extra: Record<string, 1 | -1> = {}): IndexDef => ({
  key: { [field]: 1, ...extra },
  options: { unique: true, name: `${field}_unique` },
});
const uniqueOptional = (field: string): IndexDef => ({
  key: { [field]: 1 },
  options: { unique: true, name: `${field}_unique_present`, partialFilterExpression: { [field]: { $gt: "" } } },
});
const ttl = (field: string, seconds: number): IndexDef => ({
  key: { [field]: 1 },
  options: { expireAfterSeconds: seconds, name: `${field}_ttl` },
});
const idx = (key: Record<string, 1 | -1>, options?: IndexOptions): IndexDef => ({ key, options });

const DAY = 86_400;

export const INDEXES: Partial<Record<CollectionName, IndexDef[]>> = {
  users: [
    uniqueOptional("email"),
    uniqueOptional("phone"),
    uniqueOptional("googleSub"),
    idx({ studentId: 1 }, { sparse: true }),
    idx({ facultyId: 1 }, { sparse: true }),
    idx({ status: 1, createdAt: 1 }),
  ],
  otpCodes: [idx({ identifier: 1, purpose: 1 }), ttl("expiresAt", 0)],
  sessionGrants: [ttl("expiresAt", 0)],
  students: [
    unique("rollNo"),
    unique("phone"),
    uniqueOptional("email"),
    idx({ status: 1, createdAt: -1 }),
    idx({ nameLower: 1 }),
  ],
  faculty: [idx({ status: 1 })],
  enrollments: [
    { key: { studentId: 1, courseId: 1 }, options: { unique: true, name: "student_course_unique" } },
    idx({ courseId: 1, batchId: 1 }),
    idx({ batchId: 1 }),
  ],
  enquiries: [idx({ status: 1, nextFollowUpOn: 1 }), idx({ createdAt: -1 }), idx({ phone: 1 })],
  privacyRequests: [idx({ status: 1, createdAt: -1 }), idx({ studentId: 1 })],

  courses: [unique("slug"), idx({ published: 1, categoryId: 1 })],
  modules: [idx({ courseId: 1, order: 1 })],
  lessons: [idx({ moduleId: 1, order: 1 }), idx({ courseId: 1 })],
  quizzes: [unique("moduleId")],
  categories: [idx({ order: 1 })],
  levels: [idx({ order: 1 })],
  syllabi: [unique("courseId")],
  batches: [idx({ status: 1, startDate: 1 }), idx({ assignedCourseIds: 1 }), idx({ facultyIds: 1 })],

  lessonProgress: [
    { key: { studentId: 1, lessonId: 1 }, options: { unique: true, name: "student_lesson_unique" } },
    idx({ studentId: 1, courseId: 1 }),
  ],
  bookmarks: [{ key: { studentId: 1, lessonId: 1 }, options: { unique: true, name: "student_lesson_unique" } }],
  lessonNotes: [{ key: { studentId: 1, lessonId: 1 }, options: { unique: true, name: "student_lesson_unique" } }],
  activityDays: [{ key: { studentId: 1, date: 1 }, options: { unique: true, name: "student_date_unique" } }],
  moduleOverrides: [{ key: { studentId: 1, moduleId: 1 }, options: { unique: true, name: "student_module_unique" } }],
  quizAttempts: [
    idx({ studentId: 1, quizId: 1, attemptedAt: -1 }),
    {
      // One open attempt per student and quiz, so racing tabs can't start extra attempts.
      key: { studentId: 1, quizId: 1 },
      options: { unique: true, name: "one_open_attempt", partialFilterExpression: { status: "in_progress" } },
    },
  ],
  submissions: [
    { key: { studentId: 1, lessonId: 1 }, options: { unique: true, name: "student_lesson_unique" } },
    idx({ status: 1, submittedAt: 1 }),
    idx({ batchId: 1, status: 1 }),
  ],
  notificationReads: [{ key: { userId: 1, notificationId: 1 }, options: { unique: true, name: "user_notification_unique" } }],

  attendance: [
    { key: { batchId: 1, date: 1, studentId: 1 }, options: { unique: true, name: "batch_date_student_unique" } },
    idx({ studentId: 1, date: -1 }),
  ],
  liveSessions: [idx({ batchId: 1, startAt: 1 }), idx({ startAt: 1 })],
  liveWatchLogs: [{ key: { sessionId: 1, studentId: 1 }, options: { unique: true, name: "session_student_unique" } }],
  announcements: [idx({ batchId: 1, createdAt: -1 })],
  assessments: [idx({ courseId: 1 })],
  assessmentResults: [{ key: { assessmentId: 1, studentId: 1 }, options: { unique: true, name: "assessment_student_unique" } }],
  certificates: [
    unique("verifyCode"),
    unique("certificateNo"),
    { key: { studentId: 1, courseId: 1 }, options: { unique: true, name: "student_course_unique" } },
  ],
  guestLectures: [idx({ scheduledDate: -1 }), idx({ batchId: 1 })],
  supportTickets: [idx({ status: 1, createdAt: -1 }), idx({ studentId: 1 })],

  fees: [
    uniqueOptional("receiptNo"),
    idx({ studentId: 1, paidAt: -1 }),
    idx({ enrollmentId: 1 }),
    idx({ status: 1, paidAt: -1 }),
    uniqueOptional("razorpayOrderId"),
    uniqueOptional("razorpayPaymentId"),
  ],
  refunds: [idx({ paymentId: 1 }), idx({ createdAt: -1 })],
  coupons: [unique("code")],
  feeReminders: [idx({ studentId: 1, sentAt: -1 })],

  outbox: [idx({ status: 1, nextAttemptAt: 1 }), unique("dedupeKey"), ttl("sentAt", 90 * DAY)],
  activityLog: [idx({ at: -1 }), idx({ entity: 1, at: -1 }), idx({ actorId: 1, at: -1 }), ttl("at", 730 * DAY)],
  authEvents: [idx({ at: -1 }), idx({ userId: 1, at: -1 }), ttl("at", 180 * DAY)],
  rateLimits: [ttl("expiresAt", 0)],
  idempotencyKeys: [ttl("createdAt", DAY)],
  webhookEvents: [ttl("receivedAt", 30 * DAY)],
  uploads: [idx({ status: 1, createdAt: 1 }), idx({ ownerType: 1, ownerId: 1 })],
  dailyStats: [idx({ date: -1 })],
  reels: [idx({ order: 1 })],
  faqs: [idx({ order: 1 })],
  roadmap: [idx({ order: 1 })],
};

/** Creates every index. Safe to run again: existing indexes with the same definition are left alone. */
export async function ensureIndexes(database: Db): Promise<{ collection: string; indexes: number }[]> {
  const existing = new Set((await database.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const out: { collection: string; indexes: number }[] = [];
  for (const [name, defs] of Object.entries(INDEXES)) {
    if (!defs?.length) continue;
    // Creating a collection inside a later transaction fails on older servers, so make them all up front.
    if (!existing.has(name)) await database.createCollection(name);
    for (const def of defs) await database.collection(name).createIndex(def.key, def.options ?? {});
    out.push({ collection: name, indexes: defs.length });
  }
  return out;
}
