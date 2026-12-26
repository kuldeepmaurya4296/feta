/** Which portal a signed-in user sees: staff use the admin panel, students the student panel. */
export type UserRole = "admin" | "student";
/** Account roles. front_desk registers students, handles enquiries and takes centre payments. */
export type StaffRole = "admin" | "front_desk" | "trainer";
export type AccountRole = StaffRole | "student";
export type CourseDeliveryMode = "offline" | "online";
export type CourseProgressionMode = "sequential" | "flexible";
export type LessonStepType = "prequiz" | "video" | "pdf" | "notes" | "practical";

export type StudentStatus = "active" | "completed" | "inquiry" | "dropped";
export type AttendanceStatus = "present" | "absent" | "late";
export type PaymentMode = "UPI" | "Cash" | "Bank Transfer" | "Card" | "Net Banking";
/** How a course is taught. Attendance exists only for "offline" and "live". */
export type CourseFormat = "offline" | "live" | "recorded";
/** Level name; the list is admin-managed (see CourseLevelItem). "All Levels" is a legacy value. */
export type CourseLevel = string;
/** online = student paid on the portal (full due only); centre = recorded by admin at the FETA centre. */
export type PaymentChannel = "online" | "centre";
export type PaymentStatus = "success" | "pending" | "failed";
export type PaymentCategory = "registration" | "installment" | "full_payment" | "course_purchase";
export type MethodologyTag = "theory" | "practical" | "live";
export type UnlockRule = "open" | "quiz_gated" | "completion_gated" | "manual_locked";
export type SubmissionStatus = "pending" | "approved" | "needs_revision";

export interface Batch {
  _id: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  timing: string;
  capacity: number;
  status: "active" | "upcoming" | "completed";
  assignedCourseIds: string[];
  holidays?: string[];
  /** Live batches meet online; offline batches meet at the centre. Defaults to "offline". */
  mode?: "offline" | "live";
  /** Trainers who run this batch (→ Faculty). */
  facultyIds?: string[];
  createdAt: string;
}

export interface Course {
  _id: string;
  slug: string;
  title: string;
  subtitle: string;
  /** → CourseCategory._id (admin-managed). */
  categoryId: string;
  /** offline classroom · live online class · recorded self-paced. */
  format: CourseFormat;
  tags?: string[];
  durationDays?: number;
  progressionMode: CourseProgressionMode;
  duration: string;
  level: CourseLevel;
  price: number;
  offerPrice: number;
  /** 16:9 image, ideally 1280 × 720 (YouTube thumbnail size). */
  thumbnailUrl?: string;
  thumbnailGradient: string;
  badgeText: string;
  /** Trainers who teach this course (→ Faculty). */
  facultyIds?: string[];
  language?: string;
  prerequisites?: string[];
  targetAudience?: string[];
  /** Certificate on completion (default on). */
  certificateEnabled?: boolean;
  /** Show the theory / practical / live split on public and student pages. */
  showSplitOnPage?: boolean;
  isFlagship?: boolean;
  published: boolean;
  highlights: string[];
  methodologySplit: {
    theory: number;
    practical: number;
    live: number;
  };
  createdAt: string;
}

export interface CourseModule {
  _id: string;
  courseId: string;
  order: number;
  title: string;
  description: string;
  dayRange: string;
  unlockRule: UnlockRule;
  createdAt: string;
}

export interface LessonResource {
  label: string;
  url: string;
  type: "pdf" | "template" | "link" | "sheet";
}

