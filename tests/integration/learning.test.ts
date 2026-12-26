import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import * as learn from "@/server/services/learning";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("learning", { apiLearning: true });
const stu = (n: string): SessionUser => ({ userId: `acc_stu_${n}`, role: "student", status: "active", studentId: `stu_${n}` });
const COURSE = "course_03_expert_online";
let m1Lessons: { _id: string }[] = [];
let answers1: number[] = [];

/** Every step of every published lesson in module 1, done (the quiz needs them first in a sequential course). */
async function finishModule(student: string, moduleId: string) {
  const lessons = await col("lessons").find({ moduleId, status: { $ne: "draft" } }).toArray();
  const now = new Date().toISOString();
  await col("lessonProgress").bulkWrite(
    lessons.map((l) => ({
      updateOne: {
        filter: { studentId: student, lessonId: l._id },
        update: { $set: { courseId: l.courseId, completedAt: now, updatedAt: now }, $setOnInsert: { _id: `lp_${student}_${l._id}`, watchedPercent: 100, completedSteps: [] } },
        upsert: true,
      },
    }))
  );
}

beforeAll(async () => {
  await seedDatabase(testDb());
  // A clean start for stu_01 in this course.
  await col("lessonProgress").deleteMany({ studentId: { $in: ["stu_01", "stu_08"] } });
  await col("quizAttempts").deleteMany({ studentId: { $in: ["stu_01", "stu_08"] } });
  await col("submissions").deleteMany({ studentId: { $in: ["stu_01", "stu_08"] } });
  await col("moduleOverrides").deleteMany({ studentId: { $in: ["stu_01", "stu_08"] } });
  m1Lessons = await col("lessons").find({ moduleId: "mod_c3o_1" }).sort({ dayNumber: 1 }).toArray();
  answers1 = (await col("quizzes").findOne({ moduleId: "mod_c3o_1" }))!.questions.map((q) => q.correctIndex);
}, 120_000);
afterAll(() => undefined);

describe("lessons and progress", () => {
  test("an enrolled student opens an unlocked lesson; a locked module, another course or a draft is refused", async () => {
    const open = await learn.lessonForStudent(stu("01"), m1Lessons[2]._id);
    expect(open.ok).toBe(true);
    const lockedLesson = (await col("lessons").findOne({ moduleId: "mod_c3o_2" }))!;
    const locked = await learn.lessonForStudent(stu("01"), lockedLesson._id);
    expect(locked).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const notMine = await learn.lessonForStudent(stu("03"), m1Lessons[2]._id);
    expect(notMine).toMatchObject({ ok: false, error: { code: "forbidden" } });
    await col("lessons").updateOne({ _id: m1Lessons[3]._id }, { $set: { status: "draft" } });
    expect(await learn.lessonForStudent(stu("01"), m1Lessons[3]._id)).toMatchObject({ ok: false, error: { code: "not_found" } });
    await col("lessons").updateOne({ _id: m1Lessons[3]._id }, { $unset: { status: "" } });
  });

  test("the watched percent only goes up, and the day counts once for the streak", async () => {
    const id = m1Lessons[1]._id;
    await learn.saveProgress(stu("01"), id, { step: "video", watchedPercent: 60, positionSec: 300 });
    const res = await learn.saveProgress(stu("01"), id, { watchedPercent: 20, positionSec: 100 });
    expect(res.ok && res.data).toMatchObject({ watchedPercent: 60, positionSec: 100, step: "video", courseId: COURSE });
    expect(await col("activityDays").countDocuments({ studentId: "stu_01" })).toBe(
      (await col("activityDays").distinct("date", { studentId: "stu_01" })).length
    );
  });

  test("steps come from the lesson; the lesson completes when all are done; a practical step needs the practical", async () => {
    const lesson = m1Lessons[1]; // video, pdf, notes
    expect(await learn.completeStep(stu("01"), lesson._id, { step: "practical" })).toMatchObject({ ok: false, error: { code: "invalid" } });
    await learn.completeStep(stu("01"), lesson._id, { step: "video" });
    await learn.completeStep(stu("01"), lesson._id, { step: "pdf" });
    const half = await col("lessonProgress").findOne({ studentId: "stu_01", lessonId: lesson._id });
    expect(half?.completedAt).toBeUndefined();
    // Two tabs finishing the last step at once: completed once, at one time.
    const [a, b] = await Promise.all([
      learn.completeStep(stu("01"), lesson._id, { step: "notes" }),
      learn.completeStep(stu("01"), lesson._id, { step: "notes" }),
    ]);
    expect(a.ok && b.ok).toBe(true);
    const row = await col("lessonProgress").findOne({ studentId: "stu_01", lessonId: lesson._id });
    expect(row?.completedSteps.sort()).toEqual(["notes", "pdf", "video"]);
    expect(row?.completedAt).toBeTruthy();

    const practicalLesson = m1Lessons[0];
    expect(await learn.completeStep(stu("01"), practicalLesson._id, { step: "practical" })).toMatchObject({ ok: false, error: { message: "Send your practical first." } });
  });

  test("bookmarks and notes are the student's own; an empty note deletes it", async () => {
    const id = m1Lessons[0]._id;
    await Promise.all([learn.setBookmark(stu("01"), id, true), learn.setBookmark(stu("01"), id, true)]);
    expect(await col("bookmarks").countDocuments({ studentId: "stu_01", lessonId: id })).toBe(1);
    await learn.setBookmark(stu("01"), id, false);
    expect(await col("bookmarks").countDocuments({ studentId: "stu_01", lessonId: id })).toBe(0);
    expect(await learn.setBookmark(stu("03"), id, true)).toMatchObject({ ok: false, error: { code: "forbidden" } });

    await learn.saveNote(stu("01"), id, { text: "  <script>x</script> remember  " });
    expect((await col("lessonNotes").findOne({ studentId: "stu_01", lessonId: id }))?.text).toBe("<script>x</script> remember");
    await learn.saveNote(stu("01"), id, { text: "   " });
    expect(await col("lessonNotes").countDocuments({ studentId: "stu_01", lessonId: id })).toBe(0);
  });

  test("notification reads are kept once per account", async () => {
    const res = await learn.markRead(stu("01"), { ids: ["n1", "n2", "n1"] });
    expect(res.ok && res.data.marked).toBe(2);
    const again = await learn.markRead(stu("01"), { ids: ["n1", "n3"] });
    expect(again.ok && again.data.marked).toBe(1);
  });
});

