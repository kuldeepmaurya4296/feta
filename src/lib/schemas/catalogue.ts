import { z } from "zod";

/**
 * Course, module, lesson, quiz, category, level and syllabus fields. The API checks every request body with
 * these; the admin forms show the same messages. Nested objects are strict, so a field the server doesn't know
 * is refused rather than saved.
 */

const text = (max: number, label = "This") => z.string().trim().max(max, `${label} is too long (max ${max} characters).`);
const required = (label: string, max: number) => text(max, label).min(1, `${label} is required.`);
const list = (max: number, itemMax: number) => z.array(text(itemMax)).max(max, `Keep it to ${max} items or fewer.`);
export const recordId = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "Not a valid id.");

/**
 * Links to media: https/http, a path on this site ("/thumbnails/x.webp", "/api/v1/files/<id>"), or empty.
 * Never `javascript:`, `data:` or a protocol-relative "//host" link.
 */
export const mediaUrl = z
  .string()
  .trim()
  .max(2000, "This link is too long.")
  .refine((v) => {
    if (!v) return true;
    if (v.startsWith("/")) return !v.startsWith("//") && !v.startsWith("/\\") && !/\s/.test(v);
    try {
      const u = new URL(v);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Use a link that starts with https:// or an uploaded file.");

const rupees = (label: string) =>
  z.number().int(`${label} must be whole rupees.`).min(0, `${label} can't be negative.`).max(10_000_000, `${label} is too high.`);
const percent = z.number().int().min(0).max(100);

export const courseFields = z.strictObject({
  title: required("Course title", 80),
  subtitle: required("Short description", 300),
  categoryId: recordId,
  format: z.enum(["offline", "live", "recorded"]),
  tags: list(20, 40).optional(),
  durationDays: z.number().int().min(1, "Duration must be at least 1 day.").max(730).optional(),
  progressionMode: z.enum(["sequential", "flexible"]),
  duration: text(60),
  level: text(40),
  price: rupees("MRP"),
  offerPrice: rupees("Offer price"),
  thumbnailUrl: mediaUrl.optional(),
  thumbnailGradient: text(200),
  badgeText: text(40),
  facultyIds: z.array(recordId).max(50).optional(),
  language: text(60).optional(),
  prerequisites: list(20, 200).optional(),
  targetAudience: list(20, 200).optional(),
  certificateEnabled: z.boolean().optional(),
  showSplitOnPage: z.boolean().optional(),
  isFlagship: z.boolean().optional(),
  published: z.boolean(),
  highlights: list(20, 200),
  methodologySplit: z.strictObject({ theory: percent, practical: percent, live: percent }),
});

const priceAndSplit = <T extends { price?: number; offerPrice?: number; methodologySplit?: { theory: number; practical: number; live: number } }>(
  v: T,
  ctx: z.RefinementCtx
) => {
  if (v.price !== undefined && v.offerPrice !== undefined && v.offerPrice > v.price) {
    ctx.addIssue({ code: "custom", path: ["offerPrice"], message: "Offer price can't be more than the MRP." });
  }
  const s = v.methodologySplit;
  if (s && s.theory + s.practical + s.live !== 100) {
    ctx.addIssue({ code: "custom", path: ["methodologySplit"], message: "Delivery split must add up to 100%." });
  }
};

export const courseCreateInput = courseFields.superRefine(priceAndSplit);
/** A patch can't change the price of one side alone past the other; the service checks the saved values too. */
export const coursePatchInput = courseFields.partial().superRefine(priceAndSplit);

export const unlockRule = z.enum(["open", "quiz_gated", "completion_gated", "manual_locked"]);

export const moduleFields = z.strictObject({
  courseId: recordId,
  order: z.number().int().min(1).max(500),
  title: required("Module title", 120),
  description: text(1000),
  dayRange: text(60),
  unlockRule,
});
export const moduleCreateInput = moduleFields;
export const modulePatchInput = moduleFields.omit({ courseId: true }).partial();

const resource = z.strictObject({
  label: required("Resource name", 120),
  url: mediaUrl.refine((v) => v.length > 0, "Add the resource link."),
  type: z.enum(["pdf", "template", "link", "sheet"]),
});
const preQuiz = z
  .strictObject({
    question: required("Question", 500),
    options: z.array(required("Option", 200)).min(2, "Add at least two options.").max(6),
    correctIndex: z.number().int().min(0),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: "Choose the right answer.", path: ["correctIndex"] });

export const lessonFields = z.strictObject({
  courseId: recordId,
  moduleId: recordId,
  order: z.number().int().min(1).max(1000),
  dayNumber: z.number().int().min(0).max(730),
  title: required("Lesson title", 150),
  methodologyTag: z.enum(["theory", "practical", "live"]),
  durationMinutes: z.number().int().min(0).max(1440),
  videoUrl: mediaUrl,
  thumbnailUrl: mediaUrl.optional(),
  pdfUrl: mediaUrl.optional(),
  pdfTitle: text(150).optional(),
  /** Rich text; cleaned on the server before it is saved. */
  content: text(100_000),
  practicalPrompt: text(5000).optional(),
  practicalDueDays: z.number().int().min(0).max(365).optional(),
  preQuiz: preQuiz.optional(),
  stepOrder: z.array(z.enum(["prequiz", "video", "pdf", "notes", "practical"])).max(5).optional(),
  resources: z.array(resource).max(30),
  isFreePreview: z.boolean().optional(),
  status: z.enum(["draft", "published"]).optional(),
});
export const lessonCreateInput = lessonFields;
export const lessonPatchInput = lessonFields.omit({ courseId: true }).partial();

const questionShape = z.strictObject({
  question: required("Question", 1000),
  options: z.array(required("Option", 300)).min(2, "Add at least two options.").max(6, "Use at most six options."),
  correctIndex: z.number().int().min(0),
  explanation: text(2000),
});
const rightAnswer = (q: { options: string[]; correctIndex: number }) => q.correctIndex < q.options.length;
export const quizQuestionInput = questionShape.refine(rightAnswer, { message: "Choose the right answer.", path: ["correctIndex"] });
export const quizSettingsInput = z.strictObject({
  title: required("Quiz title", 150).optional(),
  description: text(1000).optional(),
  passingScore: z.number().int().min(1).max(100).optional(),
  timeLimitMinutes: z.number().int().min(1).max(240).optional(),
  /** 0 = unlimited. */
  maxAttempts: z.number().int().min(0).max(20).optional(),
});

export const categoryFields = z.strictObject({
  name: required("Category name", 60),
  description: text(500),
  icon: text(40),
  color: text(40),
  published: z.boolean(),
  order: z.number().int().min(1).max(1000).optional(),
});
export const categoryPatchInput = categoryFields.omit({ order: true }).partial();
export const levelFields = z.strictObject({ name: required("Level name", 40), description: text(300) });
export const levelPatchInput = levelFields.partial();
/** Where the deleted item's courses go. Needed only when some course uses it. */
export const reassignInput = z.strictObject({ reassignToId: recordId.optional() });
export const moveInput = z.strictObject({ direction: z.enum(["up", "down"]) });

export const syllabusPatchInput = z.strictObject({
  courseNo: text(40).optional(),
  tagline: text(300).optional(),
  syllabusPdfUrl: mediaUrl.optional(),
  format: text(120).optional(),
  theoryDays: z.number().int().min(0).max(730).optional(),
  practicalDays: z.number().int().min(0).max(730).optional(),
  supportDays: z.number().int().min(0).max(730).optional(),
  outcomes: list(30, 300).optional(),
  portfolio: z.array(z.strictObject({ title: required("Title", 150), detail: text(500) })).max(30).optional(),
  eligibilityNote: text(1000).optional(),
});

export const curriculumDayInput = z
  .strictObject({
    day: z.number().int().min(1).max(730),
    dayEnd: z.number().int().min(1).max(730).optional(),
    moduleId: recordId,
    kind: z.enum(["theory", "practical", "support"]),
    label: text(40).optional(),
    title: required("Day title", 150),
    summary: text(1000),
  })
  .refine((d) => d.dayEnd === undefined || d.dayEnd >= d.day, { message: "The last day can't be before the first.", path: ["dayEnd"] });
export const saveDayInput = z.strictObject({ entry: curriculumDayInput, replaceDay: z.number().int().min(1).max(730).optional() });

export type CourseCreateInput = z.infer<typeof courseCreateInput>;
export type LessonCreateInput = z.infer<typeof lessonCreateInput>;
