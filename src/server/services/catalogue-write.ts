import "server-only";
import type { ClientSession } from "mongodb";
import type { z } from "zod";
import type { Course, CourseCategory, CourseLevelItem, CourseModule, CourseSyllabus, Lesson, Quiz, QuizQuestion } from "@/data/types";
import { fail, ok, type Result } from "@/lib/result";
import type {
  categoryFields,
  categoryPatchInput,
  courseCreateInput,
  coursePatchInput,
  curriculumDayInput,
  lessonCreateInput,
  lessonPatchInput,
  levelFields,
  levelPatchInput,
  moduleCreateInput,
  modulePatchInput,
  quizQuestionInput,
  quizSettingsInput,
  syllabusPatchInput,
  unlockRule,
} from "@/lib/schemas/catalogue";
import { col } from "../db/collections";
import { withTransaction } from "../db/client";
import { isDuplicateKey } from "../http/errors";
import type { SessionUser } from "../auth/session";
import { newId } from "../ids";
import { cleanHtml } from "../sanitize";
import { audit, invalidate, nowIso, TAGS, uniqueSlug } from "./common";

/**
 * Catalogue edits (`courses.manage`). Each one follows the browser store rule of the same name
 * (src/context/LMSContext.tsx), runs in a transaction when it touches more than one collection, writes the
 * activity log, and revalidates the public catalogue. The server is stricter in one place: a course with fee
 * payments or certificates can't be deleted (money and certificate records must stay); unpublish it instead.
 */

type Input<S extends z.ZodType> = z.infer<S>;
const notFound = (what: string) => fail("not_found", `This ${what} doesn't exist any more. Refresh the page.`);
/** `$pull` on an array field. The driver's types reject it on our array fields, so it is typed loosely here. */
const pullUpdate = (fields: Record<string, unknown>) => ({ $pull: fields }) as never;
const changed = (courseId?: string) => invalidate(TAGS.catalogue, ...(courseId ? [TAGS.course(courseId)] : []));

/** Removes deleted lessons and modules from every student's progress, bookmarks, notes and overrides. */
async function forgetContent(session: ClientSession, lessonIds: string[], moduleIds: string[] = []) {
  if (lessonIds.length) {
    const byLesson = { lessonId: { $in: lessonIds } };
    await col("lessonProgress").deleteMany(byLesson, { session });
    await col("bookmarks").deleteMany(byLesson, { session });
    await col("lessonNotes").deleteMany(byLesson, { session });
  }
  if (moduleIds.length) await col("moduleOverrides").deleteMany({ moduleId: { $in: moduleIds } }, { session });
}

