"use client";

import {
  applyCatalogue,
  applyWebsite,
  upsertRecords,
  type CatalogueMode,
  type CatalogueSnapshot,
  type ServerRecords,
  type WebsiteSnapshot,
} from "@/lib/catalogueSync";
import { applyPeople, upsertPeople, type PeopleMode, type PeopleSnapshot } from "@/lib/peopleSync";
import { applyLearning, upsertLearning, type LearningSnapshot } from "@/lib/learningSync";
import { applyChanges, type ServerChanges } from "@/lib/recordSync";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AcademySettings,
  ActivityDay,
  ActivityEntity,
  ActivityEntry,
  Announcement,
  Assessment,
  AssessmentResult,
  AttendanceRecord,
  AttendanceStatus,
  Batch,
  BillingSettings,
  Bookmark,
  Certificate,
  Coupon,
  Course,
  CourseCategory,
  CourseModule,
  CourseSyllabus,
  CurriculumDay,
  Enquiry,
  Enrollment,
  FAQItem,
  FeePayment,
  GuestLecture,
  LandingContent,
  Lesson,
  LessonNote,
  LessonProgressDoc,
  LiveSession,
  LiveWatchLog,
  PaymentCategory,
  PaymentChannel,
  PaymentMode,
  MessageChannel,
  MessageEvent,
  ModuleOverride,
  NotificationRead,
  NotificationSettings,
  OutboxMessage,
  PracticalSubmission,
  PrivacyRequest,
  Quiz,
  QuizAttempt,
  Reel,
  Refund,
  RoadmapStep,
  Session,
  Student,
  StudentConsent,
  StudentDocument,
  StudentProgress,
  SubmissionStatus,
  SupportTicket,
  UnlockRule,
  UploadedFile,
  UserAccount,
  UserRole,
  buildSyllabusIndex,
  countsAsPaid,
  couponPrice,
  courseSyllabi,
  groupBy,
  indexById,
  liveWatchedPercent,
  nextModule,
  enrolledByDate,
  practicalDueDate,
  refundedAmount,
  studentBatchIds,
  studentsInBatch,
  DEFAULT_PRACTICAL_DUE_DAYS,
  initialAccounts,
  initialActivityDays,
  initialBillingSettings,
  initialBookmarks,
  initialCoupons,
  initialLessonNotes,
  initialLessonProgress,
  initialModuleOverrides,
  initialNotificationSettings,
  requiresAttendance,
  toISODate,
  initialAcademy,
  initialLanding,
  initialAnnouncements,
  initialAssessmentResults,
  initialAssessments,
  initialAttendance,
  initialBatches,
  initialCategories,
  initialCertificates,
  initialCourses,
  initialEnquiries,
  initialEnrollments,
  initialFaqs,
  initialFees,
  initialRefunds,
  initialGuestLectures,
  initialLessons,
  initialLiveSessions,
  initialLiveWatchLogs,
  initialFaculty,
  initialLevels,
  initialFeeReminders,
  Faculty,
  CourseLevelItem,
  FeeReminder,
  initialModules,
  initialQuizAttempts,
  initialQuizzes,
  initialReels,
  initialRoadmap,
  initialStudents,
  initialSubmissions,
  initialSupportTickets,
} from "@/data";
import { moduleAccess, quizAccess, type Learner, type ModuleAccess, type QuizAccess } from "@/lib/learningRules";
import { makeVerifyCode, nextSequence, paymentReference, shortRef, timeId } from "@/lib/ids";
import { buildMessages, type MessageContent, type Recipient } from "@/lib/messaging";
import { formatINR } from "@/lib/utils";
import { API_ONLY } from "@/lib/demo";
import { createAuthActions, type AuthActions, type OtpStore } from "./slices/auth";
import { createLearningActions, type LearningActions } from "./slices/learning";
import { createAdminActions, type AdminActions } from "./slices/admin";
import type { Actor, SliceContext } from "./slices/types";
import { SITE_HOST } from "@/lib/site";

/** Student fields admin can edit. */
type StudentPatch = Partial<
  Pick<
    Student,
    "name" | "phone" | "email" | "city" | "education" | "status" | "photoUrl" | "address" | "dob" | "gender" | "currentRole" | "guardianName" | "guardianPhone" | "careerGoal"
  >
>;

export interface LMSState {
  /** Signed-in user; null when signed out. On the server this is a session cookie. */
  session: Session | null;
  accounts: UserAccount[];
  batches: Batch[];
  courses: Course[];
  modules: CourseModule[];
  lessons: Lesson[];
  quizzes: Quiz[];
  students: Student[];
  fees: FeePayment[];
  attendance: AttendanceRecord[];
  submissions: PracticalSubmission[];
  announcements: Announcement[];
  enrollments: Enrollment[];
  quizAttempts: QuizAttempt[];
  assessments: Assessment[];
  assessmentResults: AssessmentResult[];
  guestLectures: GuestLecture[];
  supportTickets: SupportTicket[];
  /** Messages from the public Contact page. */
  enquiries: Enquiry[];
  syllabi: CourseSyllabus[];
  categories: CourseCategory[];
  certificates: Certificate[];
  liveSessions: LiveSession[];
  liveWatchLogs: LiveWatchLog[];
  faculty: Faculty[];
  levels: CourseLevelItem[];
  feeReminders: FeeReminder[];
  lessonProgress: LessonProgressDoc[];
  bookmarks: Bookmark[];
  lessonNotes: LessonNote[];
  activityDays: ActivityDay[];
  notificationReads: NotificationRead[];
  moduleOverrides: ModuleOverride[];
  coupons: Coupon[];
  refunds: Refund[];
  activityLog: ActivityEntry[];
  outbox: OutboxMessage[];
  privacyRequests: PrivacyRequest[];
  notificationSettings: NotificationSettings;
  billing: BillingSettings;
  reels: Reel[];
  faqs: FAQItem[];
  roadmap: RoadmapStep[];
  academy: AcademySettings;
  landing: LandingContent;
}

const STORAGE_KEY = "feta_lms_state_v17";
const SEED_HASH_KEY = `${STORAGE_KEY}_seed_hash`;

function computeSeedHash(payload: unknown): string {
  const str = JSON.stringify(payload);
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

const defaultState: LMSState = {
  session: null,
  accounts: initialAccounts,
  batches: initialBatches,
  courses: initialCourses,
  modules: initialModules,
  lessons: initialLessons,
  quizzes: initialQuizzes,
  students: initialStudents,
  fees: initialFees,
  attendance: initialAttendance,
  submissions: initialSubmissions,
  announcements: initialAnnouncements,
  enrollments: initialEnrollments,
  quizAttempts: initialQuizAttempts,
  assessments: initialAssessments,
  assessmentResults: initialAssessmentResults,
  guestLectures: initialGuestLectures,
  supportTickets: initialSupportTickets,
  enquiries: initialEnquiries,
  syllabi: courseSyllabi,
  categories: initialCategories,
  certificates: initialCertificates,
  liveSessions: initialLiveSessions,
  liveWatchLogs: initialLiveWatchLogs,
  faculty: initialFaculty,
  levels: initialLevels,
  feeReminders: initialFeeReminders,
  lessonProgress: initialLessonProgress,
  bookmarks: initialBookmarks,
  lessonNotes: initialLessonNotes,
  activityDays: initialActivityDays,
  notificationReads: [],
  moduleOverrides: initialModuleOverrides,
  coupons: initialCoupons,
  refunds: initialRefunds,
  activityLog: [],
  outbox: [],
  privacyRequests: [],
  notificationSettings: initialNotificationSettings,
  billing: initialBillingSettings,
  reels: initialReels,
  faqs: initialFaqs,
  roadmap: initialRoadmap,
  academy: initialAcademy,
  landing: initialLanding,
};

/** Changes whenever src/data/* changes, so browsers drop saved state built on the old seed. */
const CURRENT_SEED_HASH = computeSeedHash(defaultState);

/**
 * Saved or imported data on top of `base`. Anything missing or of the wrong type keeps the base value,
 * so an old or damaged save can never crash a page.
 */
/**
 * What the browser may keep between visits in API-only mode: the public catalogue and website, nothing about a
 * person (no session, students, fees, attendance, staff or logs). The server is the record; this only makes the
 * public pages fast on the next visit.
 */
const PUBLIC_KEYS = ["courses", "modules", "categories", "levels", "syllabi", "reels", "faqs", "roadmap", "academy", "landing"] as const satisfies readonly (keyof LMSState)[];
function publicPart(state: LMSState): Partial<LMSState> {
  return Object.fromEntries(PUBLIC_KEYS.map((k) => [k, state[k]]));
}

function normalizeState(raw: unknown, base: LMSState): LMSState {
  const saved = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...base };
  for (const key of Object.keys(defaultState) as (keyof LMSState)[]) {
    const fallback = base[key];
    const value = saved[key];
    if (Array.isArray(fallback)) {
      if (Array.isArray(value)) next[key] = value;
    } else if (fallback && typeof fallback === "object") {
      if (value && typeof value === "object" && !Array.isArray(value)) next[key] = { ...fallback, ...value };
    } else if (typeof value === typeof fallback) {
      next[key] = value;
    }
  }
  const savedSession = saved.session as Session | null | undefined;
  next.session = savedSession && typeof savedSession === "object" && typeof savedSession.userId === "string" ? savedSession : null;
  const state = next as unknown as LMSState;
  return {
    ...state,
    courses: state.courses.map((c) => ({
      ...c,
      format: c.format || "offline",
      categoryId: c.categoryId || "",
      progressionMode: c.progressionMode || "sequential",
    })),
  };
}

/** Stand-in when every student has been deleted, so student pages render empty instead of crashing. */
const NO_STUDENT: Student = {
  _id: "",
  rollNo: "",
  name: "No student",
  email: "",
  phone: "",
  city: "",
  education: "",
  status: "inquiry",
  joinedAt: "",
  avatarColor: "bg-slate-500",
  createdAt: "",
};

interface RegisterStudentInput {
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
  photoUrl?: string;
  /** Batch for the course (offline/live); "" when none picked yet. */
  batchId: string;
  courseId?: string;
  totalFee: number;
  initialPayment: number;
  paymentMode: PaymentMode;
  /** "online" from /register (default), "centre" when admin adds the student. */
  channel?: PaymentChannel;
  consent?: StudentConsent;
  idProof?: Omit<StudentDocument, "_id" | "uploadedAt">;
}

interface CourseFeeSummary {
  courseId: string;
  enrollmentId?: string;
  netFee: number;
  paid: number;
  due: number;
  status: "paid" | "partial" | "unpaid";
  payments: FeePayment[];
}

export interface CertificateStatus {
  courseId?: string;
  /** False when the course is set to give no certificate. */
  offered: boolean;
  checks: CertificateCheck[];
  eligible: boolean;
  metCount: number;
  certificate?: Certificate;
}

interface AddFeePaymentInput {
  studentId: string;
  amount: number;
  mode: PaymentMode;
  referenceId: string;
  note: string;
  courseId?: string;
  enrollmentId?: string;
  category?: PaymentCategory;
  channel?: PaymentChannel;
  status?: FeePayment["status"];
}

