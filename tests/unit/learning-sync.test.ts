import { describe, expect, it } from "vitest";
import { applyLearning, upsertLearning, type LearningSlice, type LearningSnapshot } from "@/lib/learningSync";

const empty = (): LearningSlice => ({
  lessonProgress: [],
  bookmarks: [],
  lessonNotes: [],
  activityDays: [],
  moduleOverrides: [],
  quizAttempts: [],
  submissions: [],
  supportTickets: [],
  certificates: [],
  notificationReads: [],
});

describe("learning sync", () => {
  it("replaces only the signed-in student's rows and drops server-only fields", () => {
    const prev = empty();
    prev.bookmarks = [
      { _id: "b1", studentId: "stu_01", lessonId: "l1", createdAt: "x" },
      { _id: "b2", studentId: "stu_02", lessonId: "l1", createdAt: "x" },
    ];
    prev.notificationReads = [{ _id: "r1", userId: "acc_stu_02", notificationId: "n", readAt: "x" }];
    const snap: LearningSnapshot = {
      ...empty(),
      bookmarks: [{ _id: "b9", studentId: "stu_01", lessonId: "l9", createdAt: "y" }],
      quizAttempts: [{ _id: "q1", studentId: "stu_01", quizId: "qz", moduleId: "m", score: 1, totalQuestions: 2, percentage: 50, passed: false, attemptedAt: "z", ...({ answers: [1, 0], status: "submitted" } as object) }],
      submissions: [{ _id: "s1", studentId: "stu_01", lessonId: "l1", moduleId: "m", projectUrl: "https://x", notes: "", status: "pending", late: true, submittedAt: "z", ...({ batchId: "b" } as object) }],
      lessonProgress: [{ _id: "p1", studentId: "stu_01", lessonId: "l1", watchedPercent: 10, completedSteps: [], updatedAt: "z", ...({ courseId: "c" } as object) }],
      notificationReads: [{ _id: "r2", userId: "acc_stu_01", notificationId: "n", readAt: "y" }],
    };
    const next = applyLearning(prev, snap, "stu_01", "acc_stu_01");
    expect(next.bookmarks.map((b) => b._id).sort()).toEqual(["b2", "b9"]);
    expect(next.quizAttempts[0]).not.toHaveProperty("answers");
    expect(next.quizAttempts[0]).not.toHaveProperty("status");
    // A practical keeps its own status and late flag; only the server's batch id goes.
    expect(next.submissions[0]).toMatchObject({ status: "pending", late: true });
    expect(next.submissions[0]).not.toHaveProperty("batchId");
    expect(next.lessonProgress[0]).not.toHaveProperty("courseId");
    expect(next.notificationReads.map((r) => r._id).sort()).toEqual(["r1", "r2"]);
  });

  it("upserts one row per student and lesson, and removes bookmarks and notes", () => {
    let s = empty();
    s.lessonProgress = [{ _id: "local", studentId: "stu_01", lessonId: "l1", watchedPercent: 5, completedSteps: [], updatedAt: "a" }];
    s.bookmarks = [{ _id: "bm", studentId: "stu_01", lessonId: "l1", createdAt: "a" }];
    s = upsertLearning(s, { lessonProgress: [{ _id: "server", studentId: "stu_01", lessonId: "l1", watchedPercent: 50, completedSteps: ["video"], updatedAt: "b" }] });
    expect(s.lessonProgress).toHaveLength(1);
    expect(s.lessonProgress[0]._id).toBe("server");
    s = upsertLearning(s, { removeBookmark: { studentId: "stu_01", lessonId: "l1" } });
    expect(s.bookmarks).toHaveLength(0);
    s = upsertLearning(s, { certificates: [{ _id: "c1", certificateNo: "N", studentId: "stu_01", courseId: "c", issuedAt: "d", verifyCode: "V", createdAt: "d" }] });
    s = upsertLearning(s, { certificates: [{ _id: "c2", certificateNo: "N", studentId: "stu_01", courseId: "c", issuedAt: "d", verifyCode: "V", createdAt: "d" }] });
    expect(s.certificates).toHaveLength(1);
  });
});
