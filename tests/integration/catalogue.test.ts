import { beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { courseDetail, listCourses, loadPublicCatalogue, staffCatalogue } from "@/server/services/catalogue-read";
import * as cw from "@/server/services/catalogue-write";
import { verifyCertificate } from "@/server/services/certificates-public";
import * as web from "@/server/services/website";
import { courseCreateInput, lessonCreateInput } from "@/lib/schemas/catalogue";
import { landingPatchInput } from "@/lib/schemas/website";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("catalogue");
const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const student: SessionUser = { userId: "acc_stu_01", role: "student", status: "active", studentId: "stu_01" };

beforeAll(async () => {
  await seedDatabase(testDb());
}, 120_000);

const newCourse = (title: string) =>
  courseCreateInput.parse({
    title,
    subtitle: "A short test course.",
    categoryId: "cat_amazon",
    format: "recorded",
    progressionMode: "sequential",
    duration: "2 weeks",
    level: "Beginner",
    price: 5000,
    offerPrice: 4000,
    thumbnailGradient: "from-teal-500 to-cyan-500",
    badgeText: "",
    published: false,
    highlights: [],
    methodologySplit: { theory: 50, practical: 50, live: 0 },
    durationDays: 14,
  });

const newLesson = (courseId: string, moduleId: string, extra: Record<string, unknown> = {}) =>
  lessonCreateInput.parse({
    courseId,
    moduleId,
    order: 1,
    dayNumber: 1,
    title: "Lesson one",
    methodologyTag: "theory",
    durationMinutes: 20,
    videoUrl: "https://www.youtube.com/watch?v=abc",
    content: "<p>Hello</p>",
    resources: [],
    ...extra,
  });

describe("public catalogue", () => {
  test("only published courses; lesson bodies only for free previews; no quizzes at all", async () => {
    const created = await cw.addCourse(admin, newCourse("Hidden Draft Course"));
    if (!created.ok) throw new Error(created.error.message);
    const cat = await loadPublicCatalogue();
    expect(cat.courses.some((c) => c._id === created.data._id)).toBe(false);
    expect(cat.modules.some((m) => m.courseId === created.data._id)).toBe(false);
    const seeded = (await col("lessons").findOne({ isFreePreview: true, content: { $ne: "" } }))!;
    const preview = cat.lessons.find((l) => l._id === seeded._id);
    expect(preview?.content).toBe(seeded.content);
    const locked = cat.lessons.find((l) => !l.isFreePreview);
    expect(locked).toBeDefined();
    expect(locked).not.toHaveProperty("content");
    expect(locked).not.toHaveProperty("videoUrl");
    expect(JSON.stringify(cat)).not.toContain("correctIndex");
  });

  test("draft lessons and unpublished categories stay hidden", async () => {
    await col("lessons").updateOne({ _id: "les_c1_2" }, { $set: { status: "draft" } });
    expect((await loadPublicCatalogue()).lessons.some((l) => l._id === "les_c1_3")).toBe(true);
    await col("categories").updateOne({ _id: "cat_design" }, { $set: { published: false } });
    const cat = await loadPublicCatalogue();
    expect(cat.lessons.some((l) => l._id === "les_c1_2")).toBe(false);
    expect(cat.categories.some((c) => c._id === "cat_design")).toBe(false);
    await col("lessons").updateOne({ _id: "les_c1_2" }, { $unset: { status: "" } });
    await col("categories").updateOne({ _id: "cat_design" }, { $set: { published: true } });
  });

  test("course list filters and the course page by slug or id", async () => {
    const all = await listCourses({});
    expect(all.ok && all.data.items.length).toBeGreaterThan(2);
    const recorded = await listCourses({ format: "recorded" });
    expect(recorded.ok && recorded.data.items.every((c) => c.format === "recorded")).toBe(true);
    const none = await listCourses({ category: "no-such-category" });
    expect(none.ok && none.data.items).toEqual([]);
    const paged = await listCourses({ limit: 2 });
    expect(paged.ok && paged.data.nextCursor).toBeTruthy();
    const course = (await col("courses").findOne({ _id: "course_01_launchpad" }))!;
    expect(await courseDetail(course.slug)).toMatchObject({ ok: true, data: { course: { _id: course._id } } });
    expect(await courseDetail("course_01_launchpad")).toMatchObject({ ok: true });
    expect(await courseDetail("nope")).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  test("staff see drafts; answers only with courses.manage; students get nothing", async () => {
    const forAdmin = await staffCatalogue(admin);
    const forDesk = await staffCatalogue(desk);
    if (!forAdmin.ok || !forDesk.ok) throw new Error("expected data");
    expect(forAdmin.data.courses.some((c) => !c.published)).toBe(true);
    expect(forAdmin.data.quizzes[0].questions[0].correctIndex).toBeGreaterThanOrEqual(0);
    expect(forDesk.data.quizzes.every((q) => q.questions.every((x) => x.correctIndex === -1 && x.explanation === ""))).toBe(true);
    expect(await staffCatalogue(student)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });
});

describe("courses", () => {
  test("a new course gets a unique slug, a first module and an empty syllabus", async () => {
    const a = await cw.addCourse(admin, newCourse("Twin Title"));
    const b = await cw.addCourse(admin, newCourse("Twin Title"));
    if (!a.ok || !b.ok) throw new Error("expected courses");
    expect(a.data.slug).not.toBe(b.data.slug);
    expect(await col("modules").countDocuments({ courseId: a.data._id })).toBe(1);
    expect(await col("syllabi").findOne({ courseId: a.data._id })).toMatchObject({ totalDays: 14, days: [] });
    expect(await col("activityLog").countDocuments({ entityId: a.data._id, action: "created" })).toBe(1);
  });

  test("an offer price above the saved MRP is refused; a new length updates the day plan", async () => {
    const c = await cw.addCourse(admin, newCourse("Price Rules"));
    if (!c.ok) throw new Error("expected course");
    expect(await cw.updateCourse(admin, c.data._id, { offerPrice: 9000 })).toMatchObject({ ok: false, error: { field: "offerPrice" } });
    expect(await cw.updateCourse(admin, c.data._id, { durationDays: 21 })).toMatchObject({ ok: true });
    expect((await col("syllabi").findOne({ courseId: c.data._id }))?.totalDays).toBe(21);
    expect(await cw.updateCourse(admin, c.data._id, { categoryId: "cat_nope" })).toMatchObject({ ok: false, error: { field: "categoryId" } });
  });

  test("the schema refuses unknown fields, a wrong split and an offer above the MRP", () => {
    expect(courseCreateInput.safeParse({ ...newCourse("x y z"), role: "admin" }).success).toBe(false);
    expect(courseCreateInput.safeParse({ ...newCourse("x y z"), methodologySplit: { theory: 50, practical: 40, live: 0 } }).success).toBe(false);
    expect(courseCreateInput.safeParse({ ...newCourse("x y z"), offerPrice: 6000 }).success).toBe(false);
    expect(courseCreateInput.safeParse({ ...newCourse("x y z"), thumbnailUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(courseCreateInput.safeParse({ ...newCourse("x y z"), thumbnailUrl: "//evil.example/x.png" }).success).toBe(false);
  });

  test("a course with fee payments can't be deleted", async () => {
    expect(await cw.deleteCourse(admin, "course_01_launchpad")).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await col("courses").countDocuments({ _id: "course_01_launchpad" })).toBe(1);
  });

  test("deleting a course removes its content and every student's progress on it, together", async () => {
    const c = await cw.addCourse(admin, newCourse("Delete Me"));
    if (!c.ok) throw new Error("expected course");
    const mod = (await col("modules").findOne({ courseId: c.data._id }))!;
    const lesson = await cw.addLesson(admin, newLesson(c.data._id, mod._id));
    if (!lesson.ok) throw new Error("expected lesson");
    await col("lessonProgress").insertOne({ _id: "lp_x", studentId: "stu_01", lessonId: lesson.data._id, courseId: c.data._id } as never);
    await col("bookmarks").insertOne({ _id: "bm_x", studentId: "stu_01", lessonId: lesson.data._id } as never);
    await col("batches").updateOne({}, { $push: { assignedCourseIds: c.data._id } as never });

    expect(await cw.deleteCourse(admin, c.data._id)).toEqual({ ok: true, data: true });
    expect(await col("courses").countDocuments({ _id: c.data._id })).toBe(0);
    expect(await col("modules").countDocuments({ courseId: c.data._id })).toBe(0);
    expect(await col("lessons").countDocuments({ courseId: c.data._id })).toBe(0);
    expect(await col("syllabi").countDocuments({ courseId: c.data._id })).toBe(0);
    expect(await col("lessonProgress").countDocuments({ _id: "lp_x" })).toBe(0);
    expect(await col("bookmarks").countDocuments({ _id: "bm_x" })).toBe(0);
    expect(await col("batches").countDocuments({ assignedCourseIds: c.data._id })).toBe(0);
    expect(await cw.deleteCourse(admin, c.data._id)).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  test("publish sets the asked state, so a double click doesn't undo it", async () => {
    const c = await cw.addCourse(admin, newCourse("Publish Twice"));
    if (!c.ok) throw new Error("expected course");
    await cw.setCoursePublished(admin, c.data._id, true);
    await cw.setCoursePublished(admin, c.data._id, true);
    expect((await col("courses").findOne({ _id: c.data._id }))?.published).toBe(true);
  });
});

describe("modules, lessons and quizzes", () => {
  test("lesson notes are cleaned of scripts, event handlers and javascript: links", async () => {
    const res = await cw.addLesson(
      admin,
      newLesson("course_01_launchpad", "mod_c1_1", {
        content: `<p onclick="steal()">Hi</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a><a href="https://ok.example">ok</a><iframe src="https://evil.example"></iframe>`,
      })
    );
    if (!res.ok) throw new Error("expected lesson");
    const html = res.data.content;
    expect(html).not.toMatch(/script|onclick|onerror|javascript:|<img|<iframe|alert/);
    expect(html).toContain('<a href="https://ok.example" target="_blank" rel="noopener noreferrer">ok</a>');
    await cw.updateLesson(admin, res.data._id, { content: `<b>ok</b><svg onload=alert(1)></svg>` });
    expect((await col("lessons").findOne({ _id: res.data._id }))?.content).toBe("<b>ok</b>");
  });

  test("a lesson can't be put in another course's module", async () => {
    expect(await cw.addLesson(admin, newLesson("course_01_launchpad", "mod_c2_1"))).toMatchObject({ ok: false, error: { field: "moduleId" } });
  });

  test("the first question creates the quiz once, even when sent twice at the same time", async () => {
    const c = await cw.addCourse(admin, newCourse("Quiz Race"));
    if (!c.ok) throw new Error("expected course");
    const mod = (await col("modules").findOne({ courseId: c.data._id }))!;
    const q = { question: "2 + 2?", options: ["3", "4"], correctIndex: 1, explanation: "" };
    const [a, b] = await Promise.all([cw.addQuizQuestion(admin, mod._id, q), cw.addQuizQuestion(admin, mod._id, q)]);
    expect(a.ok && b.ok).toBe(true);
    const quizzes = await col("quizzes").find({ moduleId: mod._id }).toArray();
    expect(quizzes).toHaveLength(1);
    expect(quizzes[0].questions).toHaveLength(2);
    expect(quizzes[0]).toMatchObject({ passingScore: 70, timeLimitMinutes: 10 });

    const qid = quizzes[0].questions[0]._id;
    expect(await cw.updateQuizQuestion(admin, mod._id, qid, { ...q, question: "3 + 3?", options: ["6", "7"], correctIndex: 0 })).toMatchObject({ ok: true });
    expect(await cw.deleteQuizQuestion(admin, mod._id, qid)).toMatchObject({ ok: true });
    expect(await cw.updateQuizSettings(admin, mod._id, { passingScore: 80 })).toMatchObject({ ok: true, data: { passingScore: 80 } });
    // 3 attempts, then back to unlimited (0 removes the limit, as the browser store leaves it undefined).
    expect(await cw.updateQuizSettings(admin, mod._id, { maxAttempts: 3 })).toMatchObject({ ok: true, data: { maxAttempts: 3 } });
    const unlimited = await cw.updateQuizSettings(admin, mod._id, { maxAttempts: 0, title: "Final check" });
    expect(unlimited).toMatchObject({ ok: true, data: { title: "Final check" } });
    expect(unlimited.ok && "maxAttempts" in unlimited.data).toBe(false);
    expect(await cw.updateQuizSettings(admin, mod._id, {})).toMatchObject({ ok: false, error: { code: "invalid" } });
    expect(await cw.updateQuizQuestion(admin, "mod_c1_1", qid, q)).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  test("deleting a module removes its lessons, quiz, progress and day-plan entries", async () => {
    const c = await cw.addCourse(admin, newCourse("Module Delete"));
    if (!c.ok) throw new Error("expected course");
    const mod = (await col("modules").findOne({ courseId: c.data._id }))!;
    const lesson = await cw.addLesson(admin, newLesson(c.data._id, mod._id));
    await cw.addQuizQuestion(admin, mod._id, { question: "Q?", options: ["a", "b"], correctIndex: 0, explanation: "" });
    await cw.saveCurriculumDay(admin, c.data._id, { day: 1, moduleId: mod._id, kind: "theory", title: "Day one", summary: "" });
    if (!lesson.ok) throw new Error("expected lesson");
    await col("lessonNotes").insertOne({ _id: "ln_x", studentId: "stu_01", lessonId: lesson.data._id, text: "n", updatedAt: "" });

    expect(await cw.deleteModule(admin, mod._id)).toEqual({ ok: true, data: true });
    expect(await col("lessons").countDocuments({ moduleId: mod._id })).toBe(0);
    expect(await col("quizzes").countDocuments({ moduleId: mod._id })).toBe(0);
    expect(await col("lessonNotes").countDocuments({ _id: "ln_x" })).toBe(0);
    expect((await col("syllabi").findOne({ courseId: c.data._id }))?.days).toEqual([]);
  });

  test("day plan: save, move to another day, delete", async () => {
    const c = await cw.addCourse(admin, newCourse("Day Plan"));
    if (!c.ok) throw new Error("expected course");
    const mod = (await col("modules").findOne({ courseId: c.data._id }))!;
    await cw.saveCurriculumDay(admin, c.data._id, { day: 2, moduleId: mod._id, kind: "theory", title: "Two", summary: "" });
    await cw.saveCurriculumDay(admin, c.data._id, { day: 1, moduleId: mod._id, kind: "theory", title: "One", summary: "" });
    await cw.saveCurriculumDay(admin, c.data._id, { day: 3, moduleId: mod._id, kind: "practical", title: "Moved", summary: "" }, 2);
    let s = await col("syllabi").findOne({ courseId: c.data._id });
    expect(s?.days.map((d) => [d.day, d.title])).toEqual([[1, "One"], [3, "Moved"]]);
    await cw.deleteCurriculumDay(admin, c.data._id, 1);
    s = await col("syllabi").findOne({ courseId: c.data._id });
    expect(s?.days.map((d) => d.day)).toEqual([3]);
    expect(await cw.saveCurriculumDay(admin, c.data._id, { day: 4, moduleId: "mod_c1_1", kind: "theory", title: "x", summary: "" })).toMatchObject({ ok: false });
  });
});

describe("categories and levels", () => {
  test("deleting a category moves its courses; it can't move them to itself", async () => {
    const cat = await cw.addCategory(admin, { name: "Temp Cat", description: "", icon: "Box", color: "teal", published: true });
    if (!cat.ok) throw new Error("expected category");
    const c = await cw.addCourse(admin, { ...newCourse("In Temp Cat"), categoryId: cat.data._id });
    if (!c.ok) throw new Error("expected course");
    expect(await cw.deleteCategory(admin, cat.data._id, cat.data._id)).toMatchObject({ ok: false });
    expect(await cw.deleteCategory(admin, cat.data._id, "cat_amazon")).toEqual({ ok: true, data: true });
    expect((await col("courses").findOne({ _id: c.data._id }))?.categoryId).toBe("cat_amazon");
  });

  test("a category or level no course uses can be deleted without picking where courses go", async () => {
    const cat = await cw.addCategory(admin, { name: "Empty Cat", description: "", icon: "Box", color: "teal", published: false });
    const lvl = await cw.addLevel(admin, { name: "Empty Level", description: "" });
    if (!cat.ok || !lvl.ok) throw new Error("expected category and level");
    expect(await cw.deleteCategory(admin, cat.data._id)).toEqual({ ok: true, data: true });
    expect(await cw.deleteLevel(admin, lvl.data._id)).toEqual({ ok: true, data: true });
    // One that courses use still needs a target.
    expect(await cw.deleteCategory(admin, "cat_amazon")).toMatchObject({ ok: false, error: { field: "reassignToId" } });
  });

  test("moving swaps with the neighbour and numbers 1…n", async () => {
    const before = await col("categories").find({}).sort({ order: 1 }).toArray();
    await cw.moveCategory(admin, before[1]._id, "up");
    const after = await col("categories").find({}).sort({ order: 1 }).toArray();
    expect(after[0]._id).toBe(before[1]._id);
    expect(after.map((c) => c.order)).toEqual(after.map((_, i) => i + 1));
    expect(await cw.moveCategory(admin, after[0]._id, "up")).toEqual({ ok: true, data: true });
  });

  test("renaming a level renames it on its courses; deleting moves them", async () => {
    const lvl = await cw.addLevel(admin, { name: "Temp Level", description: "" });
    if (!lvl.ok) throw new Error("expected level");
    expect(await cw.addLevel(admin, { name: "Temp Level", description: "" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    const c = await cw.addCourse(admin, { ...newCourse("Level Course"), level: "Temp Level" });
    if (!c.ok) throw new Error("expected course");
    await cw.updateLevel(admin, lvl.data._id, { name: "Renamed Level" });
    expect((await col("courses").findOne({ _id: c.data._id }))?.level).toBe("Renamed Level");
    const other = (await col("levels").findOne({ _id: { $ne: lvl.data._id } }))!;
    await cw.deleteLevel(admin, lvl.data._id, other._id);
    expect((await col("courses").findOne({ _id: c.data._id }))?.level).toBe(other.name);
  });
});

describe("website", () => {
  test("the public website hides unpublished items and private academy settings", async () => {
    const reel = await web.addReel(admin, { title: "Draft reel", description: "", tag: "", duration: "1:00", gradient: "", videoUrl: "https://youtu.be/x", order: 99, published: false });
    if (!reel.ok) throw new Error("expected reel");
    const site = await web.loadPublicWebsite();
    expect(site.reels.some((r) => r._id === reel.data._id)).toBe(false);
    expect(site.academy).not.toHaveProperty("feeReminderTemplate");
    expect(site.academy).not.toHaveProperty("certificateAttendancePercent");
    expect(site.academy.name).toBeTruthy();
    await web.setReelPublished(admin, reel.data._id, true);
    expect((await web.loadPublicWebsite()).reels.some((r) => r._id === reel.data._id)).toBe(true);
    expect(await web.reels.remove(admin, reel.data._id)).toEqual({ ok: true, data: true });
  });

  test("landing text: top-level fields replace; javascript: links in the navbar are refused", async () => {
    expect(await web.updateLanding(admin, { footerNote: "New footer" })).toMatchObject({ ok: true, data: { footerNote: "New footer" } });
    expect((await web.loadPublicWebsite()).landing.hero).toBeTruthy();
    expect(landingPatchInput.safeParse({ navLinks: [{ label: "x", href: "javascript:alert(1)" }] }).success).toBe(false);
    expect(landingPatchInput.safeParse({ navLinks: [{ label: "x", href: "/courses" }] }).success).toBe(true);
    expect(await web.updateLanding(admin, {})).toMatchObject({ ok: false });
  });

  test("a roadmap step must point at a real course", async () => {
    expect(await web.addRoadmapStep(admin, { courseId: "nope", dayRange: "", title: "x", description: "", tag: "", order: 1, published: true })).toMatchObject({ ok: false });
  });
});

describe("certificate check", () => {
  test("by verify code (any case), never by certificate number; no roll number in the answer", async () => {
    const res = await verifyCertificate("7kq-29d");
    expect(res).toMatchObject({ ok: true, data: { certificateNo: "FETA-CERT-2026-006", verifyCode: "7KQ-29D" } });
    expect(JSON.stringify(res)).not.toMatch(/rollNo|FETA-2026-0|phone|email/);
    expect(await verifyCertificate("FETA-CERT-2026-006")).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await verifyCertificate('{"$gt":""}')).toMatchObject({ ok: false, error: { code: "not_found" } });
  });
});