export interface LMSContextValue extends LMSState, AuthActions, LearningActions, AdminActions {
  hydrated: boolean;
  /** Takes in the catalogue from the API (NEXT_PUBLIC_API_CATALOGUE=true). See src/lib/catalogueSync.ts. */
  applyServerCatalogue: (snap: CatalogueSnapshot, mode: CatalogueMode) => void;
  /** Takes in website content from the API. */
  applyServerWebsite: (snap: WebsiteSnapshot) => void;
  /** Puts records the API just saved into the store. */
  applyServerRecords: (recs: ServerRecords) => void;
  /** Takes in students, enrolments and money from the API (NEXT_PUBLIC_API_PAYMENTS=true). See src/lib/peopleSync.ts. */
  applyServerPeople: (snap: PeopleSnapshot, mode: PeopleMode) => void;
  /** Puts students, enrolments, payments or refunds the API just saved into the store. */
  upsertServerPeople: (recs: Partial<PeopleSnapshot> & { removeFeeIds?: string[] }) => void;
  /** The signed-in student's learning records from the API (M4). */
  applyServerLearning: (snap: LearningSnapshot, studentId: string, userId: string) => void;
  upsertServerLearning: (recs: Parameters<typeof upsertLearning>[1]) => void;
  /** Classroom and admin records from the API (M5+): snapshots, saves and removals. */
  applyServerChanges: (changes: ServerChanges) => void;
  /** "admin" for every staff role, "student", or "guest" when signed out. */
  role: UserRole | "guest";
  /** The signed-in account, if any. */
  currentUser?: UserAccount;
  /** An admin who signed in but hasn't entered the emailed code yet. Admin pages and services stay closed. */
  secondStepPending: boolean;
  /** The signed-in student (a blank stand-in for staff and guests). */
  activeStudent: Student;
  /** The signed-in student's progress. */
  activeProgress: StudentProgress;
  getStudentProgress: (studentId: string) => StudentProgress;
  /** Batch a student attends for a course, or for any course when none is given. */
  getStudentBatch: (studentId: string, courseId?: string) => Batch | undefined;
  getStudentBatchIds: (studentId: string) => string[];
  getBatchStudents: (batchId: string, activeOnly?: boolean) => Student[];
  getStudentRefunds: (studentId: string) => Refund[];
  /** When the student's practical for a lesson is due (YYYY-MM-DD). */
  getPracticalDueDate: (studentId: string, lessonId: string) => string | undefined;
  registerStudent: (input: RegisterStudentInput) => { student: Student; receiptNo?: string };
  setAttendanceStatus: (
    studentId: string,
    batchId: string,
    date: string,
    status: AttendanceStatus,
    meta?: { dayNumber?: number; topicTitle?: string }
  ) => void;
  markAllPresent: (
    batchId: string,
    date: string,
    meta?: { dayNumber?: number; topicTitle?: string }
  ) => void;
  addFeePayment: (input: AddFeePaymentInput) => FeePayment;
  /** Student self-pay: always the full due for one course. simulateFailure is for the demo gateway. */
  payFullOnline: (input: {
    studentId: string;
    courseId: string;
    mode: PaymentMode;
    simulateFailure?: boolean;
  }) => FeePayment | null;
  addCategory: (input: Omit<CourseCategory, "_id" | "createdAt" | "slug" | "order"> & { order?: number }) => CourseCategory;
  updateCategory: (categoryId: string, patch: Partial<Omit<CourseCategory, "_id" | "createdAt">>) => void;
  deleteCategory: (categoryId: string, reassignToId: string) => void;
  moveCategory: (categoryId: string, direction: "up" | "down") => void;
  /** The faculty member the admin panel is viewing as, or undefined for FETA Admin. */
  activeFaculty?: Faculty;
  addFaculty: (input: Omit<Faculty, "_id" | "createdAt">) => Faculty;
  updateFaculty: (facultyId: string, patch: Partial<Omit<Faculty, "_id" | "createdAt">>) => void;
  /** Courses and batches move to reassignToId (or just drop this faculty when empty). */
  deleteFaculty: (facultyId: string, reassignToId?: string) => void;
  /** Sets which courses / batches a faculty member teaches (from the faculty side). */
  setFacultyAssignments: (facultyId: string, courseIds: string[], batchIds: string[]) => void;
  getFacultyCourses: (facultyId: string) => Course[];
  getFacultyBatches: (facultyId: string) => Batch[];
  addLevel: (input: { name: string; description: string }) => CourseLevelItem;
  updateLevel: (levelId: string, patch: Partial<Omit<CourseLevelItem, "_id">>) => void;
  deleteLevel: (levelId: string, reassignToId: string) => void;
  moveLevel: (levelId: string, direction: "up" | "down") => void;
  logFeeReminder: (input: { studentId: string; courseId: string; amount: number }) => void;
  /** Private admin / trainer note on a student (Student 360 → Activity). */
  addStudentNote: (studentId: string, text: string) => void;
  /** Warning flags for Student 360 / lists: low attendance, fee overdue, inactive, practical needs changes. */
  getStudentRiskFlags: (studentId: string) => { key: string; label: string }[];
  joinLiveSession: (sessionId: string, studentId: string) => void;
  leaveLiveSession: (sessionId: string, studentId: string) => void;
  finalizeLiveSession: (sessionId: string) => { present: number; absent: number };
  addLiveSession: (input: Omit<LiveSession, "_id" | "createdAt" | "finalizedAt">) => LiveSession;
  updateLiveSession: (sessionId: string, patch: Partial<Omit<LiveSession, "_id" | "createdAt">>) => void;
  /** Removes the class, its watch logs and any attendance it wrote. */
  deleteLiveSession: (sessionId: string) => void;
  /** Live syllabus lookups (admin edits apply everywhere). */
  getSyllabus: (courseId: string) => CourseSyllabus | undefined;
  getCurriculumDay: (courseId: string, day: number) => CurriculumDay | undefined;
  getModuleCurriculum: (moduleId: string) => CurriculumDay[];
  /** Creates the course's syllabus when it has none. totalDays follows the course length. */
  updateSyllabus: (courseId: string, patch: Partial<Omit<CourseSyllabus, "courseId" | "days" | "totalDays">>) => void;
  /** Adds a day-plan topic, or replaces the one that started on replaceDay. */
  saveCurriculumDay: (courseId: string, entry: CurriculumDay, replaceDay?: number) => void;
  deleteCurriculumDay: (courseId: string, day: number) => void;
  addAssessment: (input: Omit<Assessment, "_id" | "createdAt">) => Assessment;
  updateAssessment: (assessmentId: string, patch: Partial<Omit<Assessment, "_id" | "createdAt">>) => void;
  /** Also removes its grades. */
  deleteAssessment: (assessmentId: string) => void;
  updateAnnouncement: (annId: string, patch: Partial<Omit<Announcement, "_id" | "createdAt">>) => void;
  updateGuestLecture: (lectureId: string, patch: Partial<Omit<GuestLecture, "_id" | "createdAt" | "attendedStudentIds">>) => void;
  updateFeePayment: (
    feeId: string,
    patch: Partial<Pick<FeePayment, "amount" | "mode" | "referenceId" | "note" | "paidAt" | "status">>
  ) => void;
  updateCertificate: (certId: string, patch: Partial<Pick<Certificate, "grade" | "ceremonyDate">>) => void;
  revokeCertificate: (certId: string) => void;
  /** Admin adds an existing student to another course; fees are then collected from Fees. */
  enrollStudent: (studentId: string, courseId: string, netFee: number) => Enrollment | null;
  updateAcademy: (patch: Partial<AcademySettings>) => void;
  updateLanding: (patch: Partial<LandingContent>) => void;
  addCourse: (input: Omit<Course, "_id" | "createdAt" | "slug">) => Course;
  updateCourse: (courseId: string, patch: Partial<Omit<Course, "_id" | "createdAt">>) => void;
  deleteCourse: (courseId: string) => void;
  toggleCoursePublish: (courseId: string) => void;
  addBatch: (input: Omit<Batch, "_id" | "createdAt" | "assignedCourseIds"> & { assignedCourseIds?: string[] }) => Batch;
  updateBatch: (batchId: string, patch: Partial<Omit<Batch, "_id" | "createdAt">>) => void;
  deleteBatch: (batchId: string) => void;
  addModule: (input: Omit<CourseModule, "_id" | "createdAt">) => CourseModule;
  updateModule: (moduleId: string, patch: Partial<Omit<CourseModule, "_id" | "createdAt">>) => void;
  deleteModule: (moduleId: string) => void;
  addQuizQuestion: (input: {
    courseId: string;
    moduleId: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }) => void;
  updateQuizQuestion: (
    quizId: string,
    questionId: string,
    patch: { question: string; options: string[]; correctIndex: number; explanation: string }
  ) => void;
  deleteQuizQuestion: (quizId: string, questionId: string) => void;
  updateQuizSettings: (
    quizId: string,
    patch: Partial<Pick<Quiz, "title" | "description" | "passingScore" | "timeLimitMinutes" | "maxAttempts">>
  ) => void;
  addLesson: (input: Omit<Lesson, "_id" | "createdAt">) => Lesson;
  updateLesson: (lessonId: string, patch: Partial<Omit<Lesson, "_id" | "createdAt">>) => void;
  deleteLesson: (lessonId: string) => void;
  updateStudent: (studentId: string, patch: StudentPatch) => void;
  deleteStudent: (studentId: string) => void;
  updateModuleRule: (moduleId: string, unlockRule: UnlockRule) => void;
  isModuleUnlockedForStudent: (moduleId: string, studentId: string) => ModuleAccess;
  /** One answer for every page: may this student take the module quiz now, and if not, why. */
  getQuizAccess: (studentId: string, moduleId: string) => QuizAccess;
  /** Clears a student's attempts at one quiz so they can try again. */
  resetQuizAttempts: (studentId: string, quizId: string) => void;
  submitQuizAttempt: (
    studentId: string,
    quizId: string,
    answers: number[]
  ) => {
    /** null when the quiz can't be taken now (locked or no attempts left). */
    attempt: QuizAttempt | null;
    unlockedNextModule?: CourseModule;
  };
  submitPractical: (input: {
    studentId: string;
    lessonId: string;
    moduleId: string;
    projectUrl: string;
    notes: string;
    files?: UploadedFile[];
  }) => PracticalSubmission;
  reviewSubmission: (
    submissionId: string,
    status: SubmissionStatus,
    feedback: string
  ) => void;
  resubmitPractical: (
    submissionId: string,
    projectUrl: string,
    notes: string,
    files?: UploadedFile[]
  ) => void;
  updateBatchHolidays: (batchId: string, holidays: string[]) => void;
  updateStudentProfile: (
    studentId: string,
    patch: Partial<
      Pick<
        Student,
        "phone" | "city" | "education" | "currentRole" | "careerGoal" | "address" | "dob" | "gender" | "guardianName" | "guardianPhone" | "photoUrl"
      >
    >
  ) => void;
  issueCertificate: (studentId: string, courseId?: string, ceremonyDate?: string) => string;
  gradeAssessment: (input: {
    assessmentId: string;
    studentId: string;
    score: number;
    passed: boolean;
    remarks: string;
    checkedItems: string[];
  }) => AssessmentResult;
  addGuestLecture: (input: Omit<GuestLecture, "_id" | "createdAt" | "attendedStudentIds">) => GuestLecture;
  toggleGuestLectureAttendance: (lectureId: string, studentId: string) => void;
  deleteGuestLecture: (lectureId: string) => void;
  createSupportTicket: (input: Omit<SupportTicket, "_id" | "createdAt" | "status">) => SupportTicket;
  updateSupportTicket: (
    ticketId: string,
    patch: Partial<Pick<SupportTicket, "status" | "adminReply" | "preferredDate">>
  ) => void;
  addEnquiry: (input: Omit<Enquiry, "_id" | "createdAt" | "status">) => Enquiry;
  updateEnquiry: (enquiryId: string, status: Enquiry["status"]) => void;
  deleteEnquiry: (enquiryId: string) => void;
  purchaseCourse: (input: {
    studentId: string;
    courseId: string;
    amount: number;
    paymentMode: PaymentMode;
    couponUsed?: string;
  }) => { enrollment: Enrollment; payment: FeePayment | null };
  addAnnouncement: (input: Omit<Announcement, "_id" | "createdAt">) => Announcement;
  addReel: (input: Omit<Reel, "_id" | "createdAt">) => Reel;
  updateReel: (reelId: string, patch: Partial<Omit<Reel, "_id" | "createdAt">>) => void;
  deleteReel: (reelId: string) => void;
  toggleReelPublish: (reelId: string) => void;
  addFaq: (input: Omit<FAQItem, "_id" | "createdAt">) => FAQItem;
  updateFaq: (faqId: string, patch: Partial<Omit<FAQItem, "_id" | "createdAt">>) => void;
  deleteFaq: (faqId: string) => void;
  addRoadmapStep: (input: Omit<RoadmapStep, "_id" | "createdAt">) => RoadmapStep;
  updateRoadmapStep: (stepId: string, patch: Partial<Omit<RoadmapStep, "_id" | "createdAt">>) => void;
  deleteRoadmapStep: (stepId: string) => void;
  deleteAnnouncement: (annId: string) => void;
  deleteFeePayment: (feeId: string) => void;
  /** null when no class has been marked yet (shown as "—", not 100%). Scoped to one course when given. */
  getStudentAttendanceRate: (studentId: string, courseId?: string) => number | null;
  getCertificateStatus: (studentId: string, courseId?: string) => CertificateStatus;
  getStudentCertificates: (studentId: string) => Certificate[];
  getCourseFeeSummary: (studentId: string, courseId: string) => CourseFeeSummary;
  /** True when any of the student's courses is offline or live (attendance is tracked). */
  studentHasAttendance: (studentId: string) => boolean;
  getStudentCourseIds: (studentId: string) => string[];
  isStudentEnrolledInCourse: (studentId: string, courseId: string) => boolean;
  getCourseProgress: (studentId: string, courseId: string) => {
    completedLessons: number;
    totalLessons: number;
    percentage: number;
  };
  getStudentFeeSummary: (studentId: string) => {
    totalCourseFee: number;
    paidFee: number;
    pendingDue: number;
  };
  exportStateJson: () => string;
  importStateJson: (raw: string) => { ok: boolean; error?: string };
  resetDemoData: () => void;
}

const LMSContext = createContext<LMSContextValue | null>(null);

/** One-time codes waiting to be typed in (per browser tab). The server keeps these with a short expiry. */
const pendingOtps: OtpStore = new Map();

const isPublished = (l: Lesson) => l.status !== "draft";
const daysSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 86_400_000;

