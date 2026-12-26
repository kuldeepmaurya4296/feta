import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { beforeAll, describe, expect, test } from "vitest";
import { GET as lessonGET } from "@/app/api/v1/me/lessons/[lessonId]/route";
import { PUT as progressPUT } from "@/app/api/v1/me/progress/[lessonId]/route";
import { GET as quizGET } from "@/app/api/v1/me/quizzes/[moduleId]/route";
import { POST as startPOST } from "@/app/api/v1/me/quizzes/[moduleId]/start/route";
import { POST as submitPOST } from "@/app/api/v1/me/quizzes/[moduleId]/submit/route";
import { POST as practicalPOST } from "@/app/api/v1/me/practicals/[lessonId]/route";
import { PATCH as profilePATCH } from "@/app/api/v1/me/profile/route";
import { GET as learningGET } from "@/app/api/v1/me/learning/route";
import { POST as readPOST } from "@/app/api/v1/me/notifications/read/route";
import { claimsForUser } from "@/server/auth/claims";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { resetEnvCache } from "@/server/env";
import { setupTestDatabase } from "./db";

/** The M4 routes end to end: session cookies, roles, strict input, body size, the flag. */
const testDb = setupTestDatabase("learning_routes", { apiLearning: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";

beforeAll(async () => {
  await seedDatabase(testDb());
  await col("quizAttempts").deleteMany({ studentId: "stu_01" });
}, 120_000);

async function cookie(userId: string) {
  const claims = claimsForUser((await findUserById(userId))!);
  return `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
}
function req(method: string, path: string, opts: { cookie?: string; body?: unknown; raw?: string } = {}) {
  const headers: Record<string, string> = { origin: ORIGIN };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.body !== undefined || opts.raw !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)) });
}
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });
const read = async (res: Response) => ({ status: res.status, body: await res.json().catch(() => null), headers: res.headers });

describe("learning routes", () => {
  test("only students, signed in; staff and visitors are refused", async () => {
    const lesson = (await col("lessons").findOne({ moduleId: "mod_c3o_1" }))!;
    const anon = await read(await lessonGET(req("GET", `/api/v1/me/lessons/${lesson._id}`), params({ lessonId: lesson._id })));
    expect(anon.status).toBe(401);
    const trainer = await read(await lessonGET(req("GET", `/api/v1/me/lessons/${lesson._id}`, { cookie: await cookie("acc_fac_01") }), params({ lessonId: lesson._id })));
    expect(trainer.status).toBe(403);
    const mine = await read(await lessonGET(req("GET", `/api/v1/me/lessons/${lesson._id}`, { cookie: await cookie("acc_stu_01") }), params({ lessonId: lesson._id })));
    expect(mine.status).toBe(200);
    expect(mine.headers.get("cache-control")).toMatch(/private/);
  });

  test("the quiz over HTTP has no answers; start and submit grade on the server", async () => {
    const c = await cookie("acc_stu_01");
    const lessons = await col("lessons").find({ moduleId: "mod_c3o_1" }).toArray();
    await col("lessonProgress").insertMany(lessons.map((l) => ({ _id: `lp_r_${l._id}`, studentId: "stu_01", lessonId: l._id, courseId: l.courseId, watchedPercent: 100, completedSteps: [], completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })), { ordered: false }).catch(() => undefined);
    await col("lessonProgress").updateMany({ studentId: "stu_01", lessonId: { $in: lessons.map((l) => l._id) } }, { $set: { completedAt: new Date().toISOString() } });

    const view = await read(await quizGET(req("GET", "/api/v1/me/quizzes/mod_c3o_1", { cookie: c }), params({ moduleId: "mod_c3o_1" })));
    expect(view.status).toBe(200);
    expect(JSON.stringify(view.body)).not.toMatch(/correctIndex|explanation/);
    const start = await read(await startPOST(req("POST", "/api/v1/me/quizzes/mod_c3o_1/start", { cookie: c, body: {} }), params({ moduleId: "mod_c3o_1" })));
    expect(start.status).toBe(200);
    expect(start.body.data.open._id).toBeTruthy();

    // The page can't send its own score or "passed".
    const forged = await read(await submitPOST(req("POST", "/api/v1/me/quizzes/mod_c3o_1/submit", { cookie: c, body: { answers: [0, 0, 0, 0, 0], passed: true, score: 5 } }), params({ moduleId: "mod_c3o_1" })));
    expect(forged.status).toBe(400);
    const answers = (await col("quizzes").findOne({ moduleId: "mod_c3o_1" }))!.questions.map((q) => q.correctIndex);
    const sub = await read(await submitPOST(req("POST", "/api/v1/me/quizzes/mod_c3o_1/submit", { cookie: c, body: { answers } }), params({ moduleId: "mod_c3o_1" })));
    expect(sub.status).toBe(200);
    expect(sub.body.data.attempt.passed).toBe(true);
  });

  test("strict input and size limits: unknown fields, a huge body and a non-web link are refused", async () => {
    const c = await cookie("acc_stu_01");
    const lesson = (await col("lessons").findOne({ moduleId: "mod_c3o_1", practicalPrompt: { $exists: true, $ne: "" } }))!;
    const extra = await read(await progressPUT(req("PUT", `/api/v1/me/progress/${lesson._id}`, { cookie: c, body: { watchedPercent: 50, completedAt: "2020-01-01" } }), params({ lessonId: lesson._id })));
    expect(extra.status).toBe(400);
    const big = "x".repeat(3_600_000);
    const huge = await read(await practicalPOST(req("POST", `/api/v1/me/practicals/${lesson._id}`, { cookie: c, raw: JSON.stringify({ projectUrl: "", notes: "", files: [{ name: "a", url: big }] }) }), params({ lessonId: lesson._id })));
    expect(huge.status).toBe(413);
    const js = await read(await practicalPOST(req("POST", `/api/v1/me/practicals/${lesson._id}`, { cookie: c, body: { projectUrl: "javascript:alert(1)", notes: "" } }), params({ lessonId: lesson._id })));
    expect(js.status).toBe(400);
    const rename = await read(await profilePATCH(req("PATCH", "/api/v1/me/profile", { cookie: c, body: { name: "Someone else", rollNo: "FETA-1" } }), params({})));
    expect(rename.status).toBe(400);
  });

  test("notification reads work for staff too; the snapshot is for students", async () => {
    const admin = await read(await readPOST(req("POST", "/api/v1/me/notifications/read", { cookie: await cookie("acc_front_desk"), body: { ids: ["alert_1"] } }), params({})));
    expect(admin.status).toBe(200);
    const snap = await read(await learningGET(req("GET", "/api/v1/me/learning", { cookie: await cookie("acc_stu_01") }), params({})));
    expect(snap.status).toBe(200);
    expect(JSON.stringify(snap.body)).not.toMatch(/"answers"|correctIndex/);
  });

  test("with the flag off every learning route answers 503", async () => {
    delete process.env.NEXT_PUBLIC_API_LEARNING;
    resetEnvCache();
    try {
      const res = await read(await learningGET(req("GET", "/api/v1/me/learning", { cookie: await cookie("acc_stu_01") }), params({})));
      expect(res.status).toBe(503);
    } finally {
      process.env.NEXT_PUBLIC_API_LEARNING = "true";
      resetEnvCache();
    }
  });
});
