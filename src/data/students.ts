import { initialLessons } from "./lessons";
import { getLessonSteps } from "@/lib/utils";
import type {
  ActivityDay,
  Bookmark,
  LessonNote,
  LessonProgressDoc,
  ModuleOverride,
  Student,
  StudentProgress,
} from "./types";

/**
 * Seed students are written with their progress inline, which is easy to read and edit.
 * The exports below split them into the collections the store and the database use.
 */
type SeedStudent = Student & Partial<StudentProgress> & { batchId?: string };

/** Ananya finished the whole Jul 2026 Expert batch. */
const EXPERT_LESSON_IDS = initialLessons
  .filter((l) => l.courseId === "course_03_expert")
  .map((l) => l._id);

const seedStudents: SeedStudent[] = [
  {
    _id: "stu_01",
    rollNo: "FETA-2026-001",
    name: "Aarav Sharma",
    email: "aarav.sharma@example.com",
    phone: "+91 98260 11234",
    city: "Bhopal",
    education: "B.Com Final Year",
    batchId: "batch_feta_01",
    status: "active",
    joinedAt: "2026-11-18",
    completedLessonIds: ["les_c3_1"],
    completedStepIds: [
      "les_c3_1:prequiz",
      "les_c3_1:video",
      "les_c3_1:pdf",
      "les_c3_1:notes",
    ],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    lessonProgress: {
      les_c3o_1: { step: "video", watchedPercent: 45, positionSec: 612, updatedAt: "2026-12-09T19:10:00Z" },
    },
    activityDates: ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"],
    bookmarkedLessonIds: ["les_c3_2", "les_c3o_1"],
    lessonNotes: {
      les_c3_1: {
        text: "Seller Central account needs PAN, GST (or GST-exempt category), bank account and a phone number. Keep the documents scanned before Day 3.",
        updatedAt: "2026-12-08T18:20:00Z",
      },
    },
    avatarColor: "bg-teal-600",
    createdAt: "2026-11-18T09:30:00Z",
  },
  {
    _id: "stu_02",
    rollNo: "FETA-2026-002",
    name: "Zoya Khan",
    email: "zoya.khan@example.com",
    phone: "+91 97550 22345",
    city: "Indore",
    education: "BBA Marketing",
    batchId: "batch_feta_01",
    status: "active",
    joinedAt: "2026-11-18",
    completedLessonIds: ["les_c3_1", "les_c3_2"],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    avatarColor: "bg-emerald-600",
    createdAt: "2026-11-18T10:15:00Z",
  },
  {
    _id: "stu_03",
    rollNo: "FETA-2026-003",
    name: "Rohan Verma",
    email: "rohan.verma@example.com",
    phone: "+91 99812 33456",
    city: "Bhopal",
    education: "BCA Graduate",
    batchId: "batch_feta_02",
    status: "active",
    joinedAt: "2026-11-19",
    completedLessonIds: ["les_c2_1"],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    avatarColor: "bg-slate-700",
    createdAt: "2026-11-19T11:00:00Z",
  },
  {
    _id: "stu_04",
    rollNo: "FETA-2026-004",
    name: "Fatima Ansari",
    email: "fatima.ansari@example.com",
    phone: "+91 98930 44567",
    city: "Jabalpur",
    education: "MBA Student",
    batchId: "batch_feta_02",
    status: "active",
    joinedAt: "2026-12-01",
    completedLessonIds: ["les_c2_1", "les_c2_2"],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    avatarColor: "bg-cyan-600",
    createdAt: "2026-12-01T14:20:00Z",
  },
  {
    _id: "stu_05",
    rollNo: "FETA-2026-005",
    name: "Kabir Patel",
    email: "kabir.patel@example.com",
    phone: "+91 94250 55678",
    city: "Ujjain",
    education: "Small Business Owner",
    batchId: "batch_feta_03",
    status: "active",
    joinedAt: "2026-12-01",
    completedLessonIds: ["les_c1_1"],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    avatarColor: "bg-teal-700",
    createdAt: "2026-12-01T16:10:00Z",
  },
  {
    _id: "stu_06",
    rollNo: "FETA-2026-006",
    name: "Ananya Tiwari",
    email: "ananya.tiwari@example.com",
    phone: "+91 91110 66789",
    city: "Bhopal",
    education: "B.Tech CS",
    batchId: "batch_feta_00",
    status: "completed",
    joinedAt: "2026-07-15",
    completedLessonIds: EXPERT_LESSON_IDS,
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    avatarColor: "bg-emerald-700",
    createdAt: "2026-07-15T09:00:00Z",
  },
  {
    _id: "stu_07",
    rollNo: "FETA-2026-007",
    name: "Sana Mirza",
    email: "sana.mirza@example.com",
    phone: "+91 98270 77890",
    city: "Bhopal",
    education: "B.Com Student",
    currentRole: "Student",
    careerGoal: "Launch an Amazon & D2C Store",
    batchId: "batch_feta_03",
    status: "active",
    joinedAt: "2026-12-06",
    completedLessonIds: [],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    avatarColor: "bg-teal-500",
    createdAt: "2026-12-06T12:00:00Z",
  },
  {
    _id: "stu_08",
    rollNo: "FETA-ONL-2026-001",
    name: "Imran Siddiqui",
    email: "imran.siddiqui@example.com",
    phone: "+91 90090 88901",
    city: "Pune",
    education: "B.Sc Graduate",
    currentRole: "Working professional",
    careerGoal: "Start a side business on Amazon",
    // Recorded-only student: no batch, no classroom, no attendance.
    batchId: "",
    status: "active",
    joinedAt: "2026-11-25",
    completedLessonIds: [
      "les_c3o_1",
      "les_course_03_expert_online_d2",
      "les_course_03_expert_online_d3",
      "les_course_03_expert_online_d4",
      "les_course_03_expert_online_d5",
      "les_course_03_expert_online_d6",
    ],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    lessonProgress: {
      les_course_03_expert_online_d7: { step: "video", watchedPercent: 62, positionSec: 1480, updatedAt: "2026-12-10T21:15:00Z" },
    },
    activityDates: ["2026-12-05", "2026-12-06", "2026-12-08", "2026-12-09", "2026-12-10"],
    bookmarkedLessonIds: ["les_course_03_expert_online_d4", "les_c3o_1"],
    lessonNotes: {
      les_course_03_expert_online_d4: {
        text: "Revise the fee calculator: referral fee + closing fee + shipping. Re-watch the last 10 minutes.",
        updatedAt: "2026-12-09T20:05:00Z",
      },
    },
    avatarColor: "bg-cyan-700",
    photoUrl: "/avatars/student-1.svg",
    createdAt: "2026-11-25T10:00:00Z",
  },
  {
    _id: "stu_09",
    rollNo: "FETA-LIVE-2026-001",
    name: "Neha Joshi",
    email: "neha.joshi@example.com",
    phone: "+91 98765 99012",
    city: "Nagpur",
    education: "BBA Graduate",
    careerGoal: "Become an Amazon account manager",
    batchId: "batch_feta_live_01",
    status: "active",
    joinedAt: "2026-12-04",
    completedLessonIds: ["les_course_02_professional_live_d1"],
    completedStepIds: [],
    unlockedModuleOverrides: [],
    lockedModuleOverrides: [],
    activityDates: ["2026-12-08", "2026-12-09", "2026-12-10"],
    avatarColor: "bg-emerald-600",
    createdAt: "2026-12-04T11:00:00Z",
  },
];

