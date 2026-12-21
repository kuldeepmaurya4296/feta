export type UserRole = "admin" | "student";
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
export type PaymentStatus = "success" | "pending" | "failed" | "refunded";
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
  instructor: string;
  capacity: number;
  status: "active" | "upcoming" | "completed";
  assignedCourseIds: string[];
  holidays?: string[];
  /** Live batches meet online; offline batches meet at the centre. Defaults to "offline". */
  mode?: "offline" | "live";
  /** Trainers who run this batch (→ Faculty). `instructor` stays as a display fallback. */
  facultyIds?: string[];
  createdAt: string;
}

export interface Course {
  _id: string;
  slug: string;
  title: string;
  subtitle: string;
  /** Display label kept for older screens; the real grouping is categoryId. */
  category: string;
  /** → CourseCategory._id (admin-managed). */
  categoryId?: string;
  /** offline classroom · live online class · recorded self-paced. Falls back to deliveryMode. */
  format?: CourseFormat;
  tags?: string[];
  durationDays?: number;
  deliveryMode: CourseDeliveryMode;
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
  /** Pass mark of this module's quiz (kept equal to Quiz.passingScore by the store). */
  passingScore: number;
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
  batchId: string;
  status: StudentStatus;
  totalFee: number;
  joinedAt: string;
  completedLessonIds: string[];
  completedStepIds: string[];
  unlockedModuleOverrides: string[]; // Admin force-unlocked modules
  lockedModuleOverrides: string[]; // Admin force-locked modules
  portfolioCompleted?: string[];
  /** Where each recorded lesson was left: lessonId → { step, watchedPercent, updatedAt }. */
  lessonProgress?: Record<string, LessonProgress>;
  /** YYYY-MM-DD days with learning activity (for the streak). */
  activityDates?: string[];
  /** Lessons the student saved for revision (My Library). */
  bookmarkedLessonIds?: string[];
  /** Private notes the student wrote on a lesson: lessonId → note. */
  lessonNotes?: Record<string, { text: string; updatedAt: string }>;
  /** Notification ids the student has already seen (bell in the header). */
  readNotificationIds?: string[];
  avatarColor: string;
  /** Profile photo; falls back to initials on avatarColor. */
  photoUrl?: string;
  /** Private notes by admin / trainers (`by` = "Admin" or a faculty id). */
  adminNotes?: { _id: string; text: string; by: string; at: string }[];
  createdAt: string;
}

export interface LessonProgress {
  step?: LessonStepType;
  watchedPercent: number;
  positionSec?: number;
  updatedAt: string;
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
  projectUrl: string;
  notes: string;
  status: SubmissionStatus;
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
  views: string;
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
  status: "new" | "contacted" | "closed";
  createdAt: string;
}

/** Discount code accepted at checkout. */
export interface Coupon {
  code: string;
  percent: number;
}

/** Fee reminder sent from Admin → Fees (WhatsApp link). */
export interface FeeReminder {
  _id: string;
  studentId: string;
  courseId: string;
  amount: number;
  sentAt: string;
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
  demoQuiz: {
    badge: string;
    title: string;
    question: string;
    options: string[];
    correctIndex: number;
    /** Name of the module the demo "unlocks". */
    moduleName: string;
  };
  portals: {
    label: string;
    studentTitle: string;
    studentPoints: string[];
    studentCta: string;
    adminTitle: string;
    adminPoints: string[];
    adminCta: string;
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
