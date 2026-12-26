import "server-only";
import type { Collection, Db, Document } from "mongodb";
import type {
  ActivityDay,
  Announcement,
  Assessment,
  AssessmentResult,
  AttendanceRecord,
  Batch,
  Bookmark,
  Certificate,
  Coupon,
  Course,
  CourseCategory,
  CourseLevelItem,
  CourseModule,
  Enquiry,
  Enrollment,
  FAQItem,
  Faculty,
  FeePayment,
  FeeReminder,
  GuestLecture,
  Lesson,
  LessonNote,
  LessonProgressDoc,
  LiveSession,
  LiveWatchLog,
  ModuleOverride,
  NotificationRead,
  PracticalSubmission,
  PrivacyRequest,
  Quiz,
  QuizAttempt,
  Reel,
  Refund,
  RoadmapStep,
  Student,
  SupportTicket,
} from "@/data/types";
import { db } from "./client";
import type {
  AuthEventDoc,
  CounterDoc,
  DailyStatsDoc,
  IdempotencyKeyDoc,
  JobRunDoc,
  MigrationDoc,
  OtpCodeDoc,
  RateLimitDoc,
  ServerActivityDoc,
  ServerOutboxDoc,
  SessionGrantDoc,
  SettingsDoc,
  SyllabusDoc,
  UploadDoc,
  UserDoc,
  WebhookEventDoc,
} from "./types";

/** Fields the server adds to browser-shaped documents (docs/backend/03-database.md §1). */
export type StudentDoc = Student & { nameLower: string };
export type BatchDoc = Batch & { seatsTaken: number };
export type CouponDoc = Coupon & { usedCount: number };
/** What an online order pays for: a course bought outright, or the fee still due on an enrolment. */
export type OrderKind = "purchase" | "due";
export type FeeDoc = FeePayment & {
  refundedAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  /** Online orders only. */
  orderKind?: OrderKind;
  couponCode?: string;
  /** Razorpay's reason when a payment failed. */
  failureReason?: string;
};
/** `feeVersion` changes with every payment or refund on the enrolment, so two at once conflict and retry. */
export type EnrollmentDoc = Enrollment & { feeVersion?: number };
export type RefundDoc = Refund & {
  /** Centre refunds are "processed" when recorded; online ones when Razorpay confirms. */
  status?: "pending" | "processed" | "failed";
  razorpayRefundId?: string;
  failureReason?: string;
};
/**
 * One document per student per live session (the browser keeps one per visit): `minutes` sums the closed
 * visits, `joinedAt` is when the open visit started (no `leftAt` while watching).
 */
export type LiveWatchDoc = LiveWatchLog & { minutes: number };
export type QuizAttemptDoc = QuizAttempt & {
  status?: "in_progress" | "submitted";
  startedAt?: string;
  deadlineAt?: string;
  answers?: number[];
  /** Sent after the time limit and its grace: graded as unanswered. */
  late?: boolean;
};

/** Every collection name and its document type. Names match the browser store where one exists. */
export interface Collections {
  users: UserDoc;
  otpCodes: OtpCodeDoc;
  sessionGrants: SessionGrantDoc;
  students: StudentDoc;
  faculty: Faculty;
  enrollments: EnrollmentDoc;
  enquiries: Enquiry;
  privacyRequests: PrivacyRequest;
  courses: Course;
  modules: CourseModule;
  lessons: Lesson;
  quizzes: Quiz;
  categories: CourseCategory;
  levels: CourseLevelItem;
  syllabi: SyllabusDoc;
  batches: BatchDoc;
  lessonProgress: LessonProgressDoc;
  bookmarks: Bookmark;
  lessonNotes: LessonNote;
  activityDays: ActivityDay;
  moduleOverrides: ModuleOverride;
  quizAttempts: QuizAttemptDoc;
  submissions: PracticalSubmission;
  notificationReads: NotificationRead;
  attendance: AttendanceRecord;
  liveSessions: LiveSession;
  liveWatchLogs: LiveWatchDoc;
  announcements: Announcement;
  assessments: Assessment;
  assessmentResults: AssessmentResult;
  certificates: Certificate;
  guestLectures: GuestLecture;
  supportTickets: SupportTicket;
  fees: FeeDoc;
  refunds: RefundDoc;
  coupons: CouponDoc;
  feeReminders: FeeReminder;
  counters: CounterDoc;
  outbox: ServerOutboxDoc;
  activityLog: ServerActivityDoc;
  authEvents: AuthEventDoc;
  rateLimits: RateLimitDoc;
  idempotencyKeys: IdempotencyKeyDoc;
  webhookEvents: WebhookEventDoc;
  uploads: UploadDoc;
  jobRuns: JobRunDoc;
  migrations: MigrationDoc;
  dailyStats: DailyStatsDoc;
  settings: SettingsDoc;
  reels: Reel;
  faqs: FAQItem;
  roadmap: RoadmapStep;
}

export type CollectionName = keyof Collections;

/** Typed collection: `col("students").findOne({ _id })`. Pass a Db to use another database (scripts, tests). */
export function col<N extends CollectionName>(name: N, database: Db = db()): Collection<Collections[N] & Document> {
  return database.collection<Collections[N] & Document>(name);
}