const slugify = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Slug that no other item uses: "canva", "canva-2", … */
function uniqueSlug(text: string, taken: string[], fallback: string) {
  const base = slugify(text) || fallback;
  let slug = base;
  for (let n = 2; taken.includes(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

/** Removes deleted lessons and modules from every student's progress, bookmarks, notes and overrides. */
function forgetContent(prev: LMSState, lessonIds: Set<string>, moduleIds: Set<string> = new Set()): Partial<LMSState> {
  return {
    lessonProgress: prev.lessonProgress.filter((p) => !lessonIds.has(p.lessonId)),
    bookmarks: prev.bookmarks.filter((b) => !lessonIds.has(b.lessonId)),
    lessonNotes: prev.lessonNotes.filter((n) => !lessonIds.has(n.lessonId)),
    moduleOverrides: prev.moduleOverrides.filter((o) => !moduleIds.has(o.moduleId)),
  };
}

const EMPTY_PROGRESS: StudentProgress = {
  completedLessonIds: [],
  completedStepIds: [],
  lessonProgress: {},
  bookmarkedLessonIds: [],
  lessonNotes: {},
  readNotificationIds: [],
  activityDates: [],
  unlockedModuleOverrides: [],
  lockedModuleOverrides: [],
};

/** Course an attendance mark belongs to: the classroom/live course the student takes in this batch. */
function attendanceCourseId(st: LMSState, studentId: string, batchId: string): string | undefined {
  const assigned = st.batches.find((b) => b._id === batchId)?.assignedCourseIds ?? [];
  return (
    assigned.find((id) => {
      const course = st.courses.find((c) => c._id === id);
      return (
        course &&
        requiresAttendance(course) &&
        st.enrollments.some((e) => e.studentId === studentId && e.courseId === id)
      );
    }) ?? assigned[0]
  );
}

/** Blank syllabus for a new course; admins fill it in from Courses → Syllabus. */
function emptySyllabus(courseId: string, totalDays: number, tagline: string): CourseSyllabus {
  return {
    courseId,
    courseNo: "",
    tagline,
    syllabusPdfUrl: "",
    format: "",
    totalDays,
    theoryDays: 0,
    practicalDays: 0,
    supportDays: 0,
    outcomes: [],
    portfolio: [],
    eligibilityNote: "",
    days: [],
  };
}

export interface CertificateCheck {
  key: "attendance" | "quizzes" | "practicals" | "fees";
  label: string;
  met: boolean;
  detail: string;
}

export function LMSProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LMSState>(defaultState);
  const [hydrated, setHydrated] = useState(false);
  // Live syllabus lookups: admin edits to the day plan apply everywhere.
  const syllabusIndex = useMemo(() => buildSyllabusIndex(state.syllabi), [state.syllabi]);

  // True while applying a change that another tab already saved, so it isn't written back.
  const fromOtherTab = useRef(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        if (localStorage.getItem(SEED_HASH_KEY) !== CURRENT_SEED_HASH) {
          // src/data/* changed: refresh browser state from centralized data folder automatically.
          localStorage.removeItem(STORAGE_KEY);
          localStorage.setItem(SEED_HASH_KEY, CURRENT_SEED_HASH);
          setState(defaultState);
          return;
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        // API-only: a copy saved before (with personal records) is read for its public part only.
        if (raw) setState(normalizeState(API_ONLY ? publicPart(JSON.parse(raw) as LMSState) : JSON.parse(raw), defaultState));
      } catch {
        // ignore storage errors
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep open tabs in step (e.g. admin in one, student in another). Who each tab is viewing as stays its own.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      // A tab still running older seed data must not mix its state into this one.
      if (localStorage.getItem(SEED_HASH_KEY) !== CURRENT_SEED_HASH) return;
      try {
        const saved = JSON.parse(e.newValue);
        fromOtherTab.current = true;
        // The session is shared like a cookie: signing out in one tab signs out every tab.
        setState(normalizeState(saved, defaultState));
      } catch {
        // ignore a half-written value
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (fromOtherTab.current) {
      fromOtherTab.current = false;
      return;
    }
    try {
      localStorage.setItem(SEED_HASH_KEY, CURRENT_SEED_HASH);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(API_ONLY ? publicPart(state) : state));
    } catch (err) {
      if (err instanceof DOMException && err.name === "QuotaExceededError") {
        toast.error("Browser storage is full — recent changes may not persist.");
      }
    }
  }, [state, hydrated]);

  const studentById = useMemo(() => indexById(state.students), [state.students]);
  const batchById = useMemo(() => indexById(state.batches), [state.batches]);

  // A switched-off account loses its session at once.
  const currentUser = state.session
    ? state.accounts.find((a) => a._id === state.session?.userId && a.status === "active")
    : undefined;
  const secondStepPending = Boolean(currentUser?.role === "admin" && state.session?.secondStepPending);
  const activeStudent =
    (currentUser?.studentId && state.students.find((s) => s._id === currentUser.studentId)) || NO_STUDENT;
  const actor: Actor = currentUser
    ? { id: currentUser._id, name: currentUser.name, role: currentUser.role }
    : { id: "system", name: "System", role: "system" };

  const log = (entity: ActivityEntity, entityId: string, action: string, summary: string) => {
    const entry: ActivityEntry = {
      _id: timeId("act"),
      at: new Date().toISOString(),
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      entity,
      entityId,
      action,
      summary,
    };
    setState((prev) => ({ ...prev, activityLog: [entry, ...prev.activityLog].slice(0, 3000) }));
  };

  const send = (event: MessageEvent, to: Recipient, content: MessageContent, only?: MessageChannel) => {
    const rows = buildMessages(state.notificationSettings, event, to, content, only);
    if (rows.length) setState((prev) => ({ ...prev, outbox: [...rows, ...prev.outbox].slice(0, 2000) }));
    return rows;
  };

  const sliceCtx: SliceContext = { state, setState, actor, log, send };
  const authActions = createAuthActions(sliceCtx, pendingOtps);
  const learningActions = createLearningActions(sliceCtx);
  const adminActions = createAdminActions(sliceCtx);
  const applyServerCatalogue = (snap: CatalogueSnapshot, mode: CatalogueMode) =>
    setState((prev) => applyCatalogue(prev, snap, mode));
  const applyServerWebsite = (snap: WebsiteSnapshot) => setState((prev) => applyWebsite(prev, snap));
  const applyServerRecords = (recs: ServerRecords) => setState((prev) => upsertRecords(prev, recs));
  const applyServerPeople = (snap: PeopleSnapshot, mode: PeopleMode) => setState((prev) => applyPeople(prev, snap, mode));
  const upsertServerPeople = (recs: Partial<PeopleSnapshot> & { removeFeeIds?: string[] }) => setState((prev) => upsertPeople(prev, recs));
  const applyServerLearning = (snap: LearningSnapshot, studentId: string, userId: string) =>
    setState((prev) => applyLearning(prev, snap, studentId, userId));
  const upsertServerLearning = (recs: Parameters<typeof upsertLearning>[1]) => setState((prev) => upsertLearning(prev, recs));
  const applyServerChanges = (changes: ServerChanges) => setState((prev) => applyChanges(prev, changes));

  const registerStudent = (input: RegisterStudentInput) => {
    const nextNum = state.students.length + 1;
    const regBatch = state.batches.find((b) => b._id === input.batchId);
    const rollYear = (regBatch?.startDate || new Date().toISOString()).slice(0, 4);
    const rollNo = nextSequence(state.students.map((s) => s.rollNo), `FETA-${rollYear}-`, 0, 3);
    const id = timeId("stu");
    const colors = ["bg-teal-600", "bg-emerald-600", "bg-cyan-600", "bg-slate-700"];
    const student: Student = {
      _id: id,
      rollNo,
      name: input.name,
      email: input.email,
      phone: input.phone,
      city: input.city,
      education: input.education,
      dob: input.dob,
      gender: input.gender,
      address: input.address,
      currentRole: input.currentRole,
      guardianName: input.guardianName,
      guardianPhone: input.guardianPhone,
      careerGoal: input.careerGoal,
      status: "active",
      joinedAt: toISODate(new Date()),
      avatarColor: colors[nextNum % colors.length],
      photoUrl: input.photoUrl || undefined,
      consent: input.consent,
      documents: input.idProof ? [{ ...input.idProof, _id: timeId("doc"), uploadedAt: new Date().toISOString() }] : undefined,
      createdAt: new Date().toISOString(),
    };
    // Students made by admin start without a password: they sign in with an OTP and set one.
    const account: UserAccount = {
      _id: timeId("acc"),
      role: "student",
      name: student.name,
      email: student.email,
      phone: student.phone,
      studentId: id,
      status: "active",
      createdAt: student.createdAt,
    };

    // The chosen program wins; otherwise the program the batch teaches.
    const targetCourseId =
      input.courseId || regBatch?.assignedCourseIds?.[0] || state.courses[0]?._id || "";
    const enrollment: Enrollment = {
      _id: timeId("enr"),
      studentId: id,
      courseId: targetCourseId,
      batchId: regBatch?.assignedCourseIds.includes(targetCourseId) ? regBatch._id : undefined,
      enrolledAt: new Date().toISOString(),
      amountPaid: input.initialPayment,
      paymentMode: input.initialPayment > 0 ? input.paymentMode : "Pay Later",
      // No receipt until money is taken; the first payment gets its own number.
      receiptNo:
        input.initialPayment > 0 ? nextSequence(state.fees.map((f) => f.receiptNo), "FETA-RCP-", 1000) : "",
      courseFee: input.totalFee,
      discount: 0,
      netFee: input.totalFee,
    };

    let newPayment: FeePayment | null = null;
    if (input.initialPayment > 0) {
      newPayment = {
        _id: timeId("fee"),
        receiptNo: enrollment.receiptNo,
        studentId: id,
        courseId: targetCourseId,
        enrollmentId: enrollment._id,
        category: input.initialPayment >= input.totalFee ? "full_payment" : "registration",
        channel: input.channel ?? "online",
        status: "success",
        amount: input.initialPayment,
        mode: input.paymentMode,
        referenceId: paymentReference(input.paymentMode),
        note: input.initialPayment >= input.totalFee ? "Full Course Fee (at registration)" : "Admission Registration Fee",
        paidAt: toISODate(new Date()),
        createdAt: new Date().toISOString(),
      };
    }

    setState((prev) => ({
      ...prev,
      students: [student, ...prev.students],
      accounts: [...prev.accounts, account],
      enrollments: [enrollment, ...prev.enrollments],
      fees: newPayment ? [newPayment, ...prev.fees] : prev.fees,
    }));
    const course = state.courses.find((c) => c._id === targetCourseId);
    send(
      "registration",
      { name: student.name, email: student.email, phone: student.phone, studentId: id },
      {
        subject: `Welcome to ${state.academy.shortName}, ${student.name}`,
        body: `Hi ${student.name}, your registration for ${course?.title ?? "your course"} is done. Roll no ${rollNo}. Sign in at ${SITE_HOST}/login with your email or phone and a one-time code. — ${state.academy.shortName}`,
      }
    );
    if (newPayment) sendReceipt(newPayment, student);
    if (actor.role !== "system" && actor.role !== "student") {
      log("student", id, "registered", `Registered ${student.name} (${rollNo}) for ${course?.title ?? "a course"}`);
    }

    return { student, receiptNo: newPayment?.receiptNo };
  };

  const setAttendanceStatus = (
    studentId: string,
    batchId: string,
    date: string,
    status: AttendanceStatus,
    meta?: { dayNumber?: number; topicTitle?: string }
  ) => {
    setState((prev) => {
      const idx = prev.attendance.findIndex(
        (a) => a.studentId === studentId && a.batchId === batchId && a.date === date
      );
      if (idx >= 0) {
        const updated = [...prev.attendance];
        updated[idx] = {
          ...updated[idx],
          source: "manual",
          status,
          markedBy: actor.name,
          dayNumber: meta?.dayNumber ?? updated[idx].dayNumber,
          topicTitle: meta?.topicTitle ?? updated[idx].topicTitle,
        };
        return { ...prev, attendance: updated };
      }
      const record: AttendanceRecord = {
        _id: `att_${Date.now()}_${studentId}`,
        studentId,
        batchId,
        courseId: attendanceCourseId(prev, studentId, batchId),
        source: "manual",
        date,
        status,
        dayNumber: meta?.dayNumber,
        topicTitle: meta?.topicTitle,
        markedBy: actor.name,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, attendance: [record, ...prev.attendance] };
    });
    const who = state.students.find((s) => s._id === studentId)?.name ?? "student";
    log("attendance", `${batchId}:${date}`, "marked", `Marked ${who} ${status} on ${date}`);
  };

  const markAllPresent = (
    batchId: string,
    date: string,
    meta?: { dayNumber?: number; topicTitle?: string }
  ) => {
    setState((prev) => {
      const batchStudents = studentsInBatch(prev.students, prev.enrollments, batchId, true);
      const onThisDay = (a: AttendanceRecord) => a.batchId === batchId && a.date === date;
      const autoLiveIds = new Set(
        prev.attendance.filter((a) => onThisDay(a) && a.source === "auto_live").map((a) => a.studentId)
      );
      const toMark = batchStudents.filter((s) => !autoLiveIds.has(s._id));
      const markedIds = new Set(toMark.map((s) => s._id));
      // Only the students being marked are replaced; records of others that day stay.
      const filtered = prev.attendance.filter((a) => !(onThisDay(a) && markedIds.has(a.studentId)));
      const newRecords: AttendanceRecord[] = toMark.map((s) => ({
        _id: `att_${Date.now()}_${s._id}`,
        studentId: s._id,
        batchId,
        courseId: attendanceCourseId(prev, s._id, batchId),
        source: "manual" as const,
        date,
        status: "present",
        dayNumber: meta?.dayNumber,
        topicTitle: meta?.topicTitle,
        markedBy: actor.name,
        createdAt: new Date().toISOString(),
      }));
      return { ...prev, attendance: [...newRecords, ...filtered] };
    });
    const batch = state.batches.find((b) => b._id === batchId);
    log("attendance", `${batchId}:${date}`, "marked_all", `Marked everyone present in ${batch?.code ?? "batch"} on ${date}`);
  };

  const addFeePayment = (input: AddFeePaymentInput) => {
    const status = input.status ?? "success";
    // Only successful payments get an official receipt number; attempts get a transaction id.
    const receiptNo =
      status === "success"
        ? nextSequence(state.fees.map((f) => f.receiptNo), "FETA-RCP-", 1000)
        : nextSequence(state.fees.map((f) => f.receiptNo), "FETA-TXN-", 5000);
    const courseId = input.courseId || getStudentCourseIds(input.studentId)[0];
    const enrollmentId =
      input.enrollmentId ||
      state.enrollments.find((e) => e.studentId === input.studentId && e.courseId === courseId)?._id;
    const payment: FeePayment = {
      _id: timeId("fee"),
      receiptNo,
      studentId: input.studentId,
      courseId,
      enrollmentId,
      category: input.category ?? "installment",
      channel: input.channel ?? "centre",
      status,
      amount: input.amount,
      mode: input.mode,
      referenceId: input.referenceId || `REF-${shortRef()}`,
      note: input.note || "Installment Payment",
      paidAt: toISODate(new Date()),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, fees: [payment, ...prev.fees] }));
    const student = state.students.find((s) => s._id === input.studentId);
    if (status === "success" && student) sendReceipt(payment, student);
    if (payment.channel === "centre") {
      log("fee", payment._id, "created", `Recorded ${formatINR(payment.amount)} from ${student?.name ?? "student"} (${payment.receiptNo})`);
    }
    return payment;
  };

  const payFullOnline = (input: {
    studentId: string;
    courseId: string;
    mode: PaymentMode;
    simulateFailure?: boolean;
  }) => {
    const summary = getCourseFeeSummary(input.studentId, input.courseId);
    if (summary.due <= 0) return null;
    const course = state.courses.find((c) => c._id === input.courseId);
    const ref = `${input.mode.toUpperCase().replace(/\s+/g, "")}-${shortRef()}`;
    return addFeePayment({
      studentId: input.studentId,
      courseId: input.courseId,
      enrollmentId: summary.enrollmentId,
      amount: summary.due,
      mode: input.mode,
      referenceId: input.simulateFailure ? `${ref}-DECLINED` : ref,
      note: input.simulateFailure
        ? `Online full payment failed — ${course?.title ?? "course"}`
        : `Full fee paid online — ${course?.title ?? "course"}`,
      category: "full_payment",
      channel: "online",
      status: input.simulateFailure ? "failed" : "success",
    });
  };

  /** Receipt message after a successful payment. */
  const sendReceipt = (payment: FeePayment, student: Student) => {
    const course = state.courses.find((c) => c._id === payment.courseId);
    send(
      "fee_receipt",
      { name: student.name, email: student.email, phone: student.phone, studentId: student._id },
      {
        subject: `Fee receipt ${payment.receiptNo}`,
        body: `Hi ${student.name}, we received ${formatINR(payment.amount)} for ${course?.title ?? "your course"} (receipt ${payment.receiptNo}, ${payment.mode}). Download it from Fees & Payments at ${SITE_HOST}/student/fees. — ${state.academy.shortName}`,
      }
    );
  };

  // ---------------- Categories (admin-managed) ----------------
  const addCategory = (
    input: Omit<CourseCategory, "_id" | "createdAt" | "slug" | "order"> & { order?: number }
  ) => {
    const category: CourseCategory = {
      ...input,
      _id: timeId("cat"),
      slug: uniqueSlug(input.name, state.categories.map((c) => c.slug), "category"),
      order: input.order ?? state.categories.reduce((m, c) => Math.max(m, c.order), 0) + 1,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, categories: [...prev.categories, category] }));
    return category;
  };

  const updateCategory = (
    categoryId: string,
    patch: Partial<Omit<CourseCategory, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c._id === categoryId
          ? {
              ...c,
              ...patch,
              slug: patch.name
                ? uniqueSlug(patch.name, prev.categories.filter((x) => x._id !== categoryId).map((x) => x.slug), c.slug)
                : c.slug,
            }
          : c
      ),
      // Keep the display label on courses in step with the category name.
      courses: patch.name
        ? prev.courses.map((c) => (c.categoryId === categoryId ? { ...c, category: patch.name! } : c))
        : prev.courses,
    }));
  };

  const deleteCategory = (categoryId: string, reassignToId: string) => {
    setState((prev) => {
      return {
        ...prev,
        categories: prev.categories.filter((c) => c._id !== categoryId),
        courses: prev.courses.map((c) =>
          c.categoryId === categoryId
            ? { ...c, categoryId: reassignToId }
            : c
        ),
        faculty: prev.faculty.map((f) => ({
          ...f,
          categoryIds: f.categoryIds.filter((id) => id !== categoryId),
        })),
      };
    });
  };

  const moveCategory = (categoryId: string, direction: "up" | "down") => {
    setState((prev) => {
      const sorted = [...prev.categories].sort((a, b) => a.order - b.order);
      const i = sorted.findIndex((c) => c._id === categoryId);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= sorted.length) return prev;
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
      return { ...prev, categories: sorted.map((c, idx) => ({ ...c, order: idx + 1 })) };
    });
  };

  // ---------------- Faculty, levels, fee reminders ----------------
  /** The signed-in trainer's profile; undefined for admin, front desk and students. */
  const activeFaculty =
    currentUser?.role === "trainer" ? state.faculty.find((f) => f._id === currentUser.facultyId) : undefined;

  const addFaculty = (input: Omit<Faculty, "_id" | "createdAt">) => {
    const fac: Faculty = { ...input, _id: timeId("fac"), createdAt: new Date().toISOString() };
    setState((prev) => ({ ...prev, faculty: [...prev.faculty, fac] }));
    return fac;
  };

  const updateFaculty = (facultyId: string, patch: Partial<Omit<Faculty, "_id" | "createdAt">>) =>
    setState((prev) => ({
      ...prev,
      faculty: prev.faculty.map((f) => (f._id === facultyId ? { ...f, ...patch } : f)),
    }));

  const deleteFaculty = (facultyId: string, reassignToId?: string) =>
    setState((prev) => {
      const swap = (ids: string[] = []) => {
        const next = ids.filter((id) => id !== facultyId);
        if (ids.includes(facultyId) && reassignToId && !next.includes(reassignToId)) next.push(reassignToId);
        return next;
      };
      return {
        ...prev,
        faculty: prev.faculty.filter((f) => f._id !== facultyId),
        courses: prev.courses.map((c) => ({ ...c, facultyIds: swap(c.facultyIds) })),
        batches: prev.batches.map((b) => ({ ...b, facultyIds: swap(b.facultyIds) })),
        // A deleted trainer can no longer sign in.
        accounts: prev.accounts.map((a) => (a.facultyId === facultyId ? { ...a, status: "disabled" as const, facultyId: undefined } : a)),
      };
    });

  const setFacultyAssignments = (facultyId: string, courseIds: string[], batchIds: string[]) =>
    setState((prev) => {
      const apply = (ids: string[] = [], on: boolean) =>
        on ? (ids.includes(facultyId) ? ids : [...ids, facultyId]) : ids.filter((id) => id !== facultyId);
      return {
        ...prev,
        courses: prev.courses.map((c) => ({ ...c, facultyIds: apply(c.facultyIds, courseIds.includes(c._id)) })),
        batches: prev.batches.map((b) => ({ ...b, facultyIds: apply(b.facultyIds, batchIds.includes(b._id)) })),
      };
    });

  const getFacultyCourses = (facultyId: string) =>
    state.courses.filter((c) => (c.facultyIds ?? []).includes(facultyId));
  const getFacultyBatches = (facultyId: string) =>
    state.batches.filter((b) => (b.facultyIds ?? []).includes(facultyId));

  const addLevel = (input: { name: string; description: string }) => {
    const level: CourseLevelItem = {
      ...input,
      _id: timeId("lvl"),
      order: state.levels.reduce((m, l) => Math.max(m, l.order), 0) + 1,
    };
    setState((prev) => ({ ...prev, levels: [...prev.levels, level] }));
    return level;
  };

  /** Renaming a level renames it on every course that uses it. */
  const updateLevel = (levelId: string, patch: Partial<Omit<CourseLevelItem, "_id">>) =>
    setState((prev) => {
      const old = prev.levels.find((l) => l._id === levelId);
      return {
        ...prev,
        levels: prev.levels.map((l) => (l._id === levelId ? { ...l, ...patch } : l)),
        courses:
          old && patch.name && patch.name !== old.name
            ? prev.courses.map((c) => (c.level === old.name ? { ...c, level: patch.name! } : c))
            : prev.courses,
      };
    });

  const deleteLevel = (levelId: string, reassignToId: string) =>
    setState((prev) => {
      const old = prev.levels.find((l) => l._id === levelId);
      const target = prev.levels.find((l) => l._id === reassignToId);
      return {
        ...prev,
        levels: prev.levels.filter((l) => l._id !== levelId),
        courses:
          old && target ? prev.courses.map((c) => (c.level === old.name ? { ...c, level: target.name } : c)) : prev.courses,
      };
    });

  const moveLevel = (levelId: string, direction: "up" | "down") =>
    setState((prev) => {
      const sorted = [...prev.levels].sort((a, b) => a.order - b.order);
      const i = sorted.findIndex((l) => l._id === levelId);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= sorted.length) return prev;
      const a = sorted[i];
      const b = sorted[j];
      return {
        ...prev,
        levels: prev.levels.map((l) =>
          l._id === a._id ? { ...l, order: b.order } : l._id === b._id ? { ...l, order: a.order } : l
        ),
      };
    });

  const addStudentNote = (studentId: string, text: string) =>
    setState((prev) => ({
      ...prev,
      students: prev.students.map((st) =>
        st._id === studentId
          ? {
              ...st,
              adminNotes: [
                { _id: timeId("note"), text, by: actor.name, at: new Date().toISOString() },
                ...(st.adminNotes ?? []),
              ],
            }
          : st
      ),
    }));

  const logFeeReminder = (input: { studentId: string; courseId: string; amount: number }) => {
    setState((prev) => ({
      ...prev,
      feeReminders: [
        { ...input, _id: timeId(`rem_${input.studentId}`), sentAt: new Date().toISOString() },
        ...prev.feeReminders,
      ],
    }));
    const student = state.students.find((s) => s._id === input.studentId);
    const course = state.courses.find((c) => c._id === input.courseId);
    if (student) {
      send(
        "fee_reminder",
        { name: student.name, email: student.email, phone: student.phone, studentId: student._id },
        {
          subject: `Fee reminder: ${course?.title ?? "your course"}`,
          body: state.academy.feeReminderTemplate
            .replaceAll("{name}", student.name)
            .replaceAll("{amount}", formatINR(input.amount))
            .replaceAll("{course}", course?.title ?? "your course")
            .replaceAll("{academy}", state.academy.shortName),
        }
      );
    }
  };

  // ---------------- Live classes: auto attendance (≥ 50% watched) ----------------
  const joinLiveSession = (sessionId: string, studentId: string) => {
    setState((prev) => {
      const open = prev.liveWatchLogs.some(
        (l) => l.sessionId === sessionId && l.studentId === studentId && !l.leftAt
      );
      if (open) return prev;
      const log: LiveWatchLog = {
        _id: timeId("lw"),
        sessionId,
        studentId,
        joinedAt: new Date().toISOString(),
      };
      return { ...prev, liveWatchLogs: [...prev.liveWatchLogs, log] };
    });
  };

  const leaveLiveSession = (sessionId: string, studentId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      liveWatchLogs: prev.liveWatchLogs.map((l) =>
        l.sessionId === sessionId && l.studentId === studentId && !l.leftAt ? { ...l, leftAt: now } : l
      ),
    }));
  };

  const finalizeLiveSession = (sessionId: string) => {
    const session = state.liveSessions.find((s) => s._id === sessionId);
    if (!session) return { present: 0, absent: 0 };
    const date = toISODate(new Date(session.startAt));
    const batchStudents = studentsInBatch(state.students, state.enrollments, session.batchId, true).filter((s) =>
      enrolledByDate(s, state.enrollments, session.courseId, date)
    );
    // A mark the trainer made by hand for that day wins over the watch time.
    const manual = new Map(
      state.attendance
        .filter((a) => a.batchId === session.batchId && a.date === date && a.source !== "auto_live")
        .map((a) => [a.studentId, a.status])
    );
    const topic = session.dayNumber ? syllabusIndex.getCurriculumDay(session.courseId, session.dayNumber) : undefined;
    const records: AttendanceRecord[] = batchStudents.filter((s) => !manual.has(s._id)).map((s) => {
      const pct = liveWatchedPercent(
        session,
        state.liveWatchLogs.filter((l) => l.sessionId === sessionId && l.studentId === s._id)
      );
      return {
        _id: `att_${sessionId}_${s._id}`,
        studentId: s._id,
        batchId: session.batchId,
        courseId: session.courseId,
        date,
        status: pct >= state.academy.livePresentPercent ? "present" : "absent",
        source: "auto_live",
        watchedPercent: pct,
        liveSessionId: sessionId,
        dayNumber: session.dayNumber,
        topicTitle: topic?.title,
        markedBy: "Auto (live watch time)",
        createdAt: new Date().toISOString(),
      };
    });
    setState((prev) => ({
      ...prev,
      attendance: [
        ...records,
        ...prev.attendance.filter((a) => a.liveSessionId !== sessionId),
      ],
      liveSessions: prev.liveSessions.map((s) =>
        s._id === sessionId ? { ...s, finalizedAt: new Date().toISOString() } : s
      ),
    }));
    const finalStatus = [
      ...records.map((r) => r.status),
      ...batchStudents.flatMap((s) => manual.get(s._id) ?? []),
    ];
    const absent = finalStatus.filter((status) => status === "absent").length;
    return { present: finalStatus.length - absent, absent };
  };

  const addLiveSession = (input: Omit<LiveSession, "_id" | "createdAt" | "finalizedAt">) => {
    const session: LiveSession = { ...input, _id: timeId("live"), createdAt: new Date().toISOString() };
    setState((prev) => ({ ...prev, liveSessions: [...prev.liveSessions, session] }));
    return session;
  };

  const updateLiveSession = (sessionId: string, patch: Partial<Omit<LiveSession, "_id" | "createdAt">>) =>
    setState((prev) => ({
      ...prev,
      liveSessions: prev.liveSessions.map((s) => (s._id === sessionId ? { ...s, ...patch } : s)),
    }));

  const deleteLiveSession = (sessionId: string) =>
    setState((prev) => ({
      ...prev,
      liveSessions: prev.liveSessions.filter((s) => s._id !== sessionId),
      liveWatchLogs: prev.liveWatchLogs.filter((l) => l.sessionId !== sessionId),
      attendance: prev.attendance.filter((a) => a.liveSessionId !== sessionId),
    }));

  /** Patch one course's syllabus, creating an empty one first if needed. */
  const patchSyllabus = (courseId: string, fn: (s: CourseSyllabus) => CourseSyllabus) =>
    setState((prev) => {
      const existing = prev.syllabi.find((s) => s.courseId === courseId);
      const course = prev.courses.find((c) => c._id === courseId);
      const base = existing ?? emptySyllabus(courseId, course?.durationDays ?? 30, course?.subtitle ?? "");
      const next = fn(base);
      return {
        ...prev,
        syllabi: existing
          ? prev.syllabi.map((s) => (s.courseId === courseId ? next : s))
          : [...prev.syllabi, next],
      };
    });

  const updateSyllabus = (
    courseId: string,
    patch: Partial<Omit<CourseSyllabus, "courseId" | "days" | "totalDays">>
  ) => patchSyllabus(courseId, (s) => ({ ...s, ...patch }));

  const saveCurriculumDay = (courseId: string, entry: CurriculumDay, replaceDay?: number) =>
    patchSyllabus(courseId, (s) => ({
      ...s,
      days: [...s.days.filter((d) => d.day !== (replaceDay ?? entry.day)), entry].sort((a, b) => a.day - b.day),
    }));

  const deleteCurriculumDay = (courseId: string, day: number) =>
    patchSyllabus(courseId, (s) => ({ ...s, days: s.days.filter((d) => d.day !== day) }));

  const addCourse = (input: Omit<Course, "_id" | "createdAt" | "slug">) => {
    const course: Course = {
      ...input,
      _id: timeId("course"),
      slug: uniqueSlug(input.title, state.courses.map((c) => c.slug), "course"),
      createdAt: new Date().toISOString(),
    };
    const defaultModule: CourseModule = {
      _id: timeId("mod"),
      courseId: course._id,
      order: 1,
      title: "Module 1: Getting Started",
      description: "Foundational concepts and practical setup for this course.",
      dayRange: "Days 1 – 7",
      unlockRule: "open",
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      courses: [course, ...prev.courses],
      modules: [...prev.modules, defaultModule],
      syllabi: [...prev.syllabi, emptySyllabus(course._id, course.durationDays ?? 30, course.subtitle)],
    }));
    return course;
  };

  const toggleCoursePublish = (courseId: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        c._id === courseId ? { ...c, published: !c.published } : c
      ),
    }));
  };

  const addLesson = (input: Omit<Lesson, "_id" | "createdAt">) => {
    const lesson: Lesson = {
      ...input,
      _id: timeId("les"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, lessons: [...prev.lessons, lesson] }));
    return lesson;
  };

  const updateModuleRule = (moduleId: string, unlockRule: UnlockRule) => {
    updateModule(moduleId, { unlockRule });
  };

  /** The student's id and progress, as the learning rules read it. */
  const studentOf = (studentId: string): Learner | undefined =>
    studentById.get(studentId) ? { _id: studentId, ...getStudentProgress(studentId) } : undefined;
  const isModuleUnlockedForStudent = (moduleId: string, studentId: string) =>
    moduleAccess(state, studentOf(studentId), moduleId);
  const getQuizAccess = (studentId: string, moduleId: string) =>
    quizAccess(state, studentOf(studentId), moduleId);

  const submitQuizAttempt = (studentId: string, quizId: string, answers: number[]) => {
    const quiz = state.quizzes.find((q) => q._id === quizId);
    if (!quiz || !getQuizAccess(studentId, quiz.moduleId).allowed) return { attempt: null };
    const score = quiz.questions.filter((q, idx) => answers[idx] === q.correctIndex).length;
    const percentage = Math.round((score / quiz.questions.length) * 100);
    const attempt: QuizAttempt = {
      _id: timeId("qa"),
      studentId,
      quizId,
      moduleId: quiz.moduleId,
      score,
      totalQuestions: quiz.questions.length,
      percentage,
      passed: percentage >= quiz.passingScore,
      attemptedAt: new Date().toISOString(),
    };
    const quizAttempts = [attempt, ...state.quizAttempts];

    // Report the next module only when this attempt is what opened it.
    const mod = state.modules.find((m) => m._id === quiz.moduleId);
    const next = mod && nextModule(state.modules, mod);
    const opened =
      next &&
      !isModuleUnlockedForStudent(next._id, studentId).unlocked &&
      moduleAccess({ ...state, quizAttempts }, studentOf(studentId), next._id).unlocked;

    setState((prev) => ({ ...prev, quizAttempts: [attempt, ...prev.quizAttempts] }));
    return { attempt, unlockedNextModule: opened ? next : undefined };
  };

  const resetQuizAttempts = (studentId: string, quizId: string) =>
    setState((prev) => ({
      ...prev,
      quizAttempts: prev.quizAttempts.filter((a) => !(a.studentId === studentId && a.quizId === quizId)),
    }));

  /** When this student's practical for the lesson is due (YYYY-MM-DD), if the lesson has a practical. */
  const getPracticalDueDate = (studentId: string, lessonId: string) => {
    const lesson = state.lessons.find((l) => l._id === lessonId);
    if (!lesson?.practicalPrompt) return undefined;
    const enrolment = state.enrollments.find((e) => e.studentId === studentId && e.courseId === lesson.courseId);
    const batch = enrolment?.batchId ? batchById.get(enrolment.batchId) : undefined;
    return practicalDueDate(lesson, DEFAULT_PRACTICAL_DUE_DAYS, batch, enrolment?.enrolledAt);
  };

  const submitPractical = (input: {
    studentId: string;
    lessonId: string;
    moduleId: string;
    projectUrl: string;
    notes: string;
    files?: UploadedFile[];
  }) => {
    const dueDate = getPracticalDueDate(input.studentId, input.lessonId);
    const today = toISODate(new Date());
    const submission: PracticalSubmission = {
      _id: timeId("sub"),
      ...input,
      dueDate,
      late: Boolean(dueDate && today > dueDate),
      status: "pending",
      submittedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      submissions: [submission, ...prev.submissions],
    }));
    return submission;
  };

  const reviewSubmission = (
    submissionId: string,
    status: SubmissionStatus,
    feedback: string
  ) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s._id === submissionId
          ? {
              ...s,
              status,
              adminFeedback: feedback,
              reviewedAt: new Date().toISOString(),
              reviewedBy: actor.id,
            }
          : s
      ),
    }));
  };

  const resubmitPractical = (
    submissionId: string,
    projectUrl: string,
    notes: string,
    files?: UploadedFile[]
  ) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s._id === submissionId
          ? {
              ...s,
              projectUrl,
              notes,
              files,
              status: "pending",
              attempt: (s.attempt || 1) + 1,
              submittedAt: new Date().toISOString(),
            }
          : s
      ),
    }));
  };

  const updateBatchHolidays = (batchId: string, holidays: string[]) => {
    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b._id === batchId ? { ...b, holidays: Array.from(new Set(holidays)).sort() } : b
      ),
    }));
  };

  const updateStudentProfile = (
    studentId: string,
    patch: Partial<
      Pick<
        Student,
        "phone" | "city" | "education" | "currentRole" | "careerGoal" | "address" | "dob" | "gender" | "guardianName" | "guardianPhone" | "photoUrl"
      >
    >
  ) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s._id === studentId ? { ...s, ...patch } : s)),
      // The sign-in account uses the same phone, so codes go to the new number.
      accounts:
        patch.phone === undefined
          ? prev.accounts
          : prev.accounts.map((a) => (a.studentId === studentId ? { ...a, phone: patch.phone as string } : a)),
    }));
  };

  /** Creates (once) the certificate for one course. Course defaults to the student's main course. */
  const issueCertificate = (studentId: string, courseId?: string, ceremonyDate?: string) => {
    const targetCourseId = courseId || defaultCertificateCourseId(studentId);
    const existing = state.certificates.find(
      (c) => c.studentId === studentId && c.courseId === targetCourseId
    );
    if (existing) return existing.certificateNo;
    const year = new Date().getFullYear();
    const certNo = nextSequence(
      state.certificates.map((c) => c.certificateNo),
      `FETA-CERT-${year}-`,
      0,
      3
    );
    const course = state.courses.find((c) => c._id === targetCourseId);
    const issuedAt = toISODate(new Date());
    const verifyCode = makeVerifyCode();
    const cert: Certificate = {
      _id: timeId("cert"),
      certificateNo: certNo,
      studentId,
      courseId: targetCourseId,
      enrollmentId: state.enrollments.find(
        (e) => e.studentId === studentId && e.courseId === targetCourseId
      )?._id,
      issuedAt,
      ceremonyDate: course && requiresAttendance(course) ? ceremonyDate || issuedAt : undefined,
      verifyCode,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, certificates: [cert, ...prev.certificates] }));
    const holder = state.students.find((s) => s._id === studentId);
    log("certificate", cert._id, "issued", `Issued ${certNo} to ${holder?.name ?? "student"} for ${course?.title ?? "course"}`);
    return certNo;
  };

  const gradeAssessment = (input: {
    assessmentId: string;
    studentId: string;
    score: number;
    passed: boolean;
    remarks: string;
    checkedItems: string[];
  }) => {
    const result: AssessmentResult = {
      _id: timeId("ares"),
      ...input,
      gradedAt: new Date().toISOString(),
    };
    setState((prev) => {
      const rest = prev.assessmentResults.filter(
        (r) => !(r.assessmentId === input.assessmentId && r.studentId === input.studentId)
      );
      return { ...prev, assessmentResults: [result, ...rest] };
    });
    return result;
  };

  const addGuestLecture = (
    input: Omit<GuestLecture, "_id" | "createdAt" | "attendedStudentIds">
  ) => {
    const gl: GuestLecture = {
      ...input,
      _id: timeId("gl"),
      attendedStudentIds: [],
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, guestLectures: [...prev.guestLectures, gl] }));
    return gl;
  };

  const toggleGuestLectureAttendance = (lectureId: string, studentId: string) => {
    setState((prev) => ({
      ...prev,
      guestLectures: prev.guestLectures.map((gl) => {
        if (gl._id !== lectureId) return gl;
        const exists = gl.attendedStudentIds.includes(studentId);
        return {
          ...gl,
          attendedStudentIds: exists
            ? gl.attendedStudentIds.filter((id) => id !== studentId)
            : [...gl.attendedStudentIds, studentId],
        };
      }),
    }));
  };

  const deleteGuestLecture = (lectureId: string) => {
    setState((prev) => ({
      ...prev,
      guestLectures: prev.guestLectures.filter((gl) => gl._id !== lectureId),
    }));
  };

  const createSupportTicket = (
    input: Omit<SupportTicket, "_id" | "createdAt" | "status">
  ) => {
    const ticket: SupportTicket = {
      ...input,
      _id: timeId("sup"),
      status: "open",
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, supportTickets: [ticket, ...prev.supportTickets] }));
    return ticket;
  };

  const updateSupportTicket = (
    ticketId: string,
    patch: Partial<Pick<SupportTicket, "status" | "adminReply" | "preferredDate">>
  ) => {
    setState((prev) => ({
      ...prev,
      supportTickets: prev.supportTickets.map((t) =>
        t._id === ticketId ? { ...t, ...patch } : t
      ),
    }));
  };

  const addEnquiry = (input: Omit<Enquiry, "_id" | "createdAt" | "status">) => {
    const enquiry: Enquiry = {
      ...input,
      _id: timeId("enq"),
      status: "new",
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, enquiries: [enquiry, ...prev.enquiries] }));
    return enquiry;
  };

  const updateEnquiry = (enquiryId: string, status: Enquiry["status"]) =>
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e._id === enquiryId ? { ...e, status } : e)),
    }));

  const deleteEnquiry = (enquiryId: string) =>
    setState((prev) => ({ ...prev, enquiries: prev.enquiries.filter((e) => e._id !== enquiryId) }));

  const purchaseCourse = (input: {
    studentId: string;
    courseId: string;
    amount: number;
    paymentMode: PaymentMode;
    couponUsed?: string;
  }) => {
    // The price is worked out here (the server will do the same): offer price minus a valid coupon.
    const offer = state.courses.find((c) => c._id === input.courseId)?.offerPrice ?? input.amount;
    const coupon = input.couponUsed ? adminActions.checkCoupon(input.couponUsed, input.courseId) : undefined;
    const couponCode = coupon?.ok ? coupon.data.code : undefined;
    input = {
      ...input,
      couponUsed: couponCode,
      amount: coupon?.ok ? couponPrice(offer, coupon.data.percent) : offer,
    };
    const existingEnr = state.enrollments.find(
      (e) => e.studentId === input.studentId && e.courseId === input.courseId
    );
    if (existingEnr) {
      const existingFee = state.fees.find((f) => f.enrollmentId === existingEnr._id) ?? null;
      return { enrollment: existingEnr, payment: existingFee };
    }
    const receiptNo = nextSequence(state.fees.map((f) => f.receiptNo), "FETA-RCP-", 1000);
    const enrollment: Enrollment = {
      _id: timeId("enr"),
      studentId: input.studentId,
      courseId: input.courseId,
      enrolledAt: new Date().toISOString(),
      amountPaid: input.amount,
      couponUsed: input.couponUsed,
      paymentMode: input.paymentMode,
      receiptNo,
      courseFee: state.courses.find((c) => c._id === input.courseId)?.offerPrice ?? input.amount,
      discount: Math.max(
        0,
        (state.courses.find((c) => c._id === input.courseId)?.offerPrice ?? input.amount) - input.amount
      ),
      netFee: input.amount,
    };
    const course = state.courses.find((c) => c._id === input.courseId);
    const payment: FeePayment = {
      _id: timeId("fee"),
      receiptNo,
      studentId: input.studentId,
      courseId: input.courseId,
      enrollmentId: enrollment._id,
      category: "course_purchase",
      channel: "online",
      status: "success",
      amount: input.amount,
      mode: input.paymentMode,
      referenceId: paymentReference(input.paymentMode),
      note: `Course Purchase: ${course?.title || input.courseId}`,
      paidAt: toISODate(new Date()),
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      enrollments: [enrollment, ...prev.enrollments],
      fees: [payment, ...prev.fees],
    }));
    const buyer = state.students.find((s) => s._id === input.studentId);
    if (buyer) sendReceipt(payment, buyer);

    return { enrollment, payment };
  };

  const addBatch = (
    input: Omit<Batch, "_id" | "createdAt" | "assignedCourseIds"> & {
      assignedCourseIds?: string[];
    }
  ) => {
    const batch: Batch = {
      ...input,
      assignedCourseIds: input.assignedCourseIds ?? [],
      _id: timeId("batch"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, batches: [batch, ...prev.batches] }));
    return batch;
  };

  const addModule = (input: Omit<CourseModule, "_id" | "createdAt">) => {
    const mod: CourseModule = {
      ...input,
      _id: timeId("mod"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, modules: [...prev.modules, mod] }));
    return mod;
  };

  const addQuizQuestion = (input: {
    courseId: string;
    moduleId: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }) => {
    const newQ = {
      _id: timeId("q"),
      question: input.question,
      options: input.options,
      correctIndex: input.correctIndex,
      explanation: input.explanation || "Correct answer verified by FETA.",
    };
    setState((prev) => {
      const existing = prev.quizzes.find((q) => q.moduleId === input.moduleId);
      if (existing) {
        return {
          ...prev,
          quizzes: prev.quizzes.map((q) =>
            q._id === existing._id
              ? { ...q, questions: [...q.questions, newQ] }
              : q
          ),
        };
      }
      const mod = prev.modules.find((m) => m._id === input.moduleId);
      const newQuiz: Quiz = {
        _id: timeId("quiz"),
        courseId: input.courseId,
        moduleId: input.moduleId,
        title: `${mod?.title || "Module"} Assessment`,
        description: "Score 70%+ to unlock the next module.",
        passingScore: 70,
        timeLimitMinutes: 10,
        questions: [newQ],
        createdAt: new Date().toISOString(),
      };
      return { ...prev, quizzes: [...prev.quizzes, newQuiz] };
    });
  };

  const updateCourse = (
    courseId: string,
    patch: Partial<Omit<Course, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c._id === courseId ? { ...c, ...patch } : c)),
      // The day plan always spans the course length.
      syllabi:
        patch.durationDays !== undefined
          ? prev.syllabi.map((s) => (s.courseId === courseId ? { ...s, totalDays: patch.durationDays! } : s))
          : prev.syllabi,
    }));
  };

  const deleteCourse = (courseId: string) => {
    setState((prev) => {
      const removedModIds = new Set(prev.modules.filter((m) => m.courseId === courseId).map((m) => m._id));
      const removedLessonIds = new Set(prev.lessons.filter((l) => l.courseId === courseId).map((l) => l._id));
      const removedSessionIds = new Set(prev.liveSessions.filter((s) => s.courseId === courseId).map((s) => s._id));
      return {
        ...prev,
        courses: prev.courses.filter((c) => c._id !== courseId),
        modules: prev.modules.filter((m) => m.courseId !== courseId),
        lessons: prev.lessons.filter((l) => l.courseId !== courseId),
        quizzes: prev.quizzes.filter((q) => q.courseId !== courseId),
        enrollments: prev.enrollments.filter((e) => e.courseId !== courseId),
        assessments: prev.assessments.filter((a) => a.courseId !== courseId),
        assessmentResults: prev.assessmentResults.filter((ar) => {
          const ass = prev.assessments.find((a) => a._id === ar.assessmentId);
          return ass ? ass.courseId !== courseId : true;
        }),
        submissions: prev.submissions.filter((sub) => !removedModIds.has(sub.moduleId) && !removedLessonIds.has(sub.lessonId)),
        quizAttempts: prev.quizAttempts.filter((qa) => !removedModIds.has(qa.moduleId)),
        syllabi: prev.syllabi.filter((s) => s.courseId !== courseId),
        roadmap: prev.roadmap.filter((r) => r.courseId !== courseId),
        certificates: prev.certificates.filter((c) => c.courseId !== courseId),
        liveSessions: prev.liveSessions.filter((s) => s.courseId !== courseId),
        liveWatchLogs: prev.liveWatchLogs.filter((l) => !removedSessionIds.has(l.sessionId)),
        supportTickets: prev.supportTickets.filter((t) => t.courseId !== courseId),
        guestLectures: prev.guestLectures.filter((g) => g.courseId !== courseId),
        attendance: prev.attendance.filter((a) => a.courseId !== courseId),
        feeReminders: prev.feeReminders.filter((fr) => fr.courseId !== courseId),
        batches: prev.batches.map((b) => ({
          ...b,
          assignedCourseIds: (b.assignedCourseIds || []).filter((id) => id !== courseId),
        })),
        ...forgetContent(prev, removedLessonIds, removedModIds),
      };
    });
  };

  const updateLesson = (
    lessonId: string,
    patch: Partial<Omit<Lesson, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      lessons: prev.lessons.map((l) => (l._id === lessonId ? { ...l, ...patch } : l)),
    }));
  };

  const deleteLesson = (lessonId: string) => {
    setState((prev) => ({
      ...prev,
      lessons: prev.lessons.filter((l) => l._id !== lessonId),
      submissions: prev.submissions.filter((sub) => sub.lessonId !== lessonId),
      supportTickets: prev.supportTickets.filter((t) => t.lessonId !== lessonId),
      ...forgetContent(prev, new Set([lessonId])),
    }));
  };

  const updateBatch = (
    batchId: string,
    patch: Partial<Omit<Batch, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) => (b._id === batchId ? { ...b, ...patch } : b)),
    }));
  };

  const deleteBatch = (batchId: string) => {
    setState((prev) => {
      const removedSessionIds = new Set(prev.liveSessions.filter((s) => s.batchId === batchId).map((s) => s._id));
      return {
        ...prev,
        batches: prev.batches.filter((b) => b._id !== batchId),
        enrollments: prev.enrollments.map((e) => (e.batchId === batchId ? { ...e, batchId: undefined } : e)),
        attendance: prev.attendance.filter((a) => a.batchId !== batchId),
        announcements: prev.announcements.filter((a) => a.batchId !== batchId),
        guestLectures: prev.guestLectures.filter((g) => g.batchId !== batchId),
        liveSessions: prev.liveSessions.filter((s) => s.batchId !== batchId),
        liveWatchLogs: prev.liveWatchLogs.filter((l) => !removedSessionIds.has(l.sessionId)),
      };
    });
  };

  const updateModule = (
    moduleId: string,
    patch: Partial<Omit<CourseModule, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => (m._id === moduleId ? { ...m, ...patch } : m)),
    }));
  };

  const deleteModule = (moduleId: string) => {
    setState((prev) => {
      const removedLessonIds = new Set(prev.lessons.filter((l) => l.moduleId === moduleId).map((l) => l._id));
      const removedAssessmentIds = new Set(prev.assessments.filter((a) => a.moduleId === moduleId).map((a) => a._id));
      return {
        ...prev,
        modules: prev.modules.filter((m) => m._id !== moduleId),
        lessons: prev.lessons.filter((l) => l.moduleId !== moduleId),
        quizzes: prev.quizzes.filter((q) => q.moduleId !== moduleId),
        assessments: prev.assessments.filter((a) => a.moduleId !== moduleId),
        assessmentResults: prev.assessmentResults.filter((ar) => !removedAssessmentIds.has(ar.assessmentId)),
        submissions: prev.submissions.filter((sub) => sub.moduleId !== moduleId),
        quizAttempts: prev.quizAttempts.filter((qa) => qa.moduleId !== moduleId),
        supportTickets: prev.supportTickets.filter((t) => !t.lessonId || !removedLessonIds.has(t.lessonId)),
        ...forgetContent(prev, removedLessonIds, new Set([moduleId])),
        syllabi: prev.syllabi.map((s) =>
          s.days.some((d) => d.moduleId === moduleId)
            ? { ...s, days: s.days.filter((d) => d.moduleId !== moduleId) }
            : s
        ),
      };
    });
  };

  const updateQuizQuestion = (
    quizId: string,
    questionId: string,
    patch: { question: string; options: string[]; correctIndex: number; explanation: string }
  ) => {
    setState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((q) =>
        q._id === quizId
          ? {
              ...q,
              questions: q.questions.map((item) =>
                item._id === questionId ? { ...item, ...patch } : item
              ),
            }
          : q
      ),
    }));
  };

  const deleteQuizQuestion = (quizId: string, questionId: string) => {
    setState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((q) =>
        q._id === quizId
          ? { ...q, questions: q.questions.filter((item) => item._id !== questionId) }
          : q
      ),
    }));
  };

  const updateQuizSettings = (
    quizId: string,
    patch: Partial<Pick<Quiz, "title" | "description" | "passingScore" | "timeLimitMinutes" | "maxAttempts">>
  ) => {
    setState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((q) => (q._id === quizId ? { ...q, ...patch } : q)),
    }));
  };

  const updateStudent = (studentId: string, patch: StudentPatch) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s._id === studentId ? { ...s, ...patch } : s)),
      // The login follows the student's contact details and status.
      accounts: prev.accounts.map((a) =>
        a.studentId === studentId
          ? {
              ...a,
              name: patch.name ?? a.name,
              email: patch.email ?? a.email,
              phone: patch.phone ?? a.phone,
              status: patch.status === "dropped" ? "disabled" : patch.status ? "active" : a.status,
            }
          : a
      ),
    }));
    const name = patch.name ?? state.students.find((s) => s._id === studentId)?.name ?? "student";
    if (actor.role !== "student" && actor.role !== "system") {
      log("student", studentId, "updated", `Updated ${name}: ${Object.keys(patch).join(", ")}`);
    }
  };

  const deleteStudent = (studentId: string) => {
    const student = state.students.find((s) => s._id === studentId);
    setState((prev) => {
      const remaining = prev.students.filter((s) => s._id !== studentId);
      const accountIds = new Set(prev.accounts.filter((a) => a.studentId === studentId).map((a) => a._id));
      return {
        ...prev,
        students: remaining,
        accounts: prev.accounts.filter((a) => a.studentId !== studentId),
        // Messages hold their phone and email, so they go too. Privacy requests stay as the record of the deletion.
        outbox: prev.outbox.filter((m) => m.studentId !== studentId),
        notificationReads: prev.notificationReads.filter((r) => !accountIds.has(r.userId)),
        lessonProgress: prev.lessonProgress.filter((p) => p.studentId !== studentId),
        bookmarks: prev.bookmarks.filter((b) => b.studentId !== studentId),
        lessonNotes: prev.lessonNotes.filter((n) => n.studentId !== studentId),
        activityDays: prev.activityDays.filter((d) => d.studentId !== studentId),
        moduleOverrides: prev.moduleOverrides.filter((o) => o.studentId !== studentId),
        refunds: prev.refunds.filter((r) => r.studentId !== studentId),
        fees: prev.fees.filter((f) => f.studentId !== studentId),
        attendance: prev.attendance.filter((a) => a.studentId !== studentId),
        submissions: prev.submissions.filter((sub) => sub.studentId !== studentId),
        enrollments: prev.enrollments.filter((e) => e.studentId !== studentId),
        quizAttempts: prev.quizAttempts.filter((qa) => qa.studentId !== studentId),
        assessmentResults: prev.assessmentResults.filter((ar) => ar.studentId !== studentId),
        supportTickets: prev.supportTickets.filter((st) => st.studentId !== studentId),
        certificates: prev.certificates.filter((c) => c.studentId !== studentId),
        liveWatchLogs: prev.liveWatchLogs.filter((l) => l.studentId !== studentId),
        feeReminders: prev.feeReminders.filter((fr) => fr.studentId !== studentId),
        guestLectures: prev.guestLectures.map((g) => ({
          ...g,
          attendedStudentIds: g.attendedStudentIds.filter((id) => id !== studentId),
        })),
      };
    });
    if (student) log("student", studentId, "deleted", `Deleted ${student.name} (${student.rollNo}) and all their records`);
  };

  const addAnnouncement = (input: Omit<Announcement, "_id" | "createdAt">) => {
    const item: Announcement = {
      ...input,
      _id: timeId("ann"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      announcements: [item, ...prev.announcements],
    }));
    return item;
  };

  const addReel = (input: Omit<Reel, "_id" | "createdAt">) => {
    const item: Reel = {
      ...input,
      _id: timeId("reel"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, reels: [item, ...prev.reels] }));
    return item;
  };

  const updateReel = (
    reelId: string,
    patch: Partial<Omit<Reel, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      reels: prev.reels.map((r) => (r._id === reelId ? { ...r, ...patch } : r)),
    }));
  };

  const deleteReel = (reelId: string) => {
    setState((prev) => ({
      ...prev,
      reels: prev.reels.filter((r) => r._id !== reelId),
    }));
  };

  const toggleReelPublish = (reelId: string) => {
    setState((prev) => ({
      ...prev,
      reels: prev.reels.map((r) =>
        r._id === reelId ? { ...r, published: !r.published } : r
      ),
    }));
  };


  const addFaq = (input: Omit<FAQItem, "_id" | "createdAt">) => {
    const item: FAQItem = {
      ...input,
      _id: timeId("faq"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, faqs: [...prev.faqs, item] }));
    return item;
  };

  const updateFaq = (
    faqId: string,
    patch: Partial<Omit<FAQItem, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      faqs: prev.faqs.map((f) => (f._id === faqId ? { ...f, ...patch } : f)),
    }));
  };

  const deleteFaq = (faqId: string) => {
    setState((prev) => ({
      ...prev,
      faqs: prev.faqs.filter((f) => f._id !== faqId),
    }));
  };

  const addRoadmapStep = (input: Omit<RoadmapStep, "_id" | "createdAt">) => {
    const item: RoadmapStep = {
      ...input,
      _id: timeId("road"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, roadmap: [...prev.roadmap, item] }));
    return item;
  };

  const updateRoadmapStep = (
    stepId: string,
    patch: Partial<Omit<RoadmapStep, "_id" | "createdAt">>
  ) => {
    setState((prev) => ({
      ...prev,
      roadmap: prev.roadmap.map((r) => (r._id === stepId ? { ...r, ...patch } : r)),
    }));
  };

  const deleteRoadmapStep = (stepId: string) => {
    setState((prev) => ({
      ...prev,
      roadmap: prev.roadmap.filter((r) => r._id !== stepId),
    }));
  };

  const deleteAnnouncement = (annId: string) => {
    setState((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a._id !== annId),
    }));
  };

  const deleteFeePayment = (feeId: string) => {
    const fee = state.fees.find((f) => f._id === feeId);
    setState((prev) => ({
      ...prev,
      fees: prev.fees.filter((f) => f._id !== feeId),
      refunds: prev.refunds.filter((r) => r.paymentId !== feeId),
    }));
    if (fee) log("fee", feeId, "deleted", `Deleted payment ${fee.receiptNo} of ${formatINR(fee.amount)}`);
  };

  const updateFeePayment = (
    feeId: string,
    patch: Partial<Pick<FeePayment, "amount" | "mode" | "referenceId" | "note" | "paidAt" | "status">>
  ) => {
    const fee = state.fees.find((f) => f._id === feeId);
    if (fee) log("fee", feeId, "updated", `Edited payment ${fee.receiptNo}: ${Object.keys(patch).join(", ")}`);
    setState((prev) => ({
      ...prev,
      fees: prev.fees.map((f) => {
        if (f._id !== feeId) return f;
        const next = { ...f, ...patch };
        // A failed or pending attempt that turns out paid gets an official receipt number.
        if (countsAsPaid(next) && next.receiptNo.startsWith("FETA-TXN-")) {
          next.receiptNo = nextSequence(prev.fees.map((x) => x.receiptNo), "FETA-RCP-", 1000);
        }
        return next;
      }),
    }));
  };

  const addAssessment = (input: Omit<Assessment, "_id" | "createdAt">) => {
    const item: Assessment = { ...input, _id: timeId("asmt"), createdAt: new Date().toISOString() };
    setState((prev) => ({ ...prev, assessments: [...prev.assessments, item] }));
    return item;
  };

  const updateAssessment = (assessmentId: string, patch: Partial<Omit<Assessment, "_id" | "createdAt">>) =>
    setState((prev) => ({
      ...prev,
      assessments: prev.assessments.map((a) => (a._id === assessmentId ? { ...a, ...patch } : a)),
      // A new pass mark re-checks the scores already given.
      assessmentResults:
        patch.passingScore === undefined
          ? prev.assessmentResults
          : prev.assessmentResults.map((r) =>
              r.assessmentId === assessmentId ? { ...r, passed: r.score >= patch.passingScore! } : r
            ),
    }));

  const deleteAssessment = (assessmentId: string) =>
    setState((prev) => ({
      ...prev,
      assessments: prev.assessments.filter((a) => a._id !== assessmentId),
      assessmentResults: prev.assessmentResults.filter((r) => r.assessmentId !== assessmentId),
    }));

  const updateAnnouncement = (annId: string, patch: Partial<Omit<Announcement, "_id" | "createdAt">>) =>
    setState((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) => (a._id === annId ? { ...a, ...patch } : a)),
    }));

  const updateGuestLecture = (
    lectureId: string,
    patch: Partial<Omit<GuestLecture, "_id" | "createdAt" | "attendedStudentIds">>
  ) =>
    setState((prev) => ({
      ...prev,
      guestLectures: prev.guestLectures.map((g) => (g._id === lectureId ? { ...g, ...patch } : g)),
    }));

  const updateCertificate = (certId: string, patch: Partial<Pick<Certificate, "grade" | "ceremonyDate">>) => {
    setState((prev) => ({
      ...prev,
      certificates: prev.certificates.map((c) => (c._id === certId ? { ...c, ...patch } : c)),
    }));
    const cert = state.certificates.find((c) => c._id === certId);
    if (cert) log("certificate", certId, "updated", `Updated ${cert.certificateNo}: ${Object.keys(patch).join(", ")}`);
  };

  const revokeCertificate = (certId: string) => {
    const cert = state.certificates.find((c) => c._id === certId);
    setState((prev) => ({ ...prev, certificates: prev.certificates.filter((c) => c._id !== certId) }));
    if (cert) log("certificate", certId, "revoked", `Revoked ${cert.certificateNo}`);
  };

  const enrollStudent = (studentId: string, courseId: string, netFee: number) => {
    const course = state.courses.find((c) => c._id === courseId);
    if (!course || state.enrollments.some((e) => e.studentId === studentId && e.courseId === courseId)) return null;
    const enrollment: Enrollment = {
      _id: timeId("enr"),
      studentId,
      courseId,
      enrolledAt: new Date().toISOString(),
      amountPaid: 0,
      paymentMode: "Pay Later",
      receiptNo: "",
      courseFee: course.offerPrice,
      discount: Math.max(0, course.offerPrice - netFee),
      netFee,
    };
    setState((prev) => ({ ...prev, enrollments: [enrollment, ...prev.enrollments] }));
    return enrollment;
  };

  const updateAcademy = (patch: Partial<AcademySettings>) => {
    setState((prev) => ({ ...prev, academy: { ...prev.academy, ...patch } }));
    log("settings", "academy", "updated", `Changed academy details: ${Object.keys(patch).join(", ")}`);
  };

  const updateLanding = (patch: Partial<LandingContent>) =>
    setState((prev) => ({ ...prev, landing: { ...prev.landing, ...patch } }));

  const courseById = useMemo(() => indexById(state.courses), [state.courses]);
  // Progress counts published lessons only (drafts are invisible to students).
  const lessonsByCourse = useMemo(
    () => groupBy(state.lessons.filter(isPublished), (l) => l.courseId),
    [state.lessons]
  );
  const studentLessons = useMemo(() => state.lessons.filter(isPublished), [state.lessons]);
  const feesByStudent = useMemo(() => groupBy(state.fees, (f) => f.studentId), [state.fees]);
  const attendanceByStudent = useMemo(
    () => groupBy(state.attendance, (a) => a.studentId),
    [state.attendance]
  );
  const enrollmentsByStudent = useMemo(
    () => groupBy(state.enrollments, (e) => e.studentId),
    [state.enrollments]
  );

  const batchCourseId = (batchId: string) => batchById.get(batchId)?.assignedCourseIds?.[0];

  // One progress view per student, built from the collections (the API returns the same shape).
  const progressByStudent = useMemo(() => {
    const map = new Map<string, StudentProgress>();
    const get = (id: string) => {
      let p = map.get(id);
      if (!p) {
        p = {
          completedLessonIds: [],
          completedStepIds: [],
          lessonProgress: {},
          bookmarkedLessonIds: [],
          lessonNotes: {},
          readNotificationIds: [],
          activityDates: [],
          unlockedModuleOverrides: [],
          lockedModuleOverrides: [],
        };
        map.set(id, p);
      }
      return p;
    };
    for (const row of state.lessonProgress) {
      const p = get(row.studentId);
      if (row.completedAt) p.completedLessonIds.push(row.lessonId);
      row.completedSteps.forEach((step) => p.completedStepIds.push(`${row.lessonId}:${step}`));
      p.lessonProgress[row.lessonId] = {
        step: row.step,
        watchedPercent: row.watchedPercent,
        positionSec: row.positionSec,
        updatedAt: row.updatedAt,
      };
    }
    for (const b of [...state.bookmarks].sort((x, y) => y.createdAt.localeCompare(x.createdAt))) get(b.studentId).bookmarkedLessonIds.push(b.lessonId);
    for (const n of state.lessonNotes) get(n.studentId).lessonNotes[n.lessonId] = { text: n.text, updatedAt: n.updatedAt };
    for (const d of state.activityDays) get(d.studentId).activityDates.push(d.date);
    for (const o of state.moduleOverrides) {
      const p = get(o.studentId);
      (o.action === "unlock" ? p.unlockedModuleOverrides : p.lockedModuleOverrides).push(o.moduleId);
    }
    const studentByAccount = new Map(state.accounts.filter((a) => a.studentId).map((a) => [a._id, a.studentId as string]));
    for (const r of state.notificationReads) {
      const sid = studentByAccount.get(r.userId);
      if (sid) get(sid).readNotificationIds.push(r.notificationId);
    }
    return map;
  }, [state.lessonProgress, state.bookmarks, state.lessonNotes, state.activityDays, state.moduleOverrides, state.notificationReads, state.accounts]);

  const getStudentProgress = (studentId: string): StudentProgress => progressByStudent.get(studentId) ?? EMPTY_PROGRESS;

  const getStudentBatchIds = (studentId: string) => studentBatchIds(state.enrollments, studentId);

  const getStudentBatch = (studentId: string, courseId?: string) => {
    const mine = (enrollmentsByStudent.get(studentId) || []).filter((e) => e.batchId && (!courseId || e.courseId === courseId));
    return mine.map((e) => batchById.get(e.batchId as string)).find(Boolean);
  };

  const getBatchStudents = (batchId: string, activeOnly = false) =>
    studentsInBatch(state.students, state.enrollments, batchId, activeOnly);

  const getStudentRefunds = (studentId: string) => state.refunds.filter((r) => r.studentId === studentId);

  const getStudentAttendanceRate = (studentId: string, courseId?: string) => {
    const recs = (attendanceByStudent.get(studentId) || []).filter((a) => {
      const cId = a.courseId || batchCourseId(a.batchId);
      if (courseId) return cId === courseId;
      const course = cId ? courseById.get(cId) : undefined;
      return !course || requiresAttendance(course);
    });
    if (recs.length === 0) return null;
    const presentCount = recs.filter(
      (a) => a.status === "present" || a.status === "late"
    ).length;
    return Math.round((presentCount / recs.length) * 100);
  };

  const getStudentCourseIds = (studentId: string) => {
    const enrolled = (enrollmentsByStudent.get(studentId) || []).map((e) => e.courseId);
    return Array.from(new Set(enrolled));
  };

  const isStudentEnrolledInCourse = (studentId: string, courseId: string) =>
    getStudentCourseIds(studentId).includes(courseId);

  const studentHasAttendance = (studentId: string) =>
    getStudentCourseIds(studentId).some((id) => {
      const c = courseById.get(id);
      return Boolean(c && requiresAttendance(c));
    });

  /** Completed lessons ÷ lessons in the course (each lesson is one curriculum topic). */
  const getCourseProgress = (studentId: string, courseId: string) => {
    const stu = studentById.get(studentId);
    const courseLessons = lessonsByCourse.get(courseId) || [];
    const totalLessons = courseLessons.length;
    if (!stu || totalLessons === 0) {
      return { completedLessons: 0, totalLessons, percentage: 0 };
    }
    const completedSet = new Set(getStudentProgress(studentId).completedLessonIds);
    const completedLessons = courseLessons.filter((l) => completedSet.has(l._id)).length;
    return {
      completedLessons,
      totalLessons,
      percentage: Math.min(100, Math.round((completedLessons / totalLessons) * 100)),
    };
  };

  /** Fees for one course: the enrolment's net fee minus successful payments for that course. */
  const getCourseFeeSummary = (studentId: string, courseId: string): CourseFeeSummary => {
    const enrollments = enrollmentsByStudent.get(studentId) || [];
    const enrollment = enrollments.find((e) => e.courseId === courseId);
    const course = courseById.get(courseId);
    const netFee = enrollment?.netFee ?? course?.offerPrice ?? 0;
    const payments = (feesByStudent.get(studentId) || []).filter((f) => f.courseId === courseId);
    const paidIds = new Set(payments.filter(countsAsPaid).map((f) => f._id));
    // Refunds come off what was paid, so the money is owed again.
    const paid =
      payments.filter(countsAsPaid).reduce((sum, f) => sum + f.amount, 0) - refundedAmount(state.refunds, paidIds);
    const due = Math.max(0, netFee - paid);
    return {
      courseId,
      enrollmentId: enrollment?._id,
      netFee,
      paid,
      due,
      // A ₹0 course (free or full scholarship) counts as paid.
      status: due === 0 ? "paid" : paid > 0 ? "partial" : "unpaid",
      payments,
    };
  };

  const getStudentFeeSummary = (studentId: string) => {
    const summaries = getStudentCourseIds(studentId).map((id) => getCourseFeeSummary(studentId, id));
    const totalCourseFee = summaries.reduce((s, x) => s + x.netFee, 0);
    const paidFee = summaries.reduce((s, x) => s + x.paid, 0);
    const pendingDue = summaries.reduce((s, x) => s + x.due, 0);
    return { totalCourseFee, paidFee, pendingDue };
  };

  const getStudentRiskFlags = (studentId: string) => {
    const stu = studentById.get(studentId);
    if (!stu || stu.status !== "active") return [];
    const flags: { key: string; label: string }[] = [];
    const courseIds = getStudentCourseIds(studentId);
    const scheduled = courseIds.filter((id) => {
      const c = courseById.get(id);
      return c && requiresAttendance(c);
    });
    if (scheduled.length > 0 && studentHasAttendance(studentId)) {
      const rate = getStudentAttendanceRate(studentId);
      if (rate !== null && rate < state.academy.certificateAttendancePercent) flags.push({ key: "attendance", label: `Attendance ${rate}%` });
    }
    const enrollments = enrollmentsByStudent.get(studentId) || [];
    const overdue = courseIds.some((id) => {
      const due = getCourseFeeSummary(studentId, id).due;
      const enrolledAt = enrollments.find((e) => e.courseId === id)?.enrolledAt ?? stu.joinedAt;
      return due > 0 && daysSince(enrolledAt) > 30;
    });
    if (overdue) flags.push({ key: "fees", label: "Fee overdue" });
    const lastActive = [...getStudentProgress(studentId).activityDates].sort().pop();
    if (courseIds.length > 0 && (!lastActive || daysSince(lastActive) > 14)) {
      flags.push({ key: "inactive", label: lastActive ? "Inactive 14+ days" : "No activity yet" });
    }
    const revision = state.submissions.some((s) => s.studentId === studentId && s.status === "needs_revision");
    if (revision) flags.push({ key: "practical", label: "Practical needs changes" });
    return flags;
  };

  /** Main course for certificates: first offline/live course, else the first course. */
  const defaultCertificateCourseId = (studentId: string) => {
    const ids = getStudentCourseIds(studentId);
    return (
      ids.find((id) => {
        const c = courseById.get(id);
        return c && requiresAttendance(c);
      }) || ids[0] || ""
    );
  };

  const getStudentCertificates = (studentId: string) =>
    state.certificates.filter((c) => c.studentId === studentId);

  // The FETA certificate rules, checked per course. Attendance only for offline/live courses.
  const getCertificateStatus = (studentId: string, courseId?: string): CertificateStatus => {
    const targetId = courseId || defaultCertificateCourseId(studentId);
    const course = courseById.get(targetId);
    const certificate = state.certificates.find(
      (c) => c.studentId === studentId && c.courseId === targetId
    );
    const rate = getStudentAttendanceRate(studentId, targetId);
    const fee = getCourseFeeSummary(studentId, targetId);
    const courseModuleIds = new Set(
      state.modules.filter((m) => m.courseId === targetId).map((m) => m._id)
    );
    const quizModules = state.modules.filter(
      (m) =>
        m.courseId === targetId &&
        state.quizzes.some((q) => q.moduleId === m._id && q.questions.length > 0)
    );
    const passed = quizModules.filter((m) =>
      state.quizAttempts.some((a) => a.studentId === studentId && a.moduleId === m._id && a.passed)
    ).length;
    const subs = state.submissions.filter(
      (x) => x.studentId === studentId && courseModuleIds.has(x.moduleId)
    );
    const openSubs = subs.filter((x) => x.status !== "approved").length;
    // Courses built without quizzes or practical tasks don't block the certificate on them.
    const practicalLessons = (lessonsByCourse.get(targetId) || []).filter((l) => Boolean(l.practicalPrompt));
    const hasPracticals = practicalLessons.length > 0;
    const approvedLessonIds = new Set(subs.filter((x) => x.status === "approved").map((x) => x.lessonId));
    const approvedPracticalsCount = practicalLessons.filter((l) => approvedLessonIds.has(l._id)).length;
    const allPracticalsApproved = hasPracticals
      ? approvedPracticalsCount === practicalLessons.length
      : openSubs === 0;

    const checks: CertificateCheck[] = [
      ...(course && requiresAttendance(course)
        ? [
            {
              key: "attendance" as const,
              label: `${state.academy.certificateAttendancePercent}%+ attendance`,
              met: rate !== null && rate >= state.academy.certificateAttendancePercent,
              detail: rate === null ? "No classes marked yet" : `${rate}% so far`,
            },
          ]
        : []),
      {
        key: "quizzes",
        label: "All module quizzes passed",
        met: passed === quizModules.length,
        detail: quizModules.length === 0 ? "No quizzes in this course" : `${passed} of ${quizModules.length} passed`,
      },
      {
        key: "practicals",
        label: "Practicals completed & approved",
        met: allPracticalsApproved,
        detail:
          !hasPracticals && subs.length === 0
            ? "No practicals in this course"
            : hasPracticals
            ? `${approvedPracticalsCount} of ${practicalLessons.length} approved`
            : `${openSubs} awaiting review or changes`,
      },
      {
        key: "fees",
        label: "Course fees cleared",
        met: fee.due === 0,
        detail: fee.netFee === 0 ? "No fee for this course" : fee.due === 0 ? "All paid" : `₹${fee.due.toLocaleString("en-IN")} pending`,
      },
    ];
    const metCount = checks.filter((c) => c.met).length;
    return {
      courseId: targetId || undefined,
      offered: course?.certificateEnabled !== false,
      checks,
      // An issued certificate stays valid even if data changes later.
      // Without an enrolled course there is nothing to certify.
      eligible:
        Boolean(certificate) ||
        (Boolean(course) &&
          course?.certificateEnabled !== false &&
          isStudentEnrolledInCourse(studentId, targetId) &&
          metCount === checks.length),
      metCount,
      certificate,
    };
  };

  const exportStateJson = () => JSON.stringify({ ...state, session: null }, null, 2);

  const importStateJson = (raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw) as Partial<LMSState>;
      if (
        !Array.isArray(parsed.courses) ||
        !Array.isArray(parsed.students) ||
        !Array.isArray(parsed.batches)
      ) {
        return { ok: false, error: "Invalid FETA LMS backup file structure." };
      }
      setState((prev) => ({ ...normalizeState(parsed, prev), session: prev.session }));
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not parse JSON backup file." };
    }
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState((prev) => ({ ...defaultState, session: prev.session }));
  };

  const role: UserRole | "guest" = !currentUser ? "guest" : currentUser.role === "student" ? "student" : "admin";
  const activeProgress = getStudentProgress(activeStudent._id);

  return (
    <LMSContext.Provider
      value={{
        ...state,
        ...authActions,
        ...learningActions,
        ...adminActions,
        role,
        currentUser,
        secondStepPending,
        activeProgress,
        getStudentProgress,
        getStudentBatch,
        getStudentBatchIds,
        getBatchStudents,
        getStudentRefunds,
        getPracticalDueDate,
        // Students never see draft lessons; the admin panel sees everything.
        lessons: role === "student" ? studentLessons : state.lessons,
        hydrated,
        applyServerCatalogue,
        applyServerWebsite,
        applyServerRecords,
        applyServerPeople,
        upsertServerPeople,
        applyServerLearning,
        upsertServerLearning,
        applyServerChanges,
        activeStudent,
        registerStudent,
        setAttendanceStatus,
        markAllPresent,
        addFeePayment,
        payFullOnline,
        addCategory,
        updateCategory,
        deleteCategory,
        moveCategory,
        activeFaculty,
        addFaculty,
        updateFaculty,
        deleteFaculty,
        setFacultyAssignments,
        getFacultyCourses,
        getFacultyBatches,
        addLevel,
        updateLevel,
        deleteLevel,
        moveLevel,
        logFeeReminder,
        addStudentNote,
        getStudentRiskFlags,
        joinLiveSession,
        leaveLiveSession,
        finalizeLiveSession,
        addLiveSession,
        updateLiveSession,
        deleteLiveSession,
        getSyllabus: syllabusIndex.getSyllabus,
        getCurriculumDay: syllabusIndex.getCurriculumDay,
        getModuleCurriculum: syllabusIndex.getModuleCurriculum,
        updateSyllabus,
        saveCurriculumDay,
        deleteCurriculumDay,
        addAssessment,
        updateAssessment,
        deleteAssessment,
        updateAnnouncement,
        updateGuestLecture,
        updateFeePayment,
        updateCertificate,
        revokeCertificate,
        enrollStudent,
        updateAcademy,
        updateLanding,
        addCourse,
        updateCourse,
        deleteCourse,
        toggleCoursePublish,
        addBatch,
        updateBatch,
        deleteBatch,
        addModule,
        updateModule,
        deleteModule,
        addQuizQuestion,
        updateQuizQuestion,
        deleteQuizQuestion,
        updateQuizSettings,
        addLesson,
        updateLesson,
        deleteLesson,
        updateStudent,
        deleteStudent,
        updateModuleRule,
        isModuleUnlockedForStudent,
        getQuizAccess,
        resetQuizAttempts,
        submitQuizAttempt,
        submitPractical,
        reviewSubmission,
        resubmitPractical,
        updateBatchHolidays,
        updateStudentProfile,
        issueCertificate,
        gradeAssessment,
        addGuestLecture,
        toggleGuestLectureAttendance,
        deleteGuestLecture,
        createSupportTicket,
        updateSupportTicket,
        addEnquiry,
        updateEnquiry,
        deleteEnquiry,
        purchaseCourse,
        addAnnouncement,
        addReel,
        updateReel,
        deleteReel,
        toggleReelPublish,
        addFaq,
        updateFaq,
        deleteFaq,
        addRoadmapStep,
        updateRoadmapStep,
        deleteRoadmapStep,
        deleteAnnouncement,
        deleteFeePayment,
        getStudentAttendanceRate,
        getCertificateStatus,
        getStudentCertificates,
        getCourseFeeSummary,
        studentHasAttendance,
        getStudentCourseIds,
        isStudentEnrolledInCourse,
        getCourseProgress,
        getStudentFeeSummary,
        exportStateJson,
        importStateJson,
        resetDemoData,
      }}
    >
      {children}
    </LMSContext.Provider>
  );
}

export function useLMS() {
  const ctx = useContext(LMSContext);
  if (!ctx) throw new Error("useLMS must be used inside LMSProvider");
  return ctx;
}