describe("quizzes are graded on the server", () => {
  test("the quiz never carries its answers before it is over; it waits for the module's lessons", async () => {
    const res = await learn.getQuiz(stu("01"), "mod_c3o_1");
    expect(res.ok).toBe(true);
    expect(JSON.stringify(res)).not.toMatch(/correctIndex|explanation/);
    expect(res.ok && res.data.access).toMatchObject({ allowed: false, blockedBy: "lessons" });
    expect(await learn.startQuiz(stu("01"), "mod_c3o_1")).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  test("racing starts make one open attempt; a wrong submit fails and keeps the answers hidden", async () => {
    await finishModule("stu_01", "mod_c3o_1");
    const starts = await Promise.all(Array.from({ length: 5 }, () => learn.startQuiz(stu("01"), "mod_c3o_1")));
    const ids = new Set(starts.map((s) => (s.ok ? s.data.open?._id : "x")));
    expect(ids.size).toBe(1);
    expect(await col("quizAttempts").countDocuments({ studentId: "stu_01", status: "in_progress" })).toBe(1);
    const open = starts[0].ok ? starts[0].data.open : undefined;
    expect(open?.deadlineAt).toBeTruthy();

    const wrong = answers1.map((a) => (a + 1) % 4);
    const res = await learn.submitQuiz(stu("01"), "mod_c3o_1", { answers: wrong });
    expect(res.ok && res.data.attempt).toMatchObject({ passed: false, score: 0 });
    expect(res.ok && res.data.review).toBeUndefined();
    expect(res.ok && res.data.attemptsLeft).toBe(2);
    expect(JSON.stringify(res)).not.toMatch(/correctIndex/);
  });

  test("submitting twice at once counts once; passing opens the next module and shows the review", async () => {
    await learn.startQuiz(stu("01"), "mod_c3o_1");
    const [a, b] = await Promise.all([
      learn.submitQuiz(stu("01"), "mod_c3o_1", { answers: answers1 }),
      learn.submitQuiz(stu("01"), "mod_c3o_1", { answers: answers1 }),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(a.ok && b.ok && a.data.attempt._id).toBe(b.ok ? b.data.attempt._id : "");
    expect(await col("quizAttempts").countDocuments({ studentId: "stu_01", quizId: "quiz_c3o_1", status: "submitted" })).toBe(2);
    const opened = [a, b].find((r) => r.ok && r.data.unlockedNextModule);
    expect(opened?.ok && opened.data.unlockedNextModule?._id).toBe("mod_c3o_2");
    expect(a.ok && a.data.review?.length).toBe(answers1.length);
    // Module 2 lessons now open.
    const m2 = (await col("lessons").findOne({ moduleId: "mod_c3o_2" }))!;
    expect((await learn.lessonForStudent(stu("01"), m2._id)).ok).toBe(true);
  });

  test("answers sent after the time limit are not counted; an abandoned attempt is closed as unanswered", async () => {
    await finishModule("stu_08", "mod_c3o_1");
    const start = await learn.startQuiz(stu("08"), "mod_c3o_1");
    const id = start.ok ? start.data.open!._id : "";
    await col("quizAttempts").updateOne({ _id: id }, { $set: { deadlineAt: new Date(Date.now() - 60_000).toISOString() } });
    const late = await learn.submitQuiz(stu("08"), "mod_c3o_1", { answers: answers1 });
    expect(late.ok && late.data).toMatchObject({ late: true, attempt: { score: 0, passed: false } });

    const again = await learn.startQuiz(stu("08"), "mod_c3o_1");
    const id2 = again.ok ? again.data.open!._id : "";
    await col("quizAttempts").updateOne({ _id: id2 }, { $set: { deadlineAt: new Date(Date.now() - 120_000).toISOString() } });
    // The tab was closed: the next look at the quiz closes it, and it used an attempt.
    const view = await learn.getQuiz(stu("08"), "mod_c3o_1");
    expect(view.ok && view.data.open).toBeUndefined();
    expect(view.ok && view.data.access.attemptsLeft).toBe(1);
    expect((await col("quizAttempts").findOne({ _id: id2 }))?.status).toBe("submitted");
  });

  test("no attempts left means no start, and the review is shown", async () => {
    await learn.startQuiz(stu("08"), "mod_c3o_1");
    await learn.submitQuiz(stu("08"), "mod_c3o_1", { answers: answers1.map(() => -1) });
    expect(await learn.startQuiz(stu("08"), "mod_c3o_1")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const view = await learn.getQuiz(stu("08"), "mod_c3o_1");
    expect(view.ok && view.data.review?.length).toBe(answers1.length);
    expect(await learn.submitQuiz(stu("08"), "mod_c3o_2", { answers: [] })).toMatchObject({ ok: false });
  });
});

describe("practicals", () => {
  test("due date and late flag are worked out on the server; a second send waits for review", async () => {
    const lesson = m1Lessons[0];
    const res = await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "https://example.com/work", notes: "Done", files: [] });
    expect(res.ok && res.data).toMatchObject({ status: "pending", attempt: 1, resubmitted: false });
    expect(res.ok && res.data.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.ok && typeof res.data.late).toBe("boolean");
    expect(await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "https://example.com/again", notes: "", files: [] })).toMatchObject({ ok: false, error: { code: "conflict" } });

    await col("submissions").updateOne({ studentId: "stu_01", lessonId: lesson._id }, { $set: { status: "needs_revision" } });
    const again = await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "https://example.com/v2", notes: "Fixed", files: [] });
    expect(again.ok && again.data).toMatchObject({ status: "pending", attempt: 2, resubmitted: true, projectUrl: "https://example.com/v2" });
    // Now the practical step can be marked.
    expect((await learn.completeStep(stu("01"), lesson._id, { step: "practical" })).ok).toBe(true);
  });

  test("files must be the student's own uploads or a small photo or PDF; links must be web links", async () => {
    const lesson = m1Lessons.find((l) => l._id.endsWith("_d5"))!;
    await col("uploads").insertOne({ _id: "aaaaaaaaaaaaaaaaaaaaaaaa", uploadedBy: "acc_stu_03", purpose: "practical", status: "complete" } as never);
    const foreign = await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "", notes: "", files: [{ name: "x.pdf", url: "/api/v1/files/aaaaaaaaaaaaaaaaaaaaaaaa" }] });
    expect(foreign).toMatchObject({ ok: false, error: { code: "invalid", field: "files" } });
    const html = await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "", notes: "", files: [{ name: "x.html", url: "data:text/html;base64,PHNjcmlwdD4=" }] });
    expect(html).toMatchObject({ ok: false, error: { code: "invalid" } });
    const js = await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "javascript:alert(1)", notes: "", files: [] });
    expect(js.ok).toBe(false);
    const pdf = await learn.submitPractical(stu("01"), lesson._id, { projectUrl: "", notes: "", files: [{ name: "w.pdf", url: "data:application/pdf;base64,JVBERi0xLjQ=" }] });
    expect(pdf.ok).toBe(true);
  });
});

