import { describe, expect, test } from "vitest";
import {
  courseSyllabi,
  initialAcademy,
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
import { applyCatalogue, applyWebsite, upsertRecords, type CatalogueSnapshot } from "@/lib/catalogueSync";
import { isUploadedFileUrl, parseVideoUrl } from "@/lib/utils";

/** How the browser store takes in API data (NEXT_PUBLIC_API_CATALOGUE=true). */

const store = () => ({
  courses: initialCourses,
  modules: initialModules,
  lessons: initialLessons,
  quizzes: initialQuizzes,
  categories: initialCategories,
  levels: initialLevels,
  syllabi: courseSyllabi,
  reels: initialReels,
  faqs: initialFaqs,
  roadmap: initialRoadmap,
  landing: initialLanding,
  academy: initialAcademy,
  enrollments: [{ _id: "kept" }],
});

/** The public copy: published courses, lesson outlines (bodies for free previews only), no quizzes. */
function publicCopy(): CatalogueSnapshot {
  const courses = initialCourses.filter((c) => c.published);
  const ids = new Set(courses.map((c) => c._id));
  return {
    courses,
    modules: initialModules.filter((m) => ids.has(m.courseId)),
    lessons: initialLessons
      .filter((l) => ids.has(l.courseId) && l.status !== "draft")
      .map((l) => {
        if (l.isFreePreview) return l;
        const { _id, courseId, moduleId, order, dayNumber, title, methodologyTag, durationMinutes, createdAt } = l;
        return { _id, courseId, moduleId, order, dayNumber, title, methodologyTag, durationMinutes, createdAt };
      }),
    categories: initialCategories.filter((c) => c.published),
    levels: initialLevels,
    syllabi: courseSyllabi.filter((s) => ids.has(s.courseId)),
  };
}

describe("applyCatalogue", () => {
  test("staff with courses.manage take the server's copy whole, quiz answers included", () => {
    const snap: CatalogueSnapshot = { ...publicCopy(), courses: initialCourses.slice(0, 1), quizzes: [] };
    const next = applyCatalogue(store(), snap, "full");
    expect(next.courses.map((c) => c._id)).toEqual([initialCourses[0]._id]);
    expect(next.quizzes).toEqual([]);
    expect(next.enrollments).toEqual([{ _id: "kept" }]);
  });

  test("other staff keep this browser's quizzes (theirs come without answers), minus quizzes of removed modules", () => {
    const blanked = initialQuizzes.map((q) => ({ ...q, questions: q.questions.map((x) => ({ ...x, correctIndex: -1 })) }));
    const modules = initialModules.slice(0, 1);
    const next = applyCatalogue(store(), { ...publicCopy(), modules, quizzes: blanked }, "staff");
    expect(next.quizzes.every((q) => q.moduleId === modules[0]._id)).toBe(true);
    expect(next.quizzes.flatMap((q) => q.questions).every((x) => x.correctIndex >= 0)).toBe(true);
  });

  test("students and visitors keep lesson bodies and quizzes from browser data", () => {
    const before = store();
    const next = applyCatalogue(before, publicCopy(), "public");
    const paid = initialLessons.find((l) => !l.isFreePreview && l.status !== "draft" && l.content)!;
    expect(next.lessons.find((l) => l._id === paid._id)?.content).toBe(paid.content);
    expect(next.quizzes.length).toBe(initialQuizzes.length);
  });

  test("an outline change from the server wins; a lesson new on the server gets empty body fields", () => {
    const snap = publicCopy();
    const first = snap.lessons[0];
    const { courseId, moduleId, order, dayNumber, methodologyTag, durationMinutes, createdAt } = first;
    const added = { _id: "les_new", title: "Brand new", courseId, moduleId, order, dayNumber, methodologyTag, durationMinutes, createdAt };
    snap.lessons = [{ ...first, title: "Renamed" }, ...snap.lessons.slice(1), added];
    const next = applyCatalogue(store(), snap, "public");
    expect(next.lessons.find((l) => l._id === first._id)?.title).toBe("Renamed");
    expect(next.lessons.find((l) => l._id === "les_new")).toMatchObject({ content: "", videoUrl: "", resources: [] });
  });

  test("a lesson the server dropped from a served course goes; courses the public copy leaves out stay", () => {
    const snap = publicCopy();
    const gone = snap.lessons[0]._id;
    snap.lessons = snap.lessons.slice(1);
    const next = applyCatalogue(store(), snap, "public");
    expect(next.lessons.some((l) => l._id === gone)).toBe(false);
    for (const c of initialCourses.filter((x) => !x.published)) expect(next.courses.some((x) => x._id === c._id)).toBe(true);
  });
});

describe("upsertRecords", () => {
  test("replaces by id, adds new ones, and matches quizzes by module and syllabi by course", () => {
    const s = store();
    const quiz = { ...initialQuizzes[0], _id: "quiz_from_server", title: "New title" };
    const syllabus = { ...courseSyllabi[0], tagline: "Fresh" };
    const lesson = { ...initialLessons[0], title: "Edited" };
    const next = upsertRecords(s, { quizzes: [quiz], syllabi: [syllabus], lessons: [lesson, { ...lesson, _id: "les_added" }] });
    expect(next.quizzes.filter((q) => q.moduleId === quiz.moduleId)).toEqual([quiz]);
    expect(next.syllabi.find((x) => x.courseId === syllabus.courseId)?.tagline).toBe("Fresh");
    expect(next.lessons.find((l) => l._id === lesson._id)?.title).toBe("Edited");
    expect(next.lessons.at(-1)?._id).toBe("les_added");
    expect(next.lessons.length).toBe(s.lessons.length + 1);
  });

  test("a new course or reel goes first, like the store's own add", () => {
    const next = upsertRecords(store(), { courses: [{ ...initialCourses[0], _id: "course_new" }], reels: [{ ...initialReels[0], _id: "reel_new" }] });
    expect(next.courses[0]._id).toBe("course_new");
    expect(next.reels[0]._id).toBe("reel_new");
  });
});

test("applyWebsite replaces items and merges the landing text and public academy details", () => {
  const next = applyWebsite(store(), {
    landing: { programsTitle: "Programs" },
    reels: [],
    faqs: initialFaqs.slice(0, 1),
    roadmap: [],
    academy: { helpline: "+91 00000 00000" },
  });
  expect(next.landing.programsTitle).toBe("Programs");
  expect(next.landing.hero).toEqual(initialLanding.hero);
  expect(next.faqs).toHaveLength(1);
  expect(next.academy.helpline).toBe("+91 00000 00000");
  expect(next.academy.name).toBe(initialAcademy.name);
});

test("uploaded file links play as video and open as PDF", () => {
  expect(isUploadedFileUrl("/api/v1/files/65f0a1b2c3d4e5f6a7b8c9d0")).toBe(true);
  expect(isUploadedFileUrl("/api/v1/files/x/../../admin")).toBe(false);
  expect(isUploadedFileUrl("https://evil.example/api/v1/files/abc")).toBe(false);
  expect(parseVideoUrl("/api/v1/files/65f0a1b2c3d4e5f6a7b8c9d0").provider).toBe("mp4");
});
