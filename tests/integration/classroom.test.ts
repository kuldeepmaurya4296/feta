import { beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { indiaDate } from "@/server/services/common";
import * as room from "@/server/services/classroom";
import * as teach from "@/server/services/teaching";
import { batchWorkspace } from "@/server/services/batch-workspace";
import { setupTestDatabase } from "./db";

/** M5 services: attendance, live classes, notices, guest lectures, practical review, grades, certificates, scoping. */
const testDb = setupTestDatabase("classroom", { apiClassroom: true });
const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const trainer = (n: string): SessionUser => ({ userId: `acc_fac_${n}`, role: "trainer", status: "active", facultyId: `fac_${n}` });
const stu = (n: string): SessionUser => ({ userId: `acc_stu_${n}`, role: "student", status: "active", studentId: `stu_${n}` });
const tomorrow = () => indiaDate(new Date(Date.now() + 36 * 3600_000));
const iso = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString();
const MIN = 60_000;

beforeAll(async () => {
  await seedDatabase(testDb());
}, 120_000);

describe("attendance", () => {
  test("a trainer marks their own batch; another trainer's batch is 'not found'", async () => {
    const res = await room.setAttendance(trainer("01"), "batch_feta_01", "2026-12-10", "stu_01", { status: "late", dayNumber: 12 });
    expect(res.ok && res.data).toMatchObject({ status: "late", source: "manual", courseId: "course_03_expert", dayNumber: 12 });
    const again = await room.setAttendance(trainer("01"), "batch_feta_01", "2026-12-10", "stu_01", { status: "present" });
    expect(again.ok && again.data._id).toBe(res.ok && res.data._id);
    expect(await col("attendance").countDocuments({ batchId: "batch_feta_01", date: "2026-12-10", studentId: "stu_01" })).toBe(1);
    expect(await room.setAttendance(trainer("03"), "batch_feta_01", "2026-12-10", "stu_01", { status: "present" })).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await room.dayAttendance(trainer("03"), "batch_feta_01", "2026-12-10")).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  test("no marks before the batch starts, on a day still to come, for another batch's student or one who left", async () => {
    expect(await room.setAttendance(admin, "batch_feta_01", "2026-11-01", "stu_01", { status: "present" })).toMatchObject({ ok: false, error: { code: "invalid", field: "date" } });
    expect(await room.setAttendance(admin, "batch_feta_01", tomorrow(), "stu_01", { status: "present" })).toMatchObject({ ok: false, error: { code: "invalid", field: "date" } });
    expect(await room.setAttendance(admin, "batch_feta_01", "2026-12-10", "stu_03", { status: "present" })).toMatchObject({ ok: false, error: { code: "not_found" } });
    await col("students").updateOne({ _id: "stu_02" }, { $set: { status: "dropped" } });
    expect(await room.setAttendance(admin, "batch_feta_01", "2026-12-10", "stu_02", { status: "present" })).toMatchObject({ ok: false, error: { code: "invalid" } });
    await col("students").updateOne({ _id: "stu_02" }, { $set: { status: "active" } });
  });

  test("everyone present skips late joiners and live-class marks", async () => {
    await col("enrollments").updateOne({ studentId: "stu_04", batchId: "batch_feta_02" }, { $set: { enrolledAt: "2026-12-05T10:00:00Z" } });
    await col("attendance").deleteMany({ batchId: "batch_feta_02", date: "2026-12-02" });
    const res = await room.markAllPresent(admin, "batch_feta_02", "2026-12-02", { topicTitle: "Intro" });
    expect(res.ok && res.data.map((r) => r.studentId).sort()).toEqual(["stu_03"]);
    await col("attendance").insertOne({ _id: "att_auto_x", batchId: "batch_feta_02", date: "2026-12-06", studentId: "stu_03", status: "absent", source: "auto_live", createdAt: new Date().toISOString() } as never);
    const later = await room.markAllPresent(admin, "batch_feta_02", "2026-12-06", {});
    expect(later.ok && later.data.find((r) => r.studentId === "stu_03")).toMatchObject({ status: "absent", source: "auto_live" });
    expect(later.ok && later.data.find((r) => r.studentId === "stu_04")).toMatchObject({ status: "present" });
  });

  test("holidays need batches.manage", async () => {
    expect(await room.updateHolidays(trainer("01"), "batch_feta_01", { holidays: ["2026-12-25"] })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const res = await room.updateHolidays(admin, "batch_feta_01", { holidays: ["2026-12-25", "2026-12-25", "2026-12-24"] });
    expect(res.ok && res.data.holidays).toEqual(["2026-12-24", "2026-12-25"]);
    expect(res.ok && "seatsTaken" in res.data).toBe(false);
  });
});

describe("live classes", () => {
  const base = { courseId: "course_02_professional_live", batchId: "batch_feta_live_01", title: "Live day", joinUrl: "https://meet.example/abc" };

  test("scheduling checks the course, the times and the trainer's batch; the link must be https", async () => {
    expect(await room.addLive(admin, { ...base, courseId: "course_03_expert", startAt: iso(60 * MIN), endAt: iso(120 * MIN) })).toMatchObject({ ok: false, error: { field: "courseId" } });
    expect(await room.addLive(admin, { ...base, startAt: iso(60 * MIN), endAt: iso(30 * MIN) })).toMatchObject({ ok: false, error: { field: "endAt" } });
    expect(await room.addLive(admin, { ...base, startAt: iso(60 * MIN), endAt: iso(10 * 60 * MIN) })).toMatchObject({ ok: false, error: { field: "endAt" } });
    expect(await room.addLive(trainer("01"), { ...base, startAt: iso(60 * MIN), endAt: iso(120 * MIN) })).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(room.liveFields.safeParse({ ...base, joinUrl: "http://meet.example/x", startAt: iso(0), endAt: iso(MIN) }).success).toBe(false);
    expect(room.liveFields.safeParse({ ...base, joinUrl: "javascript:alert(1)", startAt: iso(0), endAt: iso(MIN) }).success).toBe(false);
    const ok = await room.addLive(trainer("05"), { ...base, startAt: iso(60 * MIN), endAt: iso(120 * MIN) });
    expect(ok.ok).toBe(true);
  });

  test("join opens 15 minutes before and closes at the end, only for the batch; leave counts the minutes once", async () => {
    const early = await room.addLive(admin, { ...base, startAt: iso(60 * MIN), endAt: iso(120 * MIN) });
    expect(await room.joinLive(stu("09"), early.ok ? early.data._id : "")).toMatchObject({ ok: false, error: { code: "invalid" } });
    const over = await room.addLive(admin, { ...base, startAt: iso(-120 * MIN), endAt: iso(-60 * MIN) });
    expect(await room.joinLive(stu("09"), over.ok ? over.data._id : "")).toMatchObject({ ok: false, error: { code: "invalid" } });

    const now = await room.addLive(admin, { ...base, startAt: iso(-30 * MIN), endAt: iso(30 * MIN) });
    const id = now.ok ? now.data._id : "";
    expect(await room.joinLive(stu("01"), id)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const joined = await room.joinLive(stu("09"), id);
    expect(joined.ok && joined.data.joinUrl).toBe(base.joinUrl);
    // Pretend the visit started 20 minutes ago, then leave twice: only the first leave counts.
    await col("liveWatchLogs").updateOne({ sessionId: id, studentId: "stu_09" }, { $set: { joinedAt: iso(-20 * MIN) } });
    await room.leaveLive(stu("09"), id);
    await room.leaveLive(stu("09"), id);
    const log = await col("liveWatchLogs").findOne({ sessionId: id, studentId: "stu_09" });
    expect(log!.minutes).toBeGreaterThan(19);
    expect(log!.minutes).toBeLessThan(21);
    expect(room.watchedPercent(now.ok ? now.data : base as never, log, Date.now())).toBeGreaterThanOrEqual(32);
  });

  test("finalize: enough watch time is present, a hand mark wins, late joiners are left out; the time is then locked", async () => {
    const start = new Date(Date.now() - 3 * 3600_000);
    const s = await room.addLive(admin, { ...base, startAt: start.toISOString(), endAt: new Date(start.getTime() + 60 * MIN).toISOString() });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    await col("liveWatchLogs").insertOne({ _id: "wl_09", sessionId: s.data._id, studentId: "stu_09", minutes: 40, joinedAt: start.toISOString(), leftAt: new Date(start.getTime() + 40 * MIN).toISOString() } as never);
    const res = await room.finalizeLive(trainer("03"), s.data._id);
    expect(res.ok && res.data).toMatchObject({ present: 1, absent: 0 });
    expect(res.ok && res.data.records[0]).toMatchObject({ studentId: "stu_09", status: "present", source: "auto_live", watchedPercent: 67 });
    expect(await room.updateLive(admin, s.data._id, { startAt: iso(0) })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect((await room.updateLive(admin, s.data._id, { title: "Renamed" })).ok).toBe(true);

    // A hand mark the same day wins over watch time.
    const date = indiaDate(start);
    await room.setAttendance(admin, "batch_feta_live_01", date, "stu_09", { status: "absent" });
    const again = await room.finalizeLive(admin, s.data._id);
    expect(again.ok && again.data).toMatchObject({ present: 0, absent: 1, records: [] });

    // Deleting the class removes its watch logs and its marks.
    expect((await room.deleteLive(admin, s.data._id)).ok).toBe(true);
    expect(await col("liveWatchLogs").countDocuments({ sessionId: s.data._id })).toBe(0);
    expect(await col("attendance").countDocuments({ liveSessionId: s.data._id })).toBe(0);
  });

  test("a student's copy never carries the class link", async () => {
    const mine = await teach.myClassroom(stu("09"));
    expect(mine.ok && mine.data.liveSessions.length).toBeGreaterThan(0);
    expect(mine.ok && mine.data.liveSessions.every((l) => l.joinUrl === "")).toBe(true);
  });
});

describe("notices and guest lectures", () => {
  test("a trainer posts only to their own batches, never to everyone", async () => {
    const all = await room.addNotice(trainer("01"), { batchId: "all", title: "Hi", message: "Hello", type: "notice" } as never);
    expect(all).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await room.addNotice(trainer("01"), { batchId: "batch_feta_02", title: "Hi", message: "Hello", type: "notice" } as never)).toMatchObject({ ok: false, error: { code: "not_found" } });
    const mine = await room.addNotice(trainer("01"), { batchId: "batch_feta_01", title: "Hi", message: "Hello", type: "notice" } as never);
    expect(mine.ok).toBe(true);
    expect((await room.addNotice(admin, { batchId: "all", title: "All", message: "Everyone", type: "notice" } as never)).ok).toBe(true);
  });

  test("guest lecture attendance is only for students of that batch", async () => {
    const lec = await room.addLecture(admin, { courseId: "course_03_expert", batchId: "batch_feta_01", dayNumber: 3, title: "Talk", speakerName: "Guest", speakerRole: "Artist", scheduledDate: "2026-12-12" } as never);
    expect(lec.ok).toBe(true);
    if (!lec.ok) return;
    expect((await room.setLectureAttendance(admin, lec.data._id, "stu_01", { attended: true })).ok).toBe(true);
    expect(await room.setLectureAttendance(admin, lec.data._id, "stu_03", { attended: true })).toMatchObject({ ok: false });
    const off = await room.setLectureAttendance(admin, lec.data._id, "stu_01", { attended: false });
    expect(off.ok && off.data.attendedStudentIds).toEqual([]);
  });
});

describe("practicals, grades, certificates", () => {
  test("needs-revision needs feedback; a trainer sees only their students' work", async () => {
    expect(teach.reviewInput.safeParse({ status: "needs_revision", feedback: "" }).success).toBe(false);
    expect(teach.reviewInput.safeParse({ status: "approved", feedback: "" }).success).toBe(true);
    const queue = await teach.practicalQueue(trainer("01"), {} as never);
    const allowed = new Set((await col("enrollments").find({ batchId: { $in: ["batch_feta_01", "batch_feta_00"] } }).toArray()).map((e) => e.studentId));
    expect(queue.ok && queue.data.every((s) => allowed.has(s.studentId))).toBe(true);
  });

  test("grading works out pass or fail from the pass mark, and a new pass mark re-checks old grades", async () => {
    const mod = (await col("modules").findOne({ courseId: "course_03_expert" }))!;
    const a = await teach.addAssessment(admin, { courseId: "course_03_expert", moduleId: mod._id, title: "Skin prep", rubricItems: ["Clean", "Tone"], passingScore: 60 } as never);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const g = await teach.gradeAssessment(trainer("01"), a.data._id, "stu_01", { score: 70, remarks: "", checkedItems: ["Clean", "Not in rubric"] } as never);
    expect(g.ok && g.data).toMatchObject({ passed: true, checkedItems: ["Clean"] });
    expect(await teach.gradeAssessment(trainer("01"), a.data._id, "stu_03", { score: 70, remarks: "", checkedItems: [] } as never)).toMatchObject({ ok: false });
    const up = await teach.updateAssessment(admin, a.data._id, { passingScore: 80 });
    expect(up.ok && up.data.results.find((r) => r.studentId === "stu_01")).toMatchObject({ passed: false });
    expect((await teach.deleteAssessment(admin, a.data._id)).ok).toBe(true);
    expect(await col("assessmentResults").countDocuments({ assessmentId: a.data._id })).toBe(0);
  });

  test("a certificate is issued once, with a random verify code and the next number; revoke removes it", async () => {
    await col("certificates").deleteMany({ studentId: { $in: ["stu_01", "stu_02"] }, courseId: "course_03_expert" });
    const one = await teach.issueCertificate(admin, { studentId: "stu_01", courseId: "course_03_expert" });
    const same = await teach.issueCertificate(admin, { studentId: "stu_01", courseId: "course_03_expert" });
    const two = await teach.issueCertificate(admin, { studentId: "stu_02", courseId: "course_03_expert" });
    expect(one.ok && same.ok && same.data._id === one.data._id).toBe(true);
    if (!one.ok || !two.ok) return;
    expect(one.data.verifyCode).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
    expect(one.data.verifyCode).not.toBe(two.data.verifyCode);
    expect(one.data.certificateNo).toMatch(/^FETA-CERT-\d{4}-\d{3,}$/);
    expect(two.data.certificateNo).not.toBe(one.data.certificateNo);
    expect(await teach.issueCertificate(trainer("01"), { studentId: "stu_01", courseId: "course_03_expert" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await teach.issueCertificate(admin, { studentId: "stu_03", courseId: "course_03_expert" })).toMatchObject({ ok: false });
    const graded = await teach.updateCertificate(admin, one.data._id, { grade: "Merit" });
    expect(graded.ok && graded.data.grade).toBe("Merit");
    const ungraded = await teach.updateCertificate(admin, one.data._id, { grade: null });
    expect(ungraded.ok && "grade" in ungraded.data).toBe(false);
    expect((await teach.revokeCertificate(admin, two.data._id)).ok).toBe(true);
    expect(await col("certificates").countDocuments({ _id: two.data._id })).toBe(0);
  });

  test("quiz resets need assessments.manage; module overrides need courses.manage", async () => {
    const quiz = (await col("quizzes").findOne({ moduleId: "mod_c3o_1" }))!;
    await col("quizAttempts").insertOne({ _id: "qa_reset_1", studentId: "stu_08", quizId: quiz._id, moduleId: "mod_c3o_1", score: 10, passed: false, attemptedAt: new Date().toISOString() } as never);
    expect(await teach.resetQuizAttempts(desk, "stu_08", quiz._id)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const reset = await teach.resetQuizAttempts(admin, "stu_08", quiz._id);
    expect(reset.ok && reset.data.removed).toBeGreaterThan(0);
    expect(await teach.setModuleOverride(trainer("01"), "stu_01", "mod_c3o_2", { action: "unlock" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const un = await teach.setModuleOverride(admin, "stu_01", "mod_c3o_2", { action: "unlock" });
    expect(un.ok && un.data).toMatchObject({ studentId: "stu_01", moduleId: "mod_c3o_2" });
    const cleared = await teach.setModuleOverride(admin, "stu_01", "mod_c3o_2", { action: "clear" });
    expect(cleared.ok && cleared.data).toBeNull();
  });
});

describe("what each person gets", () => {
  test("a trainer's classroom copy holds only their batches and students", async () => {
    const res = await teach.staffClassroom(trainer("01"));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.batches!.map((b) => b._id).sort()).toEqual(["batch_feta_00", "batch_feta_01"]);
    expect(res.data.attendance.every((a) => ["batch_feta_00", "batch_feta_01"].includes(a.batchId))).toBe(true);
    expect(res.data.liveSessions.every((l) => ["batch_feta_00", "batch_feta_01"].includes(l.batchId))).toBe(true);
    expect(res.data.quizAttempts!.every((q) => !("answers" in q))).toBe(true);
    const everyone = await teach.staffClassroom(admin);
    expect(everyone.ok && everyone.data.batches!.length).toBeGreaterThan(2);
  });

  test("the batch workspace refuses another trainer's batch", async () => {
    await expect(batchWorkspace(trainer("01"), "batch_feta_02")).rejects.toMatchObject({ code: "not_found" });
    const ws = await batchWorkspace(trainer("01"), "batch_feta_01");
    expect(ws.students.map((s) => s._id)).toEqual(expect.arrayContaining(["stu_01", "stu_02"]));
  });
});
