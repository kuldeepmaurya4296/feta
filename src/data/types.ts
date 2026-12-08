export type UserRole = "admin" | "student";
export type CourseDeliveryMode = "offline" | "online";
export type CourseProgressionMode = "sequential" | "flexible";
export type LessonStepType = "prequiz" | "video" | "pdf" | "notes" | "practical";

export type StudentStatus = "active" | "completed" | "inquiry" | "dropped";
export type AttendanceStatus = "present" | "absent" | "late";
export type PaymentMode = "UPI" | "Cash" | "Bank Transfer" | "Card";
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
  createdAt: string;
}

export interface Course {
  _id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  deliveryMode: CourseDeliveryMode;
  progressionMode: CourseProgressionMode;
  duration: string;
  level: "Beginner" | "Intermediate" | "All Levels";
  price: number;
  offerPrice: number;
  thumbnailUrl?: string;
  thumbnailGradient: string;
  badgeText: string;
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
  prerequisiteModuleId?: string;
  passingScore: number; // percentage required if quiz_gated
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
  cooldownMinutes?: number;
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
  certificateNo?: string;
  issuedAt?: string;
  ceremonyDate?: string;
  avatarColor: string;
  createdAt: string;
}

export interface FeePayment {
  _id: string;
  receiptNo: string;
  studentId: string;
  courseId?: string;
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
  helpline: string;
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
  topic: string;
  message: string;
  preferredDate?: string;
  status: "open" | "scheduled" | "resolved";
  adminReply?: string;
  createdAt: string;
}
// Official FETA curriculum (static reference data from the course PDFs)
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
  durationLabel: string;
  totalDays: number;
  theoryDays: number;
  practicalDays: number;
  supportDays: number;
  mrp: number;
  offerPrice: number;
  discountPercent: number;
  outcomes: string[];
  portfolio: { title: string; detail: string }[];
  eligibilityNote: string;
  days: CurriculumDay[];
}
