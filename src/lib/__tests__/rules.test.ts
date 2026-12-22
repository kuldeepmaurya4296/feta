import test from "node:test";
import assert from "node:assert/strict";
import type { Batch, Course, CourseModule, Lesson, Quiz, QuizAttempt, Student } from "../../data/types.ts";
import type { Learner } from "../learningRules.ts";
import {
  coursesWaitingForBatch,
  enrolledByDate,
  isBatchClassDay,
  liveWatchedPercent,
  nextModule,
  nextOrder,
  openBatchesForCourse,
  previousModule,
  seatsTaken,
} from "../../data/lookup.ts";
import { moduleAccess, quizAccess } from "../learningRules.ts";
import { safeUrl } from "../utils.ts";
import { findDuplicateStudent, phoneDigits, validateIndianPhone } from "../validation.ts";

const mod = (id: string, order: number, unlockRule: CourseModule["unlockRule"]) =>
  ({ _id: id, courseId: "c1", order, title: `${id}: title`, unlockRule }) as CourseModule;
const lesson = (id: string, moduleId: string, status?: "draft") =>
  ({ _id: id, courseId: "c1", moduleId, order: 1, status }) as Lesson;
const student = (patch: Partial<Learner> = {}): Learner => ({
  _id: "s1",
  completedLessonIds: [],
  unlockedModuleOverrides: [],
  lockedModuleOverrides: [],
  ...patch,
});
const attempt = (percentage: number, passed: boolean) =>
  ({ studentId: "s1", quizId: "q1", moduleId: "m1", percentage, passed }) as QuizAttempt;

const data = (quizAttempts: QuizAttempt[] = [], maxAttempts?: number, progressionMode: "sequential" | "flexible" = "sequential") => ({
  courses: [{ _id: "c1", progressionMode } as Course],
  modules: [mod("m1", 1, "open"), mod("m2", 2, "quiz_gated"), mod("m3", 3, "completion_gated"), mod("m4", 4, "manual_locked")],
  lessons: [lesson("l1", "m1"), lesson("l1-draft", "m1", "draft"), lesson("l2", "m2")],
  quizzes: [{ _id: "q1", courseId: "c1", moduleId: "m1", passingScore: 70, maxAttempts, questions: [{}] } as unknown as Quiz],
  quizAttempts,
});

test("a quiz-gated module opens only after the previous module's quiz is passed", () => {
  assert.equal(moduleAccess(data(), student(), "m1").unlocked, true);
  assert.equal(moduleAccess(data([attempt(40, false)]), student(), "m2").unlocked, false);
  assert.equal(moduleAccess(data([attempt(80, true)]), student(), "m2").unlocked, true);
});

test("completion and manual rules, and admin overrides", () => {
  assert.equal(moduleAccess(data(), student(), "m3").unlocked, false);
  assert.equal(moduleAccess(data(), student({ completedLessonIds: ["l2"] }), "m3").unlocked, true);
  assert.equal(moduleAccess(data(), student(), "m4").unlocked, false);
  assert.equal(moduleAccess(data(), student({ unlockedModuleOverrides: ["m4"] }), "m4").unlocked, true);
  assert.equal(moduleAccess(data(), student({ lockedModuleOverrides: ["m1"] }), "m1").unlocked, false);
});

test("the quiz needs the module's published lessons first, and stops when attempts run out", () => {
  assert.equal(quizAccess(data(), student(), "m1").blockedBy, "lessons");
  assert.equal(quizAccess(data([], undefined, "flexible"), student(), "m1").allowed, true);
  const done = student({ completedLessonIds: ["l1"] }); // the draft lesson does not count
  assert.equal(quizAccess(data(), done, "m1").allowed, true);
  assert.equal(quizAccess(data([attempt(40, false)], 2), done, "m1").attemptsLeft, 1);
  assert.equal(quizAccess(data([attempt(40, false), attempt(50, false)], 2), done, "m1").blockedBy, "attempts");
  assert.equal(quizAccess(data(), done, "m2").blockedBy, "no_quiz");
});

test("module order and next order survive gaps", () => {
  const mods = [mod("a", 1, "open"), mod("c", 5, "open"), mod("b", 3, "open")];
  assert.equal(previousModule(mods, mods[1])?._id, "b");
  assert.equal(nextModule(mods, mods[0])?._id, "b");
  assert.equal(nextModule(mods, mods[1]), undefined);
  assert.equal(nextOrder(mods), 6);
  assert.equal(nextOrder([]), 1);
});

