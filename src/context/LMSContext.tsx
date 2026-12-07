"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  Announcement,
  AttendanceRecord,
  AttendanceStatus,
  Batch,
  Course,
  CourseModule,
  Enrollment,
  FAQItem,
  FeePayment,
  HeroConfig,
  Lesson,
  PaymentMode,
  PracticalSubmission,
  Quiz,
  QuizAttempt,
  Reel,
  RoadmapStep,
  Student,
  SubmissionStatus,
  UnlockRule,
  UserRole,
  initialAnnouncements,
  initialAttendance,
  initialBatches,
  initialCourses,
  initialEnrollments,
  initialFaqs,
  initialFees,
  initialHeroConfig,
  initialLessons,
  initialModules,
  initialQuizAttempts,
  initialQuizzes,
  initialReels,
  initialRoadmap,
  initialStudents,
  initialSubmissions,
} from "@/data";

interface LMSState {
  role: UserRole;
  activeStudentId: string;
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
  reels: Reel[];
  heroConfig: HeroConfig;
  faqs: FAQItem[];
  roadmap: RoadmapStep[];
}

const STORAGE_KEY = "feta_lms_state_v13";

const defaultState: LMSState = {
  role: "admin",
  activeStudentId: "stu_01",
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
  reels: initialReels,
  heroConfig: initialHeroConfig,
  faqs: initialFaqs,
  roadmap: initialRoadmap,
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
  batchId: string;
  courseId?: string;
  totalFee: number;
  initialPayment: number;
  paymentMode: PaymentMode;
}

interface LMSContextValue extends LMSState {
  hydrated: boolean;
  activeStudent: Student;
  setRole: (role: UserRole) => void;
  setActiveStudentId: (id: string) => void;
  registerStudent: (input: RegisterStudentInput) => { student: Student; receiptNo?: string };
  setAttendanceStatus: (
    studentId: string,
    batchId: string,
    date: string,
    status: AttendanceStatus
  ) => void;
  markAllPresent: (batchId: string, date: string) => void;
  addFeePayment: (input: {
    studentId: string;
    amount: number;
    mode: PaymentMode;
    referenceId: string;
    note: string;
    courseId?: string;
  }) => FeePayment;
  addCourse: (input: Omit<Course, "_id" | "createdAt" | "slug">) => Course;
  updateCourse: (courseId: string, patch: Partial<Omit<Course, "_id" | "createdAt">>) => void;
  deleteCourse: (courseId: string) => void;
  toggleCoursePublish: (courseId: string) => void;
  addBatch: (input: Omit<Batch, "_id" | "createdAt" | "assignedCourseIds"> & { assignedCourseIds?: string[] }) => Batch;
  updateBatch: (batchId: string, patch: Partial<Omit<Batch, "_id" | "createdAt">>) => void;
  deleteBatch: (batchId: string) => void;
  toggleBatchCourse: (batchId: string, courseId: string) => void;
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
  updateQuizSettings: (quizId: string, passingScore: number, timeLimitMinutes: number) => void;
  addLesson: (input: Omit<Lesson, "_id" | "createdAt">) => Lesson;
  updateLesson: (lessonId: string, patch: Partial<Omit<Lesson, "_id" | "createdAt">>) => void;
  deleteLesson: (lessonId: string) => void;
  updateStudent: (studentId: string, patch: Partial<Pick<Student, "name" | "phone" | "email" | "city" | "education" | "batchId" | "status" | "totalFee">>) => void;
  deleteStudent: (studentId: string) => void;
  updateModuleRule: (moduleId: string, unlockRule: UnlockRule, passingScore?: number) => void;
  toggleStudentModuleOverride: (studentId: string, moduleId: string, action: "unlock" | "lock" | "clear") => void;
  toggleLessonComplete: (studentId: string, lessonId: string) => void;
  markStepComplete: (
    studentId: string,
    lessonId: string,
    stepKey: string,
    allLessonStepKeys: string[]
  ) => void;
  isModuleUnlockedForStudent: (moduleId: string, studentId: string) => {
    unlocked: boolean;
    reason: string;
  };
  submitQuizAttempt: (
    studentId: string,
    quizId: string,
    answers: number[]
  ) => {
    attempt: QuizAttempt;
    unlockedNextModule?: CourseModule;
  };
  submitPractical: (input: {
    studentId: string;
    lessonId: string;
    moduleId: string;
    projectUrl: string;
    notes: string;
  }) => PracticalSubmission;
  reviewSubmission: (
    submissionId: string,
    status: SubmissionStatus,
    feedback: string
  ) => void;
  purchaseCourse: (input: {
    studentId: string;
    courseId: string;
    amount: number;
    paymentMode: PaymentMode;
    couponUsed?: string;
  }) => { enrollment: Enrollment; payment: FeePayment };
  addAnnouncement: (input: Omit<Announcement, "_id" | "createdAt">) => Announcement;
  addReel: (input: Omit<Reel, "_id" | "createdAt">) => Reel;
  updateReel: (reelId: string, patch: Partial<Omit<Reel, "_id" | "createdAt">>) => void;
  deleteReel: (reelId: string) => void;
  toggleReelPublish: (reelId: string) => void;
  updateHeroConfig: (patch: Partial<HeroConfig>) => void;
  addFaq: (input: Omit<FAQItem, "_id" | "createdAt">) => FAQItem;
  updateFaq: (faqId: string, patch: Partial<Omit<FAQItem, "_id" | "createdAt">>) => void;
  deleteFaq: (faqId: string) => void;
  addRoadmapStep: (input: Omit<RoadmapStep, "_id" | "createdAt">) => RoadmapStep;
  updateRoadmapStep: (stepId: string, patch: Partial<Omit<RoadmapStep, "_id" | "createdAt">>) => void;
  deleteRoadmapStep: (stepId: string) => void;
  deleteAnnouncement: (annId: string) => void;
  deleteFeePayment: (feeId: string) => void;
  getStudentPaidAmount: (studentId: string) => number;
  /** null when no class has been marked yet (shown as "—", not 100%). */
  getStudentAttendanceRate: (studentId: string) => number | null;
  getCertificateStatus: (studentId: string) => { checks: CertificateCheck[]; eligible: boolean; metCount: number };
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
    coursePurchases: FeePayment[];
  };
  resetDemoData: () => void;
}