function emptySyllabus(courseId: string, totalDays: number, tagline: string): CourseSyllabus & { _id: string } {
  return {
    _id: courseId,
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

// ---------------- Courses ----------------

export async function addCourse(user: SessionUser, input: Input<typeof courseCreateInput>): Promise<Result<Course>> {
  if (!(await col("categories").findOne({ _id: input.categoryId }, { projection: { _id: 1 } }))) {
    return fail("invalid", "Choose a category.", "categoryId");
  }
  const now = nowIso();
  for (let attempt = 0; attempt < 3; attempt++) {
    const slugs = await col("courses").distinct("slug");
    const course: Course = { ...input, _id: newId(), slug: uniqueSlug(input.title, slugs, "course"), createdAt: now };
    const firstModule: CourseModule = {
      _id: newId(),
      courseId: course._id,
      order: 1,
      title: "Module 1: Getting Started",
      description: "Foundational concepts and practical setup for this course.",
      dayRange: "Days 1 – 7",
      unlockRule: "open",
      createdAt: now,
    };
    try {
      await withTransaction(async (session) => {
        await col("courses").insertOne(course, { session });
        await col("modules").insertOne(firstModule, { session });
        await col("syllabi").insertOne(emptySyllabus(course._id, course.durationDays ?? 30, course.subtitle), { session });
        await audit(user, { entity: "course", entityId: course._id, action: "created", summary: `Created course ${course.title}` }, session);
      });
      changed(course._id);
      return ok(course);
    } catch (e) {
      // Two admins saved the same title at once: take the next free slug.
      if (!isDuplicateKey(e)) throw e;
    }
  }
  return fail("conflict", "Couldn't save the course. Please try again.");
}

export async function updateCourse(user: SessionUser, courseId: string, patch: Input<typeof coursePatchInput>): Promise<Result<Course>> {
  const current = await col("courses").findOne({ _id: courseId });
  if (!current) return notFound("course");
  const price = patch.price ?? current.price;
  const offer = patch.offerPrice ?? current.offerPrice;
  if (offer > price) return fail("invalid", "Offer price can't be more than the MRP.", "offerPrice");
  if (patch.categoryId && !(await col("categories").findOne({ _id: patch.categoryId }, { projection: { _id: 1 } }))) {
    return fail("invalid", "Choose a category.", "categoryId");
  }
  const updated = await withTransaction(async (session) => {
    const doc = await col("courses").findOneAndUpdate({ _id: courseId }, { $set: patch }, { returnDocument: "after", session });
    // The day plan always spans the course length.
    if (patch.durationDays !== undefined) {
      await col("syllabi").updateOne({ courseId }, { $set: { totalDays: patch.durationDays } }, { session });
    }
    await audit(user, { entity: "course", entityId: courseId, action: "updated", summary: `Updated ${current.title}: ${Object.keys(patch).join(", ")}` }, session);
    return doc;
  });
  if (!updated) return notFound("course");
  changed(courseId);
  return ok(updated);
}

export async function setCoursePublished(user: SessionUser, courseId: string, published: boolean): Promise<Result<Course>> {
  const doc = await col("courses").findOneAndUpdate({ _id: courseId }, { $set: { published } }, { returnDocument: "after" });
  if (!doc) return notFound("course");
  await audit(user, { entity: "course", entityId: courseId, action: published ? "published" : "unpublished", summary: `${published ? "Published" : "Unpublished"} ${doc.title}` });
  changed(courseId);
  return ok(doc);
}

export async function deleteCourse(user: SessionUser, courseId: string): Promise<Result<true>> {
  const course = await col("courses").findOne({ _id: courseId }, { projection: { title: 1 } });
  if (!course) return notFound("course");
  const enrollmentIds = await col("enrollments").distinct("_id", { courseId });
  const [paid, certified] = await Promise.all([
    col("fees").countDocuments({ $or: [{ courseId }, { enrollmentId: { $in: enrollmentIds } }] }, { limit: 1 }),
    col("certificates").countDocuments({ courseId }, { limit: 1 }),
  ]);
  if (paid || certified) {
    return fail("conflict", "This course has fee payments or certificates, so it can't be deleted. Unpublish it instead.");
  }
  await withTransaction(async (session) => {
    const moduleIds = await col("modules").distinct("_id", { courseId }, { session });
    const lessonIds = await col("lessons").distinct("_id", { courseId }, { session });
    const sessionIds = await col("liveSessions").distinct("_id", { courseId }, { session });
    const assessmentIds = await col("assessments").distinct("_id", { courseId }, { session });
    const byCourse = { courseId };
    await col("courses").deleteOne({ _id: courseId }, { session });
    await col("modules").deleteMany(byCourse, { session });
    await col("lessons").deleteMany(byCourse, { session });
    await col("quizzes").deleteMany(byCourse, { session });
    await col("enrollments").deleteMany(byCourse, { session });
    await col("assessments").deleteMany(byCourse, { session });
    if (assessmentIds.length) await col("assessmentResults").deleteMany({ assessmentId: { $in: assessmentIds } }, { session });
    await col("submissions").deleteMany({ $or: [{ moduleId: { $in: moduleIds } }, { lessonId: { $in: lessonIds } }] }, { session });
    if (moduleIds.length) await col("quizAttempts").deleteMany({ moduleId: { $in: moduleIds } }, { session });
    await col("syllabi").deleteMany(byCourse, { session });
    await col("roadmap").deleteMany(byCourse, { session });
    await col("liveSessions").deleteMany(byCourse, { session });
    if (sessionIds.length) await col("liveWatchLogs").deleteMany({ sessionId: { $in: sessionIds } }, { session });
    await col("supportTickets").deleteMany(byCourse, { session });
    await col("guestLectures").deleteMany(byCourse, { session });
    await col("attendance").deleteMany(byCourse, { session });
    await col("feeReminders").deleteMany(byCourse, { session });
    await col("batches").updateMany({ assignedCourseIds: courseId }, pullUpdate({ assignedCourseIds: courseId }), { session });
    await forgetContent(session, lessonIds, moduleIds);
    await audit(user, { entity: "course", entityId: courseId, action: "deleted", summary: `Deleted course ${course.title}` }, session);
  });
  invalidate(TAGS.catalogue, TAGS.course(courseId), TAGS.website);
  return ok(true);
}

// ---------------- Modules ----------------

export async function addModule(user: SessionUser, input: Input<typeof moduleCreateInput>): Promise<Result<CourseModule>> {
  if (!(await col("courses").findOne({ _id: input.courseId }, { projection: { _id: 1 } }))) return notFound("course");
  const mod: CourseModule = { ...input, _id: newId(), createdAt: nowIso() };
  await col("modules").insertOne(mod);
  await audit(user, { entity: "module", entityId: mod._id, action: "created", summary: `Added module ${mod.title}` });
  changed(mod.courseId);
  return ok(mod);
}

export async function updateModule(user: SessionUser, moduleId: string, patch: Input<typeof modulePatchInput>): Promise<Result<CourseModule>> {
  const doc = await col("modules").findOneAndUpdate({ _id: moduleId }, { $set: patch }, { returnDocument: "after" });
  if (!doc) return notFound("module");
  await audit(user, { entity: "module", entityId: moduleId, action: "updated", summary: `Updated module ${doc.title}: ${Object.keys(patch).join(", ")}` });
  changed(doc.courseId);
  return ok(doc);
}

export const setModuleRule = (user: SessionUser, moduleId: string, rule: Input<typeof unlockRule>) =>
  updateModule(user, moduleId, { unlockRule: rule });

export async function deleteModule(user: SessionUser, moduleId: string): Promise<Result<true>> {
  const mod = await col("modules").findOne({ _id: moduleId });
  if (!mod) return notFound("module");
  await withTransaction(async (session) => {
    const lessonIds = await col("lessons").distinct("_id", { moduleId }, { session });
    const assessmentIds = await col("assessments").distinct("_id", { moduleId }, { session });
    const byModule = { moduleId };
    await col("modules").deleteOne({ _id: moduleId }, { session });
    await col("lessons").deleteMany(byModule, { session });
    await col("quizzes").deleteMany(byModule, { session });
    await col("assessments").deleteMany(byModule, { session });
    if (assessmentIds.length) await col("assessmentResults").deleteMany({ assessmentId: { $in: assessmentIds } }, { session });
    await col("submissions").deleteMany(byModule, { session });
    await col("quizAttempts").deleteMany(byModule, { session });
    if (lessonIds.length) await col("supportTickets").deleteMany({ lessonId: { $in: lessonIds } }, { session });
    await col("syllabi").updateMany({ "days.moduleId": moduleId }, pullUpdate({ days: { moduleId } }), { session });
    await forgetContent(session, lessonIds, [moduleId]);
    await audit(user, { entity: "module", entityId: moduleId, action: "deleted", summary: `Deleted module ${mod.title}` }, session);
  });
  changed(mod.courseId);
  return ok(true);
}

// ---------------- Lessons ----------------

async function moduleOf(moduleId: string) {
  return col("modules").findOne({ _id: moduleId }, { projection: { courseId: 1 } });
}

export async function addLesson(user: SessionUser, input: Input<typeof lessonCreateInput>): Promise<Result<Lesson>> {
  const mod = await moduleOf(input.moduleId);
  if (!mod || mod.courseId !== input.courseId) return fail("invalid", "Choose a module of this course.", "moduleId");
  const lesson: Lesson = { ...input, content: cleanHtml(input.content), _id: newId(), createdAt: nowIso() };
  await col("lessons").insertOne(lesson);
  await audit(user, { entity: "lesson", entityId: lesson._id, action: "created", summary: `Added lesson ${lesson.title}` });
  changed(lesson.courseId);
  return ok(lesson);
}

export async function updateLesson(user: SessionUser, lessonId: string, patch: Input<typeof lessonPatchInput>): Promise<Result<Lesson>> {
  const current = await col("lessons").findOne({ _id: lessonId }, { projection: { courseId: 1, title: 1 } });
  if (!current) return notFound("lesson");
  if (patch.moduleId) {
    const mod = await moduleOf(patch.moduleId);
    if (!mod || mod.courseId !== current.courseId) return fail("invalid", "Choose a module of this course.", "moduleId");
  }
  const set = patch.content !== undefined ? { ...patch, content: cleanHtml(patch.content) } : patch;
  const doc = await col("lessons").findOneAndUpdate({ _id: lessonId }, { $set: set }, { returnDocument: "after" });
  if (!doc) return notFound("lesson");
  await audit(user, { entity: "lesson", entityId: lessonId, action: "updated", summary: `Updated lesson ${doc.title}: ${Object.keys(patch).join(", ")}` });
  changed(doc.courseId);
  return ok(doc);
}

export async function deleteLesson(user: SessionUser, lessonId: string): Promise<Result<true>> {
  const lesson = await col("lessons").findOne({ _id: lessonId }, { projection: { courseId: 1, title: 1 } });
  if (!lesson) return notFound("lesson");
  await withTransaction(async (session) => {
    await col("lessons").deleteOne({ _id: lessonId }, { session });
    await col("submissions").deleteMany({ lessonId }, { session });
    await col("supportTickets").deleteMany({ lessonId }, { session });
    await forgetContent(session, [lessonId]);
    await audit(user, { entity: "lesson", entityId: lessonId, action: "deleted", summary: `Deleted lesson ${lesson.title}` }, session);
  });
  changed(lesson.courseId);
  return ok(true);
}

// ---------------- Quizzes (one per module) ----------------

export async function addQuizQuestion(user: SessionUser, moduleId: string, input: Input<typeof quizQuestionInput>): Promise<Result<Quiz>> {
  const mod = await col("modules").findOne({ _id: moduleId }, { projection: { courseId: 1, title: 1 } });
  if (!mod) return notFound("module");
  const question: QuizQuestion = { _id: newId(), ...input, explanation: input.explanation || "Correct answer verified by FETA." };
  // Upsert: the first question creates the module's quiz with the browser's defaults. The unique index on
  // moduleId means two parallel first questions still make one quiz.
  const upsert = () =>
    col("quizzes").findOneAndUpdate(
      { moduleId },
      {
        $push: { questions: question } as never,
        $setOnInsert: {
          _id: newId(),
          courseId: mod.courseId,
          moduleId,
          title: `${mod.title || "Module"} Assessment`,
          description: "Score 70%+ to unlock the next module.",
          passingScore: 70,
          timeLimitMinutes: 10,
          createdAt: nowIso(),
        },
      },
      { upsert: true, returnDocument: "after" }
    );
  let quiz: Quiz | null;
  try {
    quiz = await upsert();
  } catch (e) {
    if (!isDuplicateKey(e)) throw e;
    quiz = await upsert();
  }
  if (!quiz) return notFound("module");
  if (quiz.questions.length > 100) {
    await col("quizzes").updateOne({ _id: quiz._id }, pullUpdate({ questions: { _id: question._id } }));
    return fail("invalid", "A quiz can have at most 100 questions.");
  }
  await audit(user, { entity: "quiz", entityId: quiz._id, action: "question_added", summary: `Added a question to ${quiz.title}` });
  changed(quiz.courseId);
  return ok(quiz);
}

export async function updateQuizQuestion(
  user: SessionUser,
  moduleId: string,
  questionId: string,
  input: Input<typeof quizQuestionInput>
): Promise<Result<Quiz>> {
  const quiz = await col("quizzes").findOneAndUpdate(
    { moduleId, "questions._id": questionId },
    {
      $set: {
        "questions.$.question": input.question,
        "questions.$.options": input.options,
        "questions.$.correctIndex": input.correctIndex,
        "questions.$.explanation": input.explanation,
      },
    },
    { returnDocument: "after" }
  );
  if (!quiz) return notFound("question");
  await audit(user, { entity: "quiz", entityId: quiz._id, action: "question_updated", summary: `Edited a question in ${quiz.title}` });
  changed(quiz.courseId);
  return ok(quiz);
}

export async function deleteQuizQuestion(user: SessionUser, moduleId: string, questionId: string): Promise<Result<Quiz>> {
  const quiz = await col("quizzes").findOneAndUpdate(
    { moduleId, "questions._id": questionId },
    pullUpdate({ questions: { _id: questionId } }),
    { returnDocument: "after" }
  );
  if (!quiz) return notFound("question");
  await audit(user, { entity: "quiz", entityId: quiz._id, action: "question_deleted", summary: `Removed a question from ${quiz.title}` });
  changed(quiz.courseId);
  return ok(quiz);
}

export async function updateQuizSettings(user: SessionUser, moduleId: string, patch: Input<typeof quizSettingsInput>): Promise<Result<Quiz>> {
  // 0 attempts means unlimited: the field is removed, as the browser store leaves it undefined.
  const { maxAttempts, ...rest } = patch;
  const update = {
    ...(Object.keys(rest).length || maxAttempts ? { $set: { ...rest, ...(maxAttempts ? { maxAttempts } : {}) } } : {}),
    ...(maxAttempts === 0 ? { $unset: { maxAttempts: "" as const } } : {}),
  };
  if (!Object.keys(update).length) return fail("invalid", "Nothing to change.");
  const quiz = await col("quizzes").findOneAndUpdate({ moduleId }, update, { returnDocument: "after" });
  if (!quiz) return fail("not_found", "Add a question first; the quiz is created with it.");
  await audit(user, { entity: "quiz", entityId: quiz._id, action: "settings_updated", summary: `Changed ${quiz.title}: ${Object.keys(patch).join(", ")}` });
  changed(quiz.courseId);
  return ok(quiz);
}

// ---------------- Categories and levels ----------------

export async function addCategory(user: SessionUser, input: Input<typeof categoryFields>): Promise<Result<CourseCategory>> {
  const all = await col("categories").find({}, { projection: { slug: 1, order: 1 } }).toArray();
  const category: CourseCategory = {
    ...input,
    _id: newId(),
    slug: uniqueSlug(input.name, all.map((c) => c.slug), "category"),
    order: input.order ?? all.reduce((m, c) => Math.max(m, c.order), 0) + 1,
    createdAt: nowIso(),
  };
  await col("categories").insertOne(category);
  await audit(user, { entity: "category", entityId: category._id, action: "created", summary: `Added category ${category.name}` });
  changed();
  return ok(category);
}

export async function updateCategory(user: SessionUser, categoryId: string, patch: Input<typeof categoryPatchInput>): Promise<Result<CourseCategory>> {
  const set: Partial<CourseCategory> = { ...patch };
  if (patch.name) {
    const others = await col("categories").distinct("slug", { _id: { $ne: categoryId } });
    set.slug = uniqueSlug(patch.name, others, "category");
  }
  const doc = await col("categories").findOneAndUpdate({ _id: categoryId }, { $set: set }, { returnDocument: "after" });
  if (!doc) return notFound("category");
  await audit(user, { entity: "category", entityId: categoryId, action: "updated", summary: `Updated category ${doc.name}` });
  changed();
  return ok(doc);
}

export async function deleteCategory(user: SessionUser, categoryId: string, reassignToId?: string): Promise<Result<true>> {
  const [cat, target, used] = await Promise.all([
    col("categories").findOne({ _id: categoryId }, { projection: { name: 1 } }),
    reassignToId && reassignToId !== categoryId ? col("categories").findOne({ _id: reassignToId }, { projection: { name: 1 } }) : null,
    col("courses").countDocuments({ categoryId }, { limit: 1 }),
  ]);
  if (!cat) return notFound("category");
  // Courses always need a category: they move first.
  if (used && !target) return fail("invalid", "Choose another category for its courses.", "reassignToId");
  await withTransaction(async (session) => {
    await col("categories").deleteOne({ _id: categoryId }, { session });
    if (target) await col("courses").updateMany({ categoryId }, { $set: { categoryId: target._id } }, { session });
    await col("faculty").updateMany({ categoryIds: categoryId }, pullUpdate({ categoryIds: categoryId }), { session });
    const summary = target ? `Deleted category ${cat.name}; courses moved to ${target.name}` : `Deleted category ${cat.name}`;
    await audit(user, { entity: "category", entityId: categoryId, action: "deleted", summary }, session);
  });
  changed();
  return ok(true);
}

/** Swaps with the neighbour and renumbers 1…n, like the browser store, in one transaction. */
async function move(name: "categories" | "levels", id: string, direction: "up" | "down", user: SessionUser): Promise<Result<true>> {
  const moved = await withTransaction(async (session) => {
    const items = await col(name).find({}, { projection: { _id: 1, order: 1 }, session }).sort({ order: 1, _id: 1 }).toArray();
    const i = items.findIndex((x) => x._id === id);
    if (i < 0) return null;
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= items.length) return true;
    [items[i], items[j]] = [items[j], items[i]];
    await col(name).bulkWrite(
      items.map((x, idx) => ({ updateOne: { filter: { _id: x._id }, update: { $set: { order: idx + 1 } } } })),
      { session }
    );
    await audit(user, { entity: name === "categories" ? "category" : "level", entityId: id, action: "moved", summary: `Moved ${direction}` }, session);
    return true;
  });
  if (!moved) return notFound(name === "categories" ? "category" : "level");
  changed();
  return ok(true);
}

export const moveCategory = (user: SessionUser, id: string, direction: "up" | "down") => move("categories", id, direction, user);
export const moveLevel = (user: SessionUser, id: string, direction: "up" | "down") => move("levels", id, direction, user);

export async function addLevel(user: SessionUser, input: Input<typeof levelFields>): Promise<Result<CourseLevelItem>> {
  if (await col("levels").findOne({ name: input.name }, { projection: { _id: 1 } })) {
    return fail("conflict", "A level with this name already exists.", "name");
  }
  const last = await col("levels").find({}, { projection: { order: 1 } }).sort({ order: -1 }).limit(1).next();
  const level: CourseLevelItem = { ...input, _id: newId(), order: (last?.order ?? 0) + 1 };
  await col("levels").insertOne(level);
  await audit(user, { entity: "level", entityId: level._id, action: "created", summary: `Added level ${level.name}` });
  changed();
  return ok(level);
}

/** Renaming a level renames it on every course that uses it (courses store the level name). */
export async function updateLevel(user: SessionUser, levelId: string, patch: Input<typeof levelPatchInput>): Promise<Result<CourseLevelItem>> {
  const old = await col("levels").findOne({ _id: levelId });
  if (!old) return notFound("level");
  if (patch.name && patch.name !== old.name && (await col("levels").findOne({ name: patch.name }, { projection: { _id: 1 } }))) {
    return fail("conflict", "A level with this name already exists.", "name");
  }
  const doc = await withTransaction(async (session) => {
    const next = await col("levels").findOneAndUpdate({ _id: levelId }, { $set: patch }, { returnDocument: "after", session });
    if (patch.name && patch.name !== old.name) {
      await col("courses").updateMany({ level: old.name }, { $set: { level: patch.name } }, { session });
    }
    await audit(user, { entity: "level", entityId: levelId, action: "updated", summary: `Updated level ${old.name}` }, session);
    return next;
  });
  if (!doc) return notFound("level");
  changed();
  return ok(doc);
}

export async function deleteLevel(user: SessionUser, levelId: string, reassignToId?: string): Promise<Result<true>> {
  const old = await col("levels").findOne({ _id: levelId });
  if (!old) return notFound("level");
  const [target, used] = await Promise.all([
    reassignToId && reassignToId !== levelId ? col("levels").findOne({ _id: reassignToId }) : null,
    col("courses").countDocuments({ level: old.name }, { limit: 1 }),
  ]);
  if (used && !target) return fail("invalid", "Choose another level for its courses.", "reassignToId");
  await withTransaction(async (session) => {
    await col("levels").deleteOne({ _id: levelId }, { session });
    if (target) await col("courses").updateMany({ level: old.name }, { $set: { level: target.name } }, { session });
    const summary = target ? `Deleted level ${old.name}; courses moved to ${target.name}` : `Deleted level ${old.name}`;
    await audit(user, { entity: "level", entityId: levelId, action: "deleted", summary }, session);
  });
  changed();
  return ok(true);
}

// ---------------- Syllabus and day plan ----------------

/** Creates an empty syllabus first if the course has none (like the browser's patchSyllabus). */
async function syllabusBase(courseId: string, session: ClientSession) {
  const existing = await col("syllabi").findOne({ courseId }, { session });
  if (existing) return existing;
  const course = await col("courses").findOne({ _id: courseId }, { projection: { durationDays: 1, subtitle: 1 }, session });
  if (!course) return null;
  const base = emptySyllabus(courseId, course.durationDays ?? 30, course.subtitle);
  await col("syllabi").insertOne(base, { session });
  return base;
}

const strip = ({ _id, ...rest }: CourseSyllabus & { _id?: string }): CourseSyllabus => {
  void _id;
  return rest;
};

export async function updateSyllabus(user: SessionUser, courseId: string, patch: Input<typeof syllabusPatchInput>): Promise<Result<CourseSyllabus>> {
  const doc = await withTransaction(async (session) => {
    if (!(await syllabusBase(courseId, session))) return null;
    const next = await col("syllabi").findOneAndUpdate({ courseId }, { $set: patch }, { returnDocument: "after", session });
    await audit(user, { entity: "syllabus", entityId: courseId, action: "updated", summary: `Updated the syllabus: ${Object.keys(patch).join(", ")}` }, session);
    return next;
  });
  if (!doc) return notFound("course");
  changed(courseId);
  return ok(strip(doc));
}

export async function saveCurriculumDay(
  user: SessionUser,
  courseId: string,
  entry: Input<typeof curriculumDayInput>,
  replaceDay?: number
): Promise<Result<CourseSyllabus>> {
  const mod = await moduleOf(entry.moduleId);
  if (!mod || mod.courseId !== courseId) return fail("invalid", "Choose a module of this course.", "moduleId");
  const doc = await withTransaction(async (session) => {
    const base = await syllabusBase(courseId, session);
    if (!base) return null;
    const days = [...base.days.filter((d) => d.day !== (replaceDay ?? entry.day)), entry].sort((a, b) => a.day - b.day);
    if (days.length > 730) return "too_many" as const;
    const next = await col("syllabi").findOneAndUpdate({ courseId }, { $set: { days } }, { returnDocument: "after", session });
    await audit(user, { entity: "syllabus", entityId: courseId, action: "day_saved", summary: `Saved day ${entry.day}: ${entry.title}` }, session);
    return next;
  });
  if (doc === "too_many") return fail("invalid", "The day plan is full.");
  if (!doc) return notFound("course");
  changed(courseId);
  return ok(strip(doc));
}

export async function deleteCurriculumDay(user: SessionUser, courseId: string, day: number): Promise<Result<CourseSyllabus>> {
  const doc = await col("syllabi").findOneAndUpdate({ courseId }, pullUpdate({ days: { day } }), { returnDocument: "after" });
  if (!doc) return notFound("course");
  await audit(user, { entity: "syllabus", entityId: courseId, action: "day_deleted", summary: `Removed day ${day} from the plan` });
  changed(courseId);
  return ok(strip(doc));
}
