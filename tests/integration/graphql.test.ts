import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { printSchema } from "graphql";
import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { GET, POST } from "@/app/api/graphql/route";
import { ME, MY_COURSE, MY_FEES, type PersistedDocument } from "@/lib/graphql/documents";
import { claimsForUser } from "@/server/auth/claims";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { resetEnvCache } from "@/server/env";
import { schema } from "@/server/graphql/schema";
import { resetGraphqlServer } from "@/server/graphql/yoga";
import { feeState } from "@/server/services/payments";
import { setupTestDatabase } from "./db";

/** GraphQL end to end (05-graphql-api.md, 11-vapt.md §3): scopes, no answers, limits, persisted-only, rate limit. */
const testDb = setupTestDatabase("graphql", { apiGraphql: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";
const COURSE = "course_03_expert_online";

beforeAll(async () => {
  await seedDatabase(testDb());
  for (const k of ["lessonProgress", "quizAttempts", "submissions", "moduleOverrides"] as const) await col(k).deleteMany({ studentId: "stu_01" });
}, 120_000);

afterEach(() => {
  delete process.env.VERCEL_ENV;
  delete process.env.GRAPHQL_PERSISTED_ONLY;
  process.env.NEXT_PUBLIC_API_GRAPHQL = "true";
  resetEnvCache();
  resetGraphqlServer();
});

const cookies = new Map<string, string>();
async function cookie(userId: string) {
  if (!cookies.has(userId)) {
    const claims = claimsForUser((await findUserById(userId))!);
    cookies.set(userId, `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`);
  }
  return cookies.get(userId)!;
}

interface Gql {
  status: number;
  data?: Record<string, unknown> | null;
  errors?: { message: string; extensions?: { code?: string } }[];
  text: string;
  headers: Headers;
}

async function gql(body: unknown, opts: { user?: string; origin?: string; raw?: string } = {}): Promise<Gql> {
  const headers: Record<string, string> = { origin: opts.origin ?? ORIGIN, "content-type": "application/json", accept: "application/json" };
  if (opts.user) headers.cookie = await cookie(opts.user);
  const res = await POST(new NextRequest(`${ORIGIN}/api/graphql`, { method: "POST", headers, body: opts.raw ?? JSON.stringify(body) }));
  const text = await res.text();
  let parsed: Partial<Gql> = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, data: parsed.data, errors: parsed.errors, text, headers: res.headers };
}

const persisted = (doc: PersistedDocument, variables?: Record<string, unknown>) => ({
  ...(variables ? { variables } : {}),
  extensions: { persistedQuery: { version: 1, sha256Hash: doc.hash } },
});

describe("who may ask", () => {
  test("a visitor is refused; a trainer gets a forbidden error and no data", async () => {
    expect((await gql(persisted(MY_FEES))).status).toBe(401);
    const trainer = await gql(persisted(MY_FEES), { user: "acc_fac_01" });
    expect(trainer.data ?? null).toBeNull();
    expect(trainer.errors?.[0].extensions?.code).toBe("forbidden");
  });

  test("a POST from another site is refused before anything runs", async () => {
    const res = await gql(persisted(MY_FEES), { user: "acc_stu_01", origin: "https://evil.example" });
    expect(res.status).toBe(403);
  });

  test("with the flag off the endpoint answers 503", async () => {
    delete process.env.NEXT_PUBLIC_API_GRAPHQL;
    resetEnvCache();
    expect((await gql(persisted(MY_FEES), { user: "acc_stu_01" })).status).toBe(503);
  });
});

describe("student queries", () => {
  test("myFees: the student's own sums, as feeState works them out, with no gateway ids", async () => {
    const res = await gql(persisted(MY_FEES), { user: "acc_stu_01" });
    expect(res.errors).toBeUndefined();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const fees = res.data!.myFees as { due: number; paid: number; courses: { courseId: string; due: number; paid: number; course: { title: string } }[]; payments: { studentId: string }[] };
    const enrolled = await col("enrollments").find({ studentId: "stu_01" }).toArray();
    expect(fees.courses.map((c) => c.courseId).sort()).toEqual(enrolled.map((e) => e.courseId).sort());
    for (const c of fees.courses) {
      const s = await feeState("stu_01", c.courseId);
      expect({ due: c.due, paid: c.paid }).toEqual({ due: s.due, paid: s.paid });
      expect(c.course.title).toBeTruthy();
    }
    expect(fees.payments.length).toBe(await col("fees").countDocuments({ studentId: "stu_01" }));
    expect(fees.payments.every((p) => p.studentId === "stu_01")).toBe(true);
    expect(res.text).not.toMatch(/razorpay|failureReason|couponCode/i);
  });

  test("myCourse: unlock and quiz state from the shared rules; never a question or an answer", async () => {
    const res = await gql(persisted(MY_COURSE, { courseId: COURSE }), { user: "acc_stu_01" });
    expect(res.errors).toBeUndefined();
    const course = res.data!.myCourse as { modules: { module: { _id: string }; access: { unlocked: boolean; reason: string }; quiz: { allowed: boolean; questionCount: number } | null }[]; progressPercent: number };
    const m1 = course.modules.find((m) => m.module._id === "mod_c3o_1")!;
    const m2 = course.modules.find((m) => m.module._id === "mod_c3o_2")!;
    expect(m1.access.unlocked).toBe(true);
    expect(m2.access.unlocked).toBe(false);
    expect(m2.access.reason).toBeTruthy();
    expect(m1.quiz?.allowed).toBe(false); // lessons not done yet
    expect(m1.quiz?.questionCount).toBeGreaterThan(0);
    expect(course.progressPercent).toBe(0);
    expect(res.text).not.toMatch(/correctIndex|explanation|"options"|"questions"/);
  });

  test("myCourse: another student's course or a made-up id is refused, not leaked", async () => {
    const other = await col("enrollments").findOne({ studentId: { $ne: "stu_01" }, courseId: { $nin: (await col("enrollments").distinct("courseId", { studentId: "stu_01" })) } });
    const notMine = await gql(persisted(MY_COURSE, { courseId: other!.courseId }), { user: "acc_stu_01" });
    expect(notMine.data?.myCourse ?? null).toBeNull();
    expect(notMine.errors?.[0].extensions?.code).toBe("forbidden");
    const long = await gql(persisted(MY_COURSE, { courseId: "x".repeat(200) }), { user: "acc_stu_01" });
    expect(long.data?.myCourse ?? null).toBeNull();
  });

  test("me: the profile, courses with progress, fee totals and certificates", async () => {
    const res = await gql(persisted(ME), { user: "acc_stu_01" });
    expect(res.errors).toBeUndefined();
    const me = res.data!.me as { student: { _id: string }; enrollments: { courseId: string; course: { title: string } | null }[]; feeDue: number };
    expect(me.student._id).toBe("stu_01");
    expect(me.enrollments.length).toBe(await col("enrollments").countDocuments({ studentId: "stu_01" }));
    expect(me.enrollments.every((e) => e.course?.title)).toBe(true);
    const sums = await Promise.all(me.enrollments.map((e) => feeState("stu_01", e.courseId)));
    expect(me.feeDue).toBe(sums.reduce((t, s) => t + s.due, 0));
  });

  test("a student query takes no student id: asking for someone else's isn't possible", async () => {
    const res = await gql({ query: `{ myFees(studentId: "stu_02") { due } }` }, { user: "acc_stu_01" });
    expect(res.data ?? null).toBeNull();
    expect(res.errors?.length).toBeGreaterThan(0);
  });
});

describe("limits", () => {
  test("more than 10 aliases, more than 1,000 tokens and batched requests are refused", async () => {
    const aliases = Array.from({ length: 11 }, (_, i) => `a${i}: myFees { due }`).join(" ");
    const many = await gql({ query: `{ ${aliases} }` }, { user: "acc_stu_01" });
    expect(many.data ?? null).toBeNull();
    expect(many.errors?.length).toBeGreaterThan(0);

    const tokens = await gql({ query: `{ myFees { ${"due ".repeat(1001)} } }` }, { user: "acc_stu_01" });
    expect(tokens.data ?? null).toBeNull();

    const batch = await gql([persisted(MY_FEES), persisted(ME)], { user: "acc_stu_01" });
    expect(batch.status).toBeGreaterThanOrEqual(400);
    expect(batch.text).not.toMatch(/"totalCourseFee"/);
  });

  test("a body over 16 KB is refused", async () => {
    const res = await gql(null, { user: "acc_stu_01", raw: JSON.stringify({ query: `{ myFees { due } }`, variables: { x: "y".repeat(17_000) } }) });
    expect(res.status).toBe(413);
  });

  test("on a deployment: no introspection, and a deep query is refused", async () => {
    process.env.VERCEL_ENV = "preview";
    resetEnvCache();
    resetGraphqlServer();
    const intro = await gql({ query: `{ __schema { types { name } } }` }, { user: "acc_stu_01" });
    expect(intro.data ?? null).toBeNull();
    const deep = await gql({ query: `{ __type(name: "Me") { fields { type { ofType { ofType { ofType { ofType { name } } } } } } } }` }, { user: "acc_stu_01" });
    expect(deep.data ?? null).toBeNull();
    // The app's own queries still work there.
    expect((await gql(persisted(ME), { user: "acc_stu_01" })).errors).toBeUndefined();
  });

  test("persisted-only: query text is refused, an unknown hash is refused, the app's hash works", async () => {
    process.env.GRAPHQL_PERSISTED_ONLY = "true";
    resetEnvCache();
    resetGraphqlServer();
    const text = await gql({ query: MY_FEES.text }, { user: "acc_stu_01" });
    expect(text.data ?? null).toBeNull();
    expect(text.errors?.[0].message).toMatch(/Only the app's own queries/);
    const unknown = await gql({ extensions: { persistedQuery: { version: 1, sha256Hash: "0".repeat(64) } } }, { user: "acc_stu_01" });
    expect(unknown.data ?? null).toBeNull();
    const ok = await gql(persisted(MY_FEES), { user: "acc_stu_01" });
    expect(ok.errors).toBeUndefined();
    expect((ok.data!.myFees as { courses: unknown[] }).courses.length).toBeGreaterThan(0);
  });

  test("a persisted query works over GET too", async () => {
    const url = `${ORIGIN}/api/graphql?extensions=${encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: ME.hash } }))}`;
    const res = await GET(new NextRequest(url, { headers: { cookie: await cookie("acc_stu_01"), accept: "application/json" } }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { me: { student: { _id: string } } } }).data.me.student._id).toBe("stu_01");
  });

  test("120 operations a minute per user, then 429", async () => {
    let last = 0;
    for (let i = 0; i < 121; i++) last = (await gql(persisted(ME), { user: "acc_stu_03" })).status;
    expect(last).toBe(429);
    // Another student isn't affected.
    expect((await gql(persisted(ME), { user: "acc_stu_04" })).status).toBe(200);
  }, 60_000);
});

describe("schema file", () => {
  test("docs/backend/schema.graphql matches the code", () => {
    expect(readFileSync("docs/backend/schema.graphql", "utf8")).toBe(`${printSchema(schema)}\n`);
  });
});