describe("doubts, profile and certificates", () => {
  test("a doubt is only for a course the student takes", async () => {
    expect(await learn.createTicket(stu("01"), { courseId: "course_01_launchpad", type: "doubt", topic: "Q", message: "Help" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const res = await learn.createTicket(stu("01"), { courseId: COURSE, type: "doubt", lessonId: m1Lessons[0]._id, topic: "Listing", message: "How?" });
    expect(res.ok && res.data).toMatchObject({ status: "open", studentId: "stu_01" });
    expect(await learn.createTicket(stu("01"), { courseId: COURSE, type: "doubt", lessonId: "les_c1_1", topic: "Q", message: "?" })).toMatchObject({ ok: false, error: { field: "lessonId" } });
  });

  test("the profile takes only its own fields; a phone in use is refused; a new phone moves the login too", async () => {
    expect(learn.profileInput.safeParse({ name: "New name" }).success).toBe(false);
    expect(learn.profileInput.safeParse({ photoUrl: "javascript:alert(1)" }).success).toBe(false);
    const other = (await col("students").findOne({ _id: "stu_02" }))!;
    expect(await learn.updateMyProfile(stu("01"), { phone: other.phone })).toMatchObject({ ok: false, error: { code: "conflict" } });
    const res = await learn.updateMyProfile(stu("01"), { phone: "+91 91234 56780", city: "Indore" });
    expect(res.ok && res.data).toMatchObject({ phone: "9123456780", city: "Indore" });
    expect((await col("users").findOne({ _id: "acc_stu_01" }))?.phone).toBe("9123456780");
  });

  test("a recorded course's certificate: refused until every check is met, then made once", async () => {
    // A small course of its own: one module with a quiz and one practical.
    const base = (await col("courses").findOne({ _id: COURSE }))!;
    await col("courses").insertOne({ ...base, _id: "course_cert", slug: "cert-course", offerPrice: 0 });
    await col("modules").insertOne({ _id: "mod_cert", courseId: "course_cert", order: 1, title: "Only", unlockRule: "open" } as never);
    const quiz = (await col("quizzes").findOne({ moduleId: "mod_c3o_1" }))!;
    await col("quizzes").insertOne({ ...quiz, _id: "quiz_cert", moduleId: "mod_cert", courseId: "course_cert" });
    await col("lessons").insertOne({ ...m1Lessons[0], _id: "les_cert", moduleId: "mod_cert", courseId: "course_cert" } as never);
    await col("enrollments").insertOne({ _id: "enr_cert", studentId: "stu_01", courseId: "course_cert", enrolledAt: new Date().toISOString(), amountPaid: 0, paymentMode: "UPI", receiptNo: "", courseFee: 0, discount: 0, netFee: 0 });

    const early = await learn.claimCertificate(stu("01"), "course_cert");
    expect(early).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(!early.ok && early.error.message).toMatch(/0 of 1 quizzes passed/);

    await finishModule("stu_01", "mod_cert");
    await learn.startQuiz(stu("01"), "mod_cert");
    expect((await learn.submitQuiz(stu("01"), "mod_cert", { answers: quiz.questions.map((q) => q.correctIndex) })).ok).toBe(true);
    await learn.submitPractical(stu("01"), "les_cert", { projectUrl: "https://example.com/cert", notes: "", files: [] });
    expect((await learn.claimCertificate(stu("01"), "course_cert")).ok).toBe(false);
    await col("submissions").updateOne({ studentId: "stu_01", lessonId: "les_cert" }, { $set: { status: "approved" } });

    const claims = await Promise.all([learn.claimCertificate(stu("01"), "course_cert"), learn.claimCertificate(stu("01"), "course_cert")]);
    expect(claims.every((c) => c.ok)).toBe(true);
    expect(await col("certificates").countDocuments({ studentId: "stu_01", courseId: "course_cert" })).toBe(1);
    const cert = claims[0].ok ? claims[0].data : null;
    expect(cert?.certificateNo).toMatch(/^FETA-CERT-\d{4}-\d{3}$/);
    expect(cert?.verifyCode).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
  });

  test("classroom courses are issued by the centre, not claimed", async () => {
    expect(await learn.claimCertificate(stu("02"), "course_03_expert")).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  test("the learning snapshot is the student's own and carries no quiz answers", async () => {
    const res = await learn.myLearning(stu("01"));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.quizAttempts.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.data)).not.toMatch(/"answers"|correctIndex/);
    for (const list of [res.data.lessonProgress, res.data.submissions, res.data.supportTickets, res.data.certificates, res.data.bookmarks]) {
      expect(list.every((r) => r.studentId === "stu_01")).toBe(true);
    }
    expect(res.data.notificationReads.every((r) => r.userId === "acc_stu_01")).toBe(true);
  });
});