const PROGRESS_KEYS = [
  "batchId",
  "completedLessonIds",
  "completedStepIds",
  "lessonProgress",
  "bookmarkedLessonIds",
  "lessonNotes",
  "readNotificationIds",
  "activityDates",
  "unlockedModuleOverrides",
  "lockedModuleOverrides",
] as const;

export const initialStudents: Student[] = seedStudents.map((seed) => {
  const student: Record<string, unknown> = { ...seed };
  PROGRESS_KEYS.forEach((key) => delete student[key]);
  return student as unknown as Student;
});

/** Batch each seed student attends; enrollments.ts copies it onto the matching enrolment. */
export const seedStudentBatch: Record<string, string> = Object.fromEntries(
  seedStudents.filter((s) => s.batchId).map((s) => [s._id, s.batchId!])
);

const lessonById = new Map(initialLessons.map((l) => [l._id, l]));

export const initialLessonProgress: LessonProgressDoc[] = seedStudents.flatMap((s) => {
  const lessonIds = new Set([
    ...(s.completedLessonIds ?? []),
    ...(s.completedStepIds ?? []).map((k) => k.split(":")[0]),
    ...Object.keys(s.lessonProgress ?? {}),
  ]);
  return [...lessonIds].map((lessonId) => {
    const resume = s.lessonProgress?.[lessonId];
    const completed = (s.completedLessonIds ?? []).includes(lessonId);
    const lesson = lessonById.get(lessonId);
    const steps = completed && lesson
      ? getLessonSteps(lesson).map((step) => step.type)
      : (s.completedStepIds ?? []).filter((k) => k.startsWith(`${lessonId}:`)).map((k) => k.split(":")[1] as LessonProgressDoc["completedSteps"][number]);
    return {
      _id: `lp_${s._id}_${lessonId}`,
      studentId: s._id,
      lessonId,
      step: resume?.step,
      watchedPercent: resume?.watchedPercent ?? (completed ? 100 : 0),
      positionSec: resume?.positionSec,
      completedSteps: steps,
      completedAt: completed ? resume?.updatedAt ?? s.createdAt : undefined,
      updatedAt: resume?.updatedAt ?? s.createdAt,
    };
  });
});

export const initialBookmarks: Bookmark[] = seedStudents.flatMap((s) =>
  (s.bookmarkedLessonIds ?? []).map((lessonId) => ({
    _id: `bm_${s._id}_${lessonId}`,
    studentId: s._id,
    lessonId,
    createdAt: s.createdAt,
  }))
);

export const initialLessonNotes: LessonNote[] = seedStudents.flatMap((s) =>
  Object.entries(s.lessonNotes ?? {}).map(([lessonId, note]) => ({
    _id: `note_${s._id}_${lessonId}`,
    studentId: s._id,
    lessonId,
    text: note.text,
    updatedAt: note.updatedAt,
  }))
);

export const initialActivityDays: ActivityDay[] = seedStudents.flatMap((s) =>
  (s.activityDates ?? []).map((date) => ({ _id: `day_${s._id}_${date}`, studentId: s._id, date }))
);

export const initialModuleOverrides: ModuleOverride[] = seedStudents.flatMap((s) => [
  ...(s.unlockedModuleOverrides ?? []).map((moduleId) => ({
    _id: `mo_${s._id}_${moduleId}`,
    studentId: s._id,
    moduleId,
    action: "unlock" as const,
    by: "Admin",
    at: s.createdAt,
  })),
  ...(s.lockedModuleOverrides ?? []).map((moduleId) => ({
    _id: `mo_${s._id}_${moduleId}`,
    studentId: s._id,
    moduleId,
    action: "lock" as const,
    by: "Admin",
    at: s.createdAt,
  })),
]);