test("seats count active students only, and finished batches are not offered", () => {
  const people = (["active", "dropped", "completed", "inquiry"] as const).map((status, i) => ({ _id: `s${i}`, status }));
  const places = people.map((p) => ({ studentId: p._id, batchId: "b1" }));
  assert.equal(seatsTaken(people, places, "b1"), 1);
  assert.equal(seatsTaken(people, places, "b2"), 0);
  const batches = [
    { _id: "b1", status: "active", assignedCourseIds: ["c1"] },
    { _id: "b2", status: "completed", assignedCourseIds: ["c1"] },
    { _id: "b3", status: "upcoming", assignedCourseIds: ["c2"] },
  ] as Batch[];
  assert.deepEqual(openBatchesForCourse(batches, "c1").map((b) => b._id), ["b1"]);
});

test("class days skip Sundays, holidays and dates outside the batch", () => {
  const batch = { startDate: "2026-12-01", endDate: "2026-12-31", holidays: ["2026-12-25"] };
  assert.equal(isBatchClassDay(batch, new Date(2026, 11, 21)), true); // Monday
  assert.equal(isBatchClassDay(batch, new Date(2026, 11, 20)), false); // Sunday
  assert.equal(isBatchClassDay(batch, new Date(2026, 11, 25)), false); // holiday
  assert.equal(isBatchClassDay(batch, new Date(2026, 10, 30)), false); // before the start
});

test("live watch time counts overlapping visits once", () => {
  const session = { startAt: "2026-12-10T05:00:00Z", endAt: "2026-12-10T07:00:00Z" };
  const logs = [
    { joinedAt: "2026-12-10T04:50:00Z", leftAt: "2026-12-10T05:40:00Z" },
    { joinedAt: "2026-12-10T05:20:00Z", leftAt: "2026-12-10T06:00:00Z" },
  ];
  assert.equal(liveWatchedPercent(session, logs, new Date("2026-12-10T08:00:00Z")), 50);
});

test("uploaded pictures are allowed only where asked, and never other data URLs", () => {
  const png = "data:image/png;base64,AAAA";
  assert.equal(safeUrl(png), "");
  assert.equal(safeUrl(png, { allowImageData: true }), png);
  assert.equal(safeUrl("data:image/svg+xml;base64,AAAA", { allowImageData: true }), "");
  assert.equal(safeUrl("data:text/html;base64,AAAA", { allowImageData: true }), "");
});

test("the same phone number matches however it is typed", () => {
  assert.equal(phoneDigits("+91 98765 43210"), "9876543210");
  assert.equal(phoneDigits("09876543210"), "9876543210");
  assert.equal(validateIndianPhone("09876543210"), null);
  const list = [{ _id: "s1", phone: "+91 98765 43210", email: "" }];
  assert.equal(findDuplicateStudent(list, "9876543210", "")?._id, "s1");
  assert.equal(findDuplicateStudent(list, "9000000000", ""), undefined); // two blank emails are not a match
  assert.equal(findDuplicateStudent(list, "9876543210", "", "s1"), undefined);
});

test("offline and live courses without a teaching batch are reported as waiting", () => {
  const offline = { _id: "c1", format: "offline" } as unknown as Course;
  const recorded = { _id: "c2", format: "recorded" } as unknown as Course;
  const ids = (batchId: string, status: Student["status"]) =>
    coursesWaitingForBatch(
      { _id: "s1", status },
      [offline, recorded],
      [
        { studentId: "s1", courseId: "c1", batchId: batchId || undefined },
        { studentId: "s1", courseId: "c2" },
      ]
    ).map((c) => c._id);
  assert.deepEqual(ids("", "active"), ["c1"]);
  assert.deepEqual(ids("b1", "active"), []);
  assert.deepEqual(ids("", "dropped"), []);
});

test("a student is not expected in classes held before they enrolled", () => {
  const student = { _id: "s1", joinedAt: "2026-12-01" };
  const enrollments = [{ studentId: "s1", courseId: "c1", enrolledAt: "2026-12-15T10:00:00Z" }];
  assert.equal(enrolledByDate(student, enrollments, "c1", "2026-12-09"), false);
  assert.equal(enrolledByDate(student, enrollments, "c1", "2026-12-15"), true);
  assert.equal(enrolledByDate(student, [], "c1", "2026-12-09"), true); // older data: joining date
});