export interface LessonPreQuiz {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface Lesson {
  _id: string;
  courseId: string;
  moduleId: string;
  order: number;
  dayNumber: number;
  title: string;
  methodologyTag: MethodologyTag;
  durationMinutes: number;
  videoUrl: string;
  thumbnailUrl?: string;
  pdfUrl?: string;
  pdfTitle?: string;
  content: string; // Markdown-like rich text sections
  practicalPrompt?: string;
  /** Practical is due this many days after the lesson's class day (or after enrolment + day, for recorded courses). */
  practicalDueDays?: number;
  preQuiz?: LessonPreQuiz;
  stepOrder?: LessonStepType[];
  resources: LessonResource[];
  isFreePreview?: boolean;
  /** Draft lessons are hidden from students. Missing = published. */
  status?: "draft" | "published";
  createdAt: string;
}

export interface QuizQuestion {
  _id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Quiz {
  _id: string;
  courseId: string;
  moduleId: string;
  title: string;
  description: string;
  passingScore: number;
  timeLimitMinutes: number;
  maxAttempts?: number;
  questions: QuizQuestion[];
  createdAt: string;
}

export interface QuizAttempt {
  _id: string;
  studentId: string;
  quizId: string;
  moduleId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  attemptedAt: string;
}

export interface Student {
  _id: string;
  rollNo: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  education: string;
  dob?: string;
  gender?: string;
  address?: string;
  currentRole?: string;
  guardianName?: string;
  guardianPhone?: string;
  careerGoal?: string;
  status: StudentStatus;
  joinedAt: string;
  avatarColor: string;
  /** Profile photo; falls back to initials on avatarColor. */
  photoUrl?: string;
  /** ID proof and other admission documents. */
  documents?: StudentDocument[];
  /** DPDP consent given at registration. */
  consent?: StudentConsent;
  /** Private notes by admin / trainers (`by` = the account name). */
  adminNotes?: { _id: string; text: string; by: string; at: string }[];
  createdAt: string;
}

export type IdProofType = "aadhaar" | "pan" | "passport" | "driving_licence" | "voter_id" | "other";

export interface StudentDocument {
  _id: string;
  kind: "id_proof" | "photo" | "other";
  /** Set for ID proofs. */
  idType?: IdProofType;
  label: string;
  url: string;
  fileName: string;
  sizeBytes?: number;
  uploadedAt: string;
  /** Set when staff checked the document. */
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface StudentConsent {
  /** When the student accepted the terms and privacy policy. */
  acceptedAt: string;
  /** Version of the privacy policy they accepted. */
  policyVersion: string;
  /** "self" on the website, "staff" when the centre recorded it at admission. */
  recordedBy: "self" | "staff";
  /** Agreed to course news and offers (optional). */
  marketing?: boolean;
}

/**
 * One row per student and lesson: where they left off, which steps are done and when the lesson was completed.
 * Server collection: lessonProgress (unique on studentId + lessonId).
 */
export interface LessonProgressDoc {
  _id: string;
  studentId: string;
  lessonId: string;
  /** Step the student was last on. */
  step?: LessonStepType;
  watchedPercent: number;
  positionSec?: number;
  completedSteps: LessonStepType[];
  /** Set once every step of the lesson is done. */
  completedAt?: string;
  updatedAt: string;
}

/** Resume point of one lesson (the part of LessonProgressDoc the player needs). */
export interface LessonProgress {
  step?: LessonStepType;
  watchedPercent: number;
  positionSec?: number;
  updatedAt: string;
}

export interface Bookmark {
  _id: string;
  studentId: string;
  lessonId: string;
  createdAt: string;
}

export interface LessonNote {
  _id: string;
  studentId: string;
  lessonId: string;
  text: string;
  updatedAt: string;
}

/** A day the student learned something (drives the streak). Unique on studentId + date. */
export interface ActivityDay {
  _id: string;
  studentId: string;
  /** YYYY-MM-DD in Asia/Kolkata. */
  date: string;
}

/** A notification or alert a user has already seen. Unique on userId + notificationId. */
export interface NotificationRead {
  _id: string;
  /** Account id (students and staff). */
  userId: string;
  notificationId: string;
  readAt: string;
}

/** Admin forced a module open or shut for one student. */
export interface ModuleOverride {
  _id: string;
  studentId: string;
  moduleId: string;
  action: "unlock" | "lock";
  by: string;
  at: string;
}

/**
 * Everything about one student's learning, put together from the collections above.
 * The API can return the same shape from GET /students/:id/progress.
 */
export interface StudentProgress {
  completedLessonIds: string[];
  /** "lessonId:step" keys. */
  completedStepIds: string[];
  lessonProgress: Record<string, LessonProgress>;
  bookmarkedLessonIds: string[];
  lessonNotes: Record<string, { text: string; updatedAt: string }>;
  readNotificationIds: string[];
  activityDates: string[];
  unlockedModuleOverrides: string[];
  lockedModuleOverrides: string[];
}

export interface FeePayment {
  _id: string;
  receiptNo: string;
  studentId: string;
  courseId?: string;
  enrollmentId?: string;
  /** Defaults: category "installment", channel "centre", status "success" (older rows). */
  category?: PaymentCategory;
  channel?: PaymentChannel;
  status?: PaymentStatus;
  amount: number;
  mode: PaymentMode;
  referenceId: string;
  note: string;
  paidAt: string;
  createdAt: string;
}

export interface AttendanceRecord {
  _id: string;
  studentId: string;
  batchId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  courseId?: string;
  /** manual = marked by admin; auto_live = computed from live-class watch time (≥ 50% → present). */
  source?: "manual" | "auto_live";
  watchedPercent?: number;
  liveSessionId?: string;
  dayNumber?: number;
  topicTitle?: string;
  markedBy: string;
  createdAt: string;
}

export interface PracticalSubmission {
  _id: string;
  studentId: string;
  lessonId: string;
  moduleId: string;
  /** Link to the work (Drive, Canva, store listing…). Optional when a file is attached. */
  projectUrl: string;
  /** Files the student uploaded. */
  files?: UploadedFile[];
  notes: string;
  status: SubmissionStatus;
  /** Due date of this practical for this student (YYYY-MM-DD), fixed when first submitted. */
  dueDate?: string;
  /** Submitted after the due date. */
  late?: boolean;
  attempt?: number;
  adminFeedback?: string;
  reviewedAt?: string;
  /** Faculty id or "admin" — who reviewed it. */
  reviewedBy?: string;
  submittedAt: string;
}

export interface Announcement {
  _id: string;
  batchId: string | "all";
  title: string;
  message: string;
  liveLink?: string;
  type: "live_class" | "notice" | "assignment" | "assessment";
  createdAt: string;
}

export interface Enrollment {
  _id: string;
  studentId: string;
  courseId: string;
  /** Batch the student attends for this course (offline and live courses only). */
  batchId?: string;
  enrolledAt: string;
  amountPaid: number;
  couponUsed?: string;
  /** "Pay Later" = seat reserved with ₹0; fee is collected from the batch start. */
  paymentMode: PaymentMode | "Pay Later";
  receiptNo: string;
  /** Offer price at enrolment, coupon/scholarship discount, and what the student owes. */
  courseFee?: number;
  discount?: number;
  netFee?: number;
}

export interface Reel {
  _id: string;
  title: string;
  description: string;
  tag: string;
  duration: string;
  gradient: string;
  thumbnailUrl?: string;
  videoUrl: string;
  order: number;
  published: boolean;
  createdAt: string;
}

export interface HeroConfig {
  badgeText: string;
  headlinePrefix: string;
  headlineHighlight1: string;
  headlineHighlight2: string;
  tagline: string;
  subheadline: string;
  enrollmentBenefitTitle: string;
  enrollmentBenefitText: string;
  highlights: string[];
}

export interface FAQItem {
  _id: string;
  question: string;
  answer: string;
  category: string;
  order: number;
  published: boolean;
  createdAt: string;
}

export interface RoadmapStep {
  _id: string;
  /** Course this step belongs to on the landing roadmap (→ Course). */
  courseId?: string;
  dayRange: string;
  title: string;
  description: string;
  tag: string;
  order: number;
  published: boolean;
  createdAt: string;
}

export interface Assessment {
  _id: string;
  courseId: string;
  moduleId: string;
  dayNumber: number;
  title: string;
  rubricItems: string[];
  passingScore: number;
  createdAt: string;
}

export interface AssessmentResult {
  _id: string;
  assessmentId: string;
  studentId: string;
  score: number;
  passed: boolean;
  remarks: string;
  checkedItems: string[];
  gradedAt: string;
}

export interface GuestLecture {
  _id: string;
  courseId: string;
  batchId: string;
  dayNumber: number;
  title: string;
  speakerName: string;
  speakerRole: string;
  scheduledDate: string;
  attendedStudentIds: string[];
  createdAt: string;
}

export interface SupportTicket {
  _id: string;
  studentId: string;
  courseId: string;
  type: "extended_support" | "doubt";
  /** Set when the doubt was asked from inside a lesson. */
  lessonId?: string;
  topic: string;
  message: string;
  preferredDate?: string;
  status: "open" | "scheduled" | "resolved";
  adminReply?: string;
  createdAt: string;
}
/** How a day counts in the PDF's "X Theory + Y Practical + Z Support" split. */
export type CurriculumDayKind = "theory" | "practical" | "support";

export interface CurriculumDay {
  /** First program day (1-based). */
  day: number;
  /** Last program day when the topic spans several days (e.g. Days 10–15). */
  dayEnd?: number;
  moduleId: string;
  kind: CurriculumDayKind;
  /** Extra tag shown in the UI: Assessment, Project, Guest Lecture, Ceremony… */
  label?: string;
  title: string;
  summary: string;
}

export interface CourseSyllabus {
  courseId: string;
  courseNo: string;
  tagline: string;
  syllabusPdfUrl: string;
  format: string;
  totalDays: number;
  theoryDays: number;
  practicalDays: number;
  supportDays: number;
  outcomes: string[];
  portfolio: { title: string; detail: string }[];
  eligibilityNote: string;
  days: CurriculumDay[];
}

// ---------------------------------------------------------------------------
// Categories, certificates and live classes
// ---------------------------------------------------------------------------
export interface CourseCategory {
  _id: string;
  name: string;
  slug: string;
  description: string;
  /** lucide icon name from CATEGORY_ICONS */
  icon: string;
  /** tint key from CATEGORY_COLORS */
  color: string;
  order: number;
  published: boolean;
  createdAt: string;
}

export interface Certificate {
  _id: string;
  certificateNo: string;
  studentId: string;
  courseId: string;
  enrollmentId?: string;
  issuedAt: string;
  ceremonyDate?: string;
  verifyCode: string;
  grade?: "Distinction" | "Merit" | "Pass";
  createdAt: string;
}

export interface LiveSession {
  _id: string;
  courseId: string;
  batchId: string;
  title: string;
  dayNumber?: number;
  startAt: string; // ISO
  endAt: string; // ISO
  joinUrl: string;
  /** Set when admin ran the ≥ 50% rule and attendance rows were written. */
  finalizedAt?: string;
  createdAt: string;
}

export interface LiveWatchLog {
  _id: string;
  sessionId: string;
  studentId: string;
  joinedAt: string; // ISO
  leftAt?: string; // ISO; open while the student is still watching
}

// ---------------------------------------------------------------------------
// Faculty (trainers) and admin-managed course levels
// ---------------------------------------------------------------------------
export type FacultyStatus = "active" | "on_leave" | "inactive";
export type EmploymentType = "full_time" | "part_time" | "guest";

export interface Faculty {
  _id: string;
  name: string;
  photoUrl?: string;
  avatarColor: string;
  designation: string;
  /** → CourseCategory (same list as courses). */
  categoryIds: string[];
  skills: string[];
  bio: string;
  qualifications: { title: string; institute: string; year?: string }[];
  experienceYears: number;
  languages: string[];
  email: string;
  phone: string;
  city: string;
  linkedinUrl?: string;
  employmentType: EmploymentType;
  status: FacultyStatus;
  joinedAt: string;
  weeklyHours?: number;
  createdAt: string;
}

export interface CourseLevelItem {
  _id: string;
  name: string;
  description: string;
  order: number;
}

/** Message sent from the public Contact page; handled in Admin → Dashboard. */
export interface Enquiry {
  _id: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  status: "new" | "contacted" | "converted" | "closed";
  /** Course the person asked about. */
  courseId?: string;
  /** Follow-up notes by staff. */
  notes?: { _id: string; text: string; by: string; at: string }[];
  /** Next call or message planned (YYYY-MM-DD). */
  nextFollowUpOn?: string;
  /** Set when the enquiry became a student. */
  studentId?: string;
  createdAt: string;
}

/** Discount code accepted at checkout, managed in Admin → Settings → Coupons. */
export interface Coupon {
  _id: string;
  code: string;
  percent: number;
  active: boolean;
  /** Last day the code works (YYYY-MM-DD). */
  expiresOn?: string;
  /** Most enrolments that can use it. */
  usageLimit?: number;
  /** Only these courses; empty = every course. */
  courseIds?: string[];
  createdAt: string;
}

/** Fee reminder sent from Admin → Fees (WhatsApp link). */
export interface FeeReminder {
  _id: string;
  studentId: string;
  courseId: string;
  amount: number;
  sentAt: string;
  /** Sent by the daily fee-reminder job rather than by staff. */
  auto?: boolean;
}

/** Academy-wide details and rules, edited in Website CMS → Academy. */
export interface AcademySettings {
  name: string;
  shortName: string;
  city: string;
  address: string;
  helpline: string;
  email: string;
  /** Minimum attendance % for a certificate (offline and live courses). */
  certificateAttendancePercent: number;
  /** Watch at least this % of a live class to be marked present. */
  livePresentPercent: number;
  /** WhatsApp fee reminder. Placeholders: {name} {amount} {course} {academy}. */
  feeReminderTemplate: string;
  /** Who signs certificates. */
  signatoryName: string;
  signatoryTitle: string;
}

/** Icon keys a landing feature card can use (→ lucide icons in the landing page). */
export type LandingIcon =
  | "attendance"
  | "lock"
  | "book"
  | "fees"
  | "unlock"
  | "award"
  | "users"
  | "video"
  | "chart"
  | "sparkles";

/** Every piece of marketing text on the home page, register page and public navbar (Website CMS → Landing Text). */
export interface LandingContent {
  /** Home page hero: badge, headline, tagline, fee benefit and highlights. */
  hero: HeroConfig;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  /** {count} is replaced by the number of published courses, {academy} by the short name. */
  programsBadge: string;
  programsTitle: string;
  /** Button on offline course cards. */
  offlineCardCta: string;
  reelsBadge: string;
  reelsTitle: string;
  reelsText: string;
  methodology: {
    badge: string;
    title: string;
    pillars: { phase: string; label: string; title: string; text: string; points: string[] }[];
  };
  features: {
    badge: string;
    title: string;
    text: string;
    items: { icon: LandingIcon; title: string; text: string }[];
  };
  roadmapBadge: string;
  roadmapTitle: string;
  roadmapCta: string;
  faqBadge: string;
  faqTitle: string;
  banner: {
    badge: string;
    title: string;
    text: string;
    points: string[];
    primaryCta: string;
    secondaryCta: string;
  };
  footerNote: string;
  navLinks: { label: string; href: string }[];
  /** Register page: offline classroom fee choices. */
  feePlans: {
    payLaterTitle: string;
    payLaterText: string;
    payLaterBadge: string;
    fullText: string;
  };
}

// ---------------------------------------------------------------------------
// Accounts, settings, messages and records kept for the backend
// ---------------------------------------------------------------------------
/** A sign-in account. Students and trainers link to their Student / Faculty record. */
export interface UserAccount {
  _id: string;
  role: AccountRole;
  name: string;
  email: string;
  phone: string;
  studentId?: string;
  facultyId?: string;
  /**
   * Browser demo only: a simple hash of the password so the demo can check it.
   * The server keeps a real hash (bcrypt/argon2) and never sends it to the browser.
   */
  passwordHash?: string;
  status: "active" | "disabled";
  lastLoginAt?: string;
  createdAt: string;
}

/** The signed-in user. On the server this is an httpOnly session cookie. */
export interface Session {
  userId: string;
  role: AccountRole;
  signedInAt: string;
  /** Admins only: true until they enter the code sent to their email after signing in. */
  secondStepPending?: boolean;
}

export type OtpChannel = "sms" | "whatsapp" | "email";
export type MessageChannel = OtpChannel;
export type MessageEvent =
  | "otp"
  | "registration"
  | "fee_receipt"
  | "batch_assigned"
  | "live_reminder"
  | "password_reset"
  | "fee_reminder"
  | "practical_due"
  | "security_alert";

export interface ChannelConfig {
  /** True once the provider (SMTP, WhatsApp API, SMS gateway) is set up on the server. */
  configured: boolean;
  /** Sender shown to students: from-address, WhatsApp number or SMS sender id. */
  sender: string;
}

/** Which providers exist and which events send a message. Messages go out on every configured channel. */
export interface NotificationSettings {
  email: ChannelConfig;
  whatsapp: ChannelConfig;
  sms: ChannelConfig;
  events: Record<MessageEvent, boolean>;
}

/** A message the app sent (or would send). The server's queue writes the same rows. */
export interface OutboxMessage {
  _id: string;
  event: MessageEvent;
  channel: MessageChannel;
  to: string;
  recipientName: string;
  studentId?: string;
  subject?: string;
  body: string;
  /** "queued" only from the server: waiting to go out (retry or the day's email limit). */
  status: "sent" | "failed" | "queued";
  createdAt: string;
}

/** GST on receipts. Off = plain receipts. */
export interface BillingSettings {
  gstEnabled: boolean;
  legalName: string;
  gstin: string;
  /** SAC for commercial training and coaching is 999293. */
  hsnSac: string;
  ratePercent: number;
  /** True: course prices already include GST. False: GST is added on top. */
  pricesIncludeGst: boolean;
  /** Same state as the academy → CGST + SGST; other state → IGST. Students are billed as same-state by default. */
  splitType: "cgst_sgst" | "igst";
}

/** A refund paid back to a student, kept as its own record. */
export interface Refund {
  _id: string;
  refundNo: string;
  paymentId: string;
  studentId: string;
  courseId?: string;
  amount: number;
  mode: PaymentMode;
  reason: string;
  referenceId: string;
  refundedAt: string;
  by: string;
  createdAt: string;
}

export type ActivityEntity =
  | "fee"
  | "refund"
  | "attendance"
  | "certificate"
  | "student"
  | "enrollment"
  | "staff"
  | "settings"
  | "coupon"
  | "course"
  | "batch"
  | "privacy";

/** Who changed what and when (Admin → Activity log). */
export interface ActivityEntry {
  _id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: AccountRole | "system";
  entity: ActivityEntity;
  entityId: string;
  action: string;
  summary: string;
}

/** A student's request to download or delete their data (DPDP Act). */
export interface PrivacyRequest {
  _id: string;
  studentId: string;
  type: "export" | "deletion";
  reason?: string;
  status: "open" | "completed" | "rejected";
  resolution?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  createdAt: string;
}

export interface UploadedFile {
  name: string;
  url: string;
  sizeBytes?: number;
  type?: string;
}
