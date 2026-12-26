import { describe, expect, test } from "vitest";
import {
  courseSyllabi,
  initialCategories,
  initialCourses,
  initialFaqs,
  initialLanding,
  initialLessons,
  initialLevels,
  initialModules,
  initialQuizzes,
  initialReels,
  initialRoadmap,
} from "@/data";
import * as c from "@/lib/schemas/catalogue";
import * as w from "@/lib/schemas/website";

/**
 * Parity: every record the app ships with passes the API's input rules, so an admin can save any of them
 * through the API without a surprise error (09-testing.md "parity").
 */
type Schema = { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } };
const without = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
function problems(schema: Schema, rows: object[], drop: string[]) {
  return rows.flatMap((r) => {
    const res = schema.safeParse(without(r, drop));
    return res.success ? [] : [`${(r as { _id?: string })._id}: ${res.error!.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`];
  });
}

describe("seed data passes the API input rules", () => {
  test("courses, modules, lessons", () => {
    expect(problems(c.courseCreateInput, initialCourses, ["_id", "createdAt", "slug"])).toEqual([]);
    expect(problems(c.moduleCreateInput, initialModules, ["_id", "createdAt"])).toEqual([]);
    expect(problems(c.lessonCreateInput, initialLessons, ["_id", "createdAt"])).toEqual([]);
  });

  test("quizzes, categories, levels, syllabi", () => {
    for (const q of initialQuizzes) {
      expect(problems(c.quizQuestionInput, q.questions, ["_id"])).toEqual([]);
      expect(problems(c.quizSettingsInput, [q], ["_id", "createdAt", "courseId", "moduleId", "questions"])).toEqual([]);
    }
    expect(problems(c.categoryFields, initialCategories, ["_id", "createdAt", "slug"])).toEqual([]);
    expect(problems(c.levelFields, initialLevels, ["_id", "order"])).toEqual([]);
    expect(problems(c.syllabusPatchInput, courseSyllabi, ["courseId", "days", "totalDays"])).toEqual([]);
    for (const s of courseSyllabi) expect(problems(c.curriculumDayInput, s.days, [])).toEqual([]);
  });

  test("website content", () => {
    expect(problems(w.reelFields, initialReels, ["_id", "createdAt"])).toEqual([]);
    expect(problems(w.faqFields, initialFaqs, ["_id", "createdAt"])).toEqual([]);
    expect(problems(w.roadmapFields, initialRoadmap, ["_id", "createdAt"])).toEqual([]);
    expect(problems(w.landingPatchInput, [initialLanding], [])).toEqual([]);
  });
});

describe("media links", () => {
  test("https, http and site paths pass; scripts, data and protocol-relative links don't", () => {
    for (const good of ["", "https://youtu.be/x", "http://example.com/a.pdf", "/thumbnails/a.webp", "/api/v1/files/abc"]) {
      expect(c.mediaUrl.safeParse(good).success, good).toBe(true);
    }
    for (const bad of ["javascript:alert(1)", "data:text/html,<script>", "//evil.example/x", "/\\evil.example", "ftp://x/y", "/a b"]) {
      expect(c.mediaUrl.safeParse(bad).success, bad).toBe(false);
    }
  });
});