const LMSContext = createContext<LMSContextValue | null>(null);

// Id/reference helpers live outside the component so they're never treated as render-time work.
const timeId = (prefix: string) => `${prefix}_${Date.now()}`;
const shortRef = () => Date.now().toString().slice(-6);

/** Next free number for a prefix like "FETA-2027-" (max existing + 1, so deletions never cause repeats). */
function nextSequence(existing: string[], prefix: string, start: number, pad = 0) {
  const max = existing
    .filter((v) => v.startsWith(prefix))
    .map((v) => Number(v.slice(prefix.length)))
    .filter((n) => Number.isFinite(n))
    .reduce((m, n) => Math.max(m, n), start);
  return `${prefix}${String(max + 1).padStart(pad, "0")}`;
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

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<LMSState>;
          const normalizedCourses = (parsed.courses || initialCourses).map((c) => ({
            ...c,
            deliveryMode:
              c.deliveryMode ||
              (c._id.startsWith("course_01") ||
              c._id.startsWith("course_02") ||
              c._id.startsWith("course_03")
                ? "offline"
                : "online"),
            progressionMode: c.progressionMode || "sequential",
          }));
          const normalizedStudents = (parsed.students || initialStudents).map((s) => ({
            ...s,
            completedStepIds: s.completedStepIds || [],
          }));
          setState((prev) => ({
            ...prev,
            ...parsed,
            courses: normalizedCourses,
            students: normalizedStudents,
          }));
        }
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

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state, hydrated]);

  const activeStudent =
    state.students.find((s) => s._id === state.activeStudentId) || state.students[0];

  const setRole = useCallback(
    (role: UserRole) =>
      setState((prev) => (prev.role === role ? prev : { ...prev, role })),
    []
  );
  const setActiveStudentId = useCallback(
    (activeStudentId: string) =>
      setState((prev) =>
        prev.activeStudentId === activeStudentId
          ? prev
          : { ...prev, activeStudentId }
      ),
    []
  );

  const registerStudent = (input: RegisterStudentInput) => {
    const nextNum = state.students.length + 1;
    const regBatch = state.batches.find((b) => b._id === input.batchId);
    const rollYear = (regBatch?.startDate || new Date().toISOString()).slice(0, 4);
    const rollNo = nextSequence(state.students.map((s) => s.rollNo), `FETA-${rollYear}-`, 0, 3);
    const id = `stu_${Date.now()}`;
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
      batchId: input.batchId,
      status: "active",
      totalFee: input.totalFee,
      joinedAt: new Date().toISOString().slice(0, 10),
      completedLessonIds: [],
      completedStepIds: [],
      unlockedModuleOverrides: [],
      lockedModuleOverrides: [],
      avatarColor: colors[nextNum % colors.length],
      createdAt: new Date().toISOString(),
    };

    // The chosen program wins; otherwise the program the batch teaches.
    const targetCourseId =
      input.courseId || regBatch?.assignedCourseIds?.[0] || state.courses[0]?._id || "";
    const enrollment: Enrollment = {
      _id: `enr_${Date.now()}`,
      studentId: id,
      courseId: targetCourseId,
      enrolledAt: new Date().toISOString(),
      amountPaid: input.initialPayment,
      paymentMode: input.initialPayment > 0 ? input.paymentMode : "Pay Later",
      receiptNo: nextSequence(state.fees.map((f) => f.receiptNo), "FETA-RCP-", 1000),
    };

    let newPayment: FeePayment | null = null;
    if (input.initialPayment > 0) {
      newPayment = {
        _id: `fee_${Date.now()}`,
        receiptNo: enrollment.receiptNo,
        studentId: id,
        courseId: targetCourseId,
        amount: input.initialPayment,
        mode: input.paymentMode,
        referenceId: `${input.paymentMode.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
        note: "Admission Registration Fee",
        paidAt: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };
    }

    setState((prev) => ({
      ...prev,
      students: [student, ...prev.students],
      enrollments: [enrollment, ...prev.enrollments],
      fees: newPayment ? [newPayment, ...prev.fees] : prev.fees,
    }));

    return { student, receiptNo: newPayment?.receiptNo };
  };

  const setAttendanceStatus = (
    studentId: string,
    batchId: string,
    date: string,
    status: AttendanceStatus
  ) => {
    setState((prev) => {
      const idx = prev.attendance.findIndex(
        (a) => a.studentId === studentId && a.batchId === batchId && a.date === date
      );
      if (idx >= 0) {
        const updated = [...prev.attendance];
        updated[idx] = { ...updated[idx], status };
        return { ...prev, attendance: updated };
      }
      const record: AttendanceRecord = {
        _id: `att_${Date.now()}_${studentId}`,
        studentId,
        batchId,
        date,
        status,
        markedBy: "Admin",
        createdAt: new Date().toISOString(),
      };
      return { ...prev, attendance: [record, ...prev.attendance] };
    });
  };

  const markAllPresent = (batchId: string, date: string) => {
    setState((prev) => {
      const batchStudents = prev.students.filter((s) => s.batchId === batchId);
      const filtered = prev.attendance.filter(
        (a) => !(a.batchId === batchId && a.date === date)
      );
      const newRecords: AttendanceRecord[] = batchStudents.map((s) => ({
        _id: `att_${Date.now()}_${s._id}`,
        studentId: s._id,
        batchId,
        date,
        status: "present",
        markedBy: "Admin",
        createdAt: new Date().toISOString(),
      }));
      return { ...prev, attendance: [...newRecords, ...filtered] };
    });
  };

  const addFeePayment = (input: {
    studentId: string;
    amount: number;
    mode: PaymentMode;
    referenceId: string;
    note: string;
    courseId?: string;
  }) => {
    const payment: FeePayment = {
      _id: timeId("fee"),
      receiptNo: nextSequence(state.fees.map((f) => f.receiptNo), "FETA-RCP-", 1000),
      studentId: input.studentId,
      courseId: input.courseId || getStudentCourseIds(input.studentId)[0],
      amount: input.amount,
      mode: input.mode,
      referenceId: input.referenceId || `REF-${shortRef()}`,
      note: input.note || "Installment Payment",
      paidAt: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, fees: [payment, ...prev.fees] }));
    return payment;
  };

  const addCourse = (input: Omit<Course, "_id" | "createdAt" | "slug">) => {
    const slug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const course: Course = {
      ...input,
      _id: `course_${Date.now()}`,
      slug,
      createdAt: new Date().toISOString(),
    };
    const defaultModule: CourseModule = {
      _id: `mod_${Date.now()}`,
      courseId: course._id,
      order: 1,
      title: "Module 1: Getting Started",
      description: "Foundational concepts and practical setup for this course.",
      dayRange: "Days 1 – 7",
      unlockRule: "open",
      passingScore: 70,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      courses: [course, ...prev.courses],
      modules: [...prev.modules, defaultModule],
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
      _id: `les_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, lessons: [...prev.lessons, lesson] }));
    return lesson;
  };

  const updateModuleRule = (
    moduleId: string,
    unlockRule: UnlockRule,
    passingScore?: number
  ) => {
    setState((prev) => ({
      ...prev,
      modules: prev.modules.map((m) =>
        m._id === moduleId
          ? {
              ...m,
              unlockRule,
              passingScore: passingScore ?? m.passingScore,
            }
          : m
      ),
    }));
  };

  const toggleStudentModuleOverride = (
    studentId: string,
    moduleId: string,
    action: "unlock" | "lock" | "clear"
  ) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s._id !== studentId) return s;
        const unlocked = s.unlockedModuleOverrides.filter((id) => id !== moduleId);
        const locked = s.lockedModuleOverrides.filter((id) => id !== moduleId);
        if (action === "unlock") unlocked.push(moduleId);
        if (action === "lock") locked.push(moduleId);
        return {
          ...s,
          unlockedModuleOverrides: unlocked,
          lockedModuleOverrides: locked,
        };
      }),
    }));
  };

  const toggleLessonComplete = (studentId: string, lessonId: string) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s._id !== studentId) return s;
        const exists = s.completedLessonIds.includes(lessonId);
        return {
          ...s,
          completedLessonIds: exists
            ? s.completedLessonIds.filter((id) => id !== lessonId)
            : [...s.completedLessonIds, lessonId],
        };
      }),
    }));
  };

  const markStepComplete = (
    studentId: string,
    lessonId: string,
    stepKey: string,
    allLessonStepKeys: string[]
  ) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s._id !== studentId) return s;
        const nextSteps = s.completedStepIds.includes(stepKey)
          ? s.completedStepIds
          : [...s.completedStepIds, stepKey];
        const allStepsDone =
          allLessonStepKeys.length > 0 &&
          allLessonStepKeys.every((k) => nextSteps.includes(k));
        const nextLessons =
          allStepsDone && !s.completedLessonIds.includes(lessonId)
            ? [...s.completedLessonIds, lessonId]
            : s.completedLessonIds;
        return {
          ...s,
          completedStepIds: nextSteps,
          completedLessonIds: nextLessons,
        };
      }),
    }));
  };

  const isModuleUnlockedForStudent = (moduleId: string, studentId: string) => {
    const mod = state.modules.find((m) => m._id === moduleId);
    const stu = state.students.find((s) => s._id === studentId);
    if (!mod || !stu) return { unlocked: false, reason: "Module not found" };

    if (stu.lockedModuleOverrides.includes(moduleId)) {
      return { unlocked: false, reason: "Manually locked by Admin" };
    }
    if (stu.unlockedModuleOverrides.includes(moduleId)) {
      return { unlocked: true, reason: "Unlocked by Admin" };
    }
    if (mod.unlockRule === "open") {
      return { unlocked: true, reason: "Open access" };
    }
    if (mod.unlockRule === "manual_locked") {
      return { unlocked: false, reason: "Locked by Admin for this batch" };
    }
    if (mod.unlockRule === "quiz_gated" && mod.prerequisiteModuleId) {
      const prereq = state.modules.find((m) => m._id === mod.prerequisiteModuleId);
      const passed = state.quizAttempts.some(
        (qa) =>
          qa.studentId === studentId &&
          qa.moduleId === mod.prerequisiteModuleId &&
          qa.passed
      );
      if (passed) {
        return { unlocked: true, reason: "Prerequisite quiz passed" };
      }
      return {
        unlocked: false,
        reason: `Pass ${prereq ? prereq.title.split(":")[0] : "previous"} Quiz (${mod.passingScore}%+) to unlock`,
      };
    }
    if (mod.unlockRule === "completion_gated" && mod.prerequisiteModuleId) {
      const prereqLessons = state.lessons.filter(
        (l) => l.moduleId === mod.prerequisiteModuleId
      );
      const allDone = prereqLessons.every((l) =>
        stu.completedLessonIds.includes(l._id)
      );
      if (allDone) {
        return { unlocked: true, reason: "Previous module completed" };
      }
      return {
        unlocked: false,
        reason: "Complete all lessons in the previous module to unlock",
      };
    }
    return { unlocked: true, reason: "Unlocked" };
  };

  const submitQuizAttempt = (
    studentId: string,
    quizId: string,
    answers: number[]
  ) => {
    const quiz = state.quizzes.find((q) => q._id === quizId)!;
    let score = 0;
    quiz.questions.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) score += 1;
    });
    const percentage = Math.round((score / quiz.questions.length) * 100);
    const passed = percentage >= quiz.passingScore;
    const attempt: QuizAttempt = {
      _id: `qa_${Date.now()}`,
      studentId,
      quizId,
      moduleId: quiz.moduleId,
      score,
      totalQuestions: quiz.questions.length,
      percentage,
      passed,
      attemptedAt: new Date().toISOString(),
    };

    const nextModule = passed
      ? state.modules.find(
          (m) =>
            m.courseId === quiz.courseId && m.prerequisiteModuleId === quiz.moduleId
        )
      : undefined;

    setState((prev) => ({
      ...prev,
      quizAttempts: [attempt, ...prev.quizAttempts],
    }));

    return { attempt, unlockedNextModule: nextModule };
  };

  const submitPractical = (input: {
    studentId: string;
    lessonId: string;
    moduleId: string;
    projectUrl: string;
    notes: string;
  }) => {
    const submission: PracticalSubmission = {
      _id: `sub_${Date.now()}`,
      ...input,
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
        s._id === submissionId ? { ...s, status, adminFeedback: feedback } : s
      ),
    }));
  };

  const purchaseCourse = (input: {
    studentId: string;
    courseId: string;
    amount: number;
    paymentMode: PaymentMode;
    couponUsed?: string;
  }) => {
    const receiptNo = nextSequence(state.fees.map((f) => f.receiptNo), "FETA-RCP-", 1000);
    const enrollment: Enrollment = {
      _id: `enr_${Date.now()}`,
      studentId: input.studentId,
      courseId: input.courseId,
      enrolledAt: new Date().toISOString(),
      amountPaid: input.amount,
      couponUsed: input.couponUsed,
      paymentMode: input.paymentMode,
      receiptNo,
    };
    const course = state.courses.find((c) => c._id === input.courseId);
    const payment: FeePayment = {
      _id: `fee_${Date.now()}`,
      receiptNo,
      studentId: input.studentId,
      courseId: input.courseId,
      amount: input.amount,
      mode: input.paymentMode,
      referenceId: `${input.paymentMode.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
      note: `Course Purchase: ${course?.title || input.courseId}`,
      paidAt: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      enrollments: [enrollment, ...prev.enrollments],
      fees: [payment, ...prev.fees],
    }));

    return { enrollment, payment };
  };

  const addBatch = (
    input: Omit<Batch, "_id" | "createdAt" | "assignedCourseIds"> & {
      assignedCourseIds?: string[];
    }
  ) => {
    const batch: Batch = {
      ...input,
      assignedCourseIds: input.assignedCourseIds?.length
        ? input.assignedCourseIds
        : ["course_03_expert"],
      _id: `batch_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, batches: [batch, ...prev.batches] }));
    return batch;
  };

  const toggleBatchCourse = (batchId: string, courseId: string) => {
    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) => {
        if (b._id !== batchId) return b;
        const exists = (b.assignedCourseIds || []).includes(courseId);
        return {
          ...b,
          assignedCourseIds: exists
            ? b.assignedCourseIds.filter((id) => id !== courseId)
            : [...(b.assignedCourseIds || []), courseId],
        };
      }),
    }));
  };

  const addModule = (input: Omit<CourseModule, "_id" | "createdAt">) => {
    const mod: CourseModule = {
      ...input,
      _id: `mod_${Date.now()}`,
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
      _id: `q_${Date.now()}`,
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
        _id: `quiz_${Date.now()}`,
        courseId: input.courseId,
        moduleId: input.moduleId,
        title: `${mod?.title || "Module"} Assessment`,
        description: `Score ${mod?.passingScore || 70}%+ to unlock the next module.`,
        passingScore: mod?.passingScore || 70,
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
    }));
  };

  const deleteCourse = (courseId: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c._id !== courseId),
      modules: prev.modules.filter((m) => m.courseId !== courseId),
      lessons: prev.lessons.filter((l) => l.courseId !== courseId),
    }));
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
    setState((prev) => ({
      ...prev,
      batches: prev.batches.filter((b) => b._id !== batchId),
    }));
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
    setState((prev) => ({
      ...prev,
      modules: prev.modules.filter((m) => m._id !== moduleId),
      lessons: prev.lessons.filter((l) => l.moduleId !== moduleId),
      quizzes: prev.quizzes.filter((q) => q.moduleId !== moduleId),
    }));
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
    passingScore: number,
    timeLimitMinutes: number
  ) => {
    setState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((q) =>
        q._id === quizId ? { ...q, passingScore, timeLimitMinutes } : q
      ),
    }));
  };

  const updateStudent = (
    studentId: string,
    patch: Partial<
      Pick<
        Student,
        "name" | "phone" | "email" | "city" | "education" | "batchId" | "status" | "totalFee"
      >
    >
  ) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s._id === studentId ? { ...s, ...patch } : s
      ),
    }));
  };

  const deleteStudent = (studentId: string) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s._id !== studentId),
    }));
  };

  const addAnnouncement = (input: Omit<Announcement, "_id" | "createdAt">) => {
    const item: Announcement = {
      ...input,
      _id: `ann_${Date.now()}`,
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
      _id: `reel_${Date.now()}`,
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

  const updateHeroConfig = (patch: Partial<HeroConfig>) => {
    setState((prev) => ({
      ...prev,
      heroConfig: { ...prev.heroConfig, ...patch },
    }));
  };

  const addFaq = (input: Omit<FAQItem, "_id" | "createdAt">) => {
    const item: FAQItem = {
      ...input,
      _id: `faq_${Date.now()}`,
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
      _id: `road_${Date.now()}`,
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
    setState((prev) => ({
      ...prev,
      fees: prev.fees.filter((f) => f._id !== feeId),
    }));
  };

  const getStudentPaidAmount = (studentId: string) => {
    const offlineCourseIds = new Set(
      state.courses.filter((c) => c.deliveryMode === "offline").map((c) => c._id)
    );
    return state.fees
      .filter((f) => f.studentId === studentId && (!f.courseId || offlineCourseIds.has(f.courseId)))
      .reduce((sum, f) => sum + f.amount, 0);
  };

  const getStudentAttendanceRate = (studentId: string) => {
    const recs = state.attendance.filter((a) => a.studentId === studentId);
    if (recs.length === 0) return null;
    const presentCount = recs.filter(
      (a) => a.status === "present" || a.status === "late"
    ).length;
    return Math.round((presentCount / recs.length) * 100);
  };

  // A student is in the programs they enrolled in (plus online courses they bought).
  // The batch's program is only a fallback for students with no enrollment record,
  // so a 90-day student no longer also gets the 60-day course.
  const getStudentCourseIds = (studentId: string) => {
    const enrolled = state.enrollments
      .filter((e) => e.studentId === studentId)
      .map((e) => e.courseId);
    if (enrolled.length) return Array.from(new Set(enrolled));
    const stu = state.students.find((s) => s._id === studentId);
    const batch = stu ? state.batches.find((b) => b._id === stu.batchId) : undefined;
    return batch?.assignedCourseIds?.slice(0, 1) || [];
  };

  const isStudentEnrolledInCourse = (studentId: string, courseId: string) =>
    getStudentCourseIds(studentId).includes(courseId);

  const getCourseProgress = (studentId: string, courseId: string) => {
    const stu = state.students.find((s) => s._id === studentId);
    const courseLessons = state.lessons.filter((l) => l.courseId === courseId);
    const totalLessons = courseLessons.length;
    if (!stu || totalLessons === 0) {
      return { completedLessons: 0, totalLessons, percentage: 0 };
    }
    const completedLessons = courseLessons.filter((l) =>
      stu.completedLessonIds.includes(l._id)
    ).length;
    return {
      completedLessons,
      totalLessons,
      percentage: Math.round((completedLessons / totalLessons) * 100),
    };
  };

  const getStudentFeeSummary = (studentId: string) => {
    const stu = state.students.find((s) => s._id === studentId);
    const totalCourseFee = stu?.totalFee || 0;
    const paidFee = getStudentPaidAmount(studentId);
    const pendingDue = Math.max(0, totalCourseFee - paidFee);
    const onlineCourseIds = new Set(
      state.courses.filter((c) => c.deliveryMode === "online").map((c) => c._id)
    );
    const coursePurchases = state.fees.filter(
      (f) => f.studentId === studentId && f.courseId && onlineCourseIds.has(f.courseId)
    );
    return { totalCourseFee, paidFee, pendingDue, coursePurchases };
  };

  // The four conditions the FAQ promises for the FETA certificate.
  const getCertificateStatus = (studentId: string) => {
    const rate = getStudentAttendanceRate(studentId);
    const { pendingDue, totalCourseFee } = getStudentFeeSummary(studentId);
    const offlineCourse = getStudentCourseIds(studentId)
      .map((id) => state.courses.find((c) => c._id === id))
      .find((c) => c && c.deliveryMode === "offline");
    const quizModules = state.modules.filter(
      (m) =>
        m.courseId === offlineCourse?._id &&
        state.quizzes.some((q) => q.moduleId === m._id && q.questions.length > 0)
    );
    const passed = quizModules.filter((m) =>
      state.quizAttempts.some((a) => a.studentId === studentId && a.moduleId === m._id && a.passed)
    ).length;
    const subs = state.submissions.filter((x) => x.studentId === studentId);
    const openSubs = subs.filter((x) => x.status !== "approved").length;

    const checks: CertificateCheck[] = [
      {
        key: "attendance",
        label: "75%+ attendance",
        met: rate !== null && rate >= 75,
        detail: rate === null ? "No classes marked yet" : `${rate}% so far`,
      },
      {
        key: "quizzes",
        label: "All module quizzes passed",
        met: quizModules.length > 0 && passed === quizModules.length,
        detail: `${passed} of ${quizModules.length} passed`,
      },
      {
        key: "practicals",
        label: "Practicals completed & approved",
        met: subs.length > 0 && openSubs === 0,
        detail:
          subs.length === 0
            ? "Nothing submitted yet"
            : openSubs === 0
            ? `${subs.length} approved`
            : `${openSubs} awaiting review or changes`,
      },
      {
        key: "fees",
        label: "Course fees cleared",
        met: totalCourseFee > 0 && pendingDue === 0,
        detail: pendingDue === 0 ? "All paid" : `₹${pendingDue.toLocaleString("en-IN")} pending`,
      },
    ];
    const metCount = checks.filter((c) => c.met).length;
    return { checks, eligible: metCount === checks.length, metCount };
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState);
  };

  return (
    <LMSContext.Provider
      value={{
        ...state,
        hydrated,
        activeStudent,
        setRole,
        setActiveStudentId,
        registerStudent,
        setAttendanceStatus,
        markAllPresent,
        addFeePayment,
        addCourse,
        updateCourse,
        deleteCourse,
        toggleCoursePublish,
        addBatch,
        updateBatch,
        deleteBatch,
        toggleBatchCourse,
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
        toggleStudentModuleOverride,
        toggleLessonComplete,
        markStepComplete,
        isModuleUnlockedForStudent,
        submitQuizAttempt,
        submitPractical,
        reviewSubmission,
        purchaseCourse,
        addAnnouncement,
        addReel,
        updateReel,
        deleteReel,
        toggleReelPublish,
        updateHeroConfig,
        addFaq,
        updateFaq,
        deleteFaq,
        addRoadmapStep,
        updateRoadmapStep,
        deleteRoadmapStep,
        deleteAnnouncement,
        deleteFeePayment,
        getStudentPaidAmount,
        getStudentAttendanceRate,
        getCertificateStatus,
        getStudentCourseIds,
        isStudentEnrolledInCourse,
        getCourseProgress,
        getStudentFeeSummary,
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
