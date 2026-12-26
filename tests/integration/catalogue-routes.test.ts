import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { GET as catalogueGET } from "@/app/api/v1/catalogue/route";
import { GET as adminCatalogueGET } from "@/app/api/v1/admin/catalogue/route";
import { GET as coursesGET, POST as coursesPOST } from "@/app/api/v1/courses/route";
import { DELETE as courseDELETE, GET as courseGET, PATCH as coursePATCH } from "@/app/api/v1/courses/[id]/route";
import { DELETE as categoryDELETE } from "@/app/api/v1/categories/[id]/route";
import { GET as verifyGET } from "@/app/api/v1/certificates/verify/[code]/route";
import { GET as fileGET } from "@/app/api/v1/files/[uploadId]/route";
import { POST as presignPOST } from "@/app/api/v1/uploads/presign/route";
import { PUT as landingPUT } from "@/app/api/v1/website/landing/route";
import { GET as websiteGET } from "@/app/api/v1/website/route";
import { claimsForUser } from "@/server/auth/claims";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { setR2ForTests } from "@/server/integrations/r2";
import { setupTestDatabase } from "./db";

/** The M2 routes end to end: real session cookies, the handler's checks, then the services. */
const testDb = setupTestDatabase("catalogue_routes", { apiAuth: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";

beforeAll(async () => {
  await seedDatabase(testDb());
  setR2ForTests({
    presignPut: async (key) => `https://r2.test/${key}?put`,
    presignGet: async (key) => `https://r2.test/${key}?get`,
    head: async () => null,
    put: async () => {},
    firstBytes: async () => null,
    remove: async () => {},
  });
}, 120_000);
afterAll(() => setR2ForTests(undefined));

async function cookie(userId: string, opts: { verified?: boolean } = {}) {
  const claims = claimsForUser((await findUserById(userId))!);
  if (opts.verified) {
    await col("sessionGrants").insertOne({ _id: `second_step:${claims.sessionId}`, kind: "second_step", userId, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) } as never);
  }
  return `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
}

function req(method: string, path: string, opts: { cookie?: string; body?: unknown; origin?: string; ip?: string } = {}) {
  const headers: Record<string, string> = { origin: opts.origin ?? ORIGIN };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip) headers["x-real-ip"] = opts.ip;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
}
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });
const read = async (res: Response) => ({ status: res.status, body: res.status === 302 ? null : await res.json(), headers: res.headers });

const course = {
  title: "Route Test Course",
  subtitle: "Made through the API.",
  categoryId: "cat_amazon",
  format: "recorded",
  progressionMode: "flexible",
  duration: "1 week",
  level: "Beginner",
  price: 1000,
  offerPrice: 900,
  thumbnailGradient: "",
  badgeText: "",
  published: true,
  highlights: [],
  methodologySplit: { theory: 100, practical: 0, live: 0 },
};

describe("public reads", () => {
  test("catalogue, courses and website are CDN-cacheable and need no sign-in", async () => {
    for (const res of [await catalogueGET(req("GET", "/api/v1/catalogue")), await coursesGET(req("GET", "/api/v1/courses?format=recorded")), await websiteGET(req("GET", "/api/v1/website"))]) {
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toMatch(/public, s-maxage=60/);
    }
  });

  test("a bad query value is refused; an unknown course is 404", async () => {
    expect((await read(await coursesGET(req("GET", "/api/v1/courses?format=bogus")))).status).toBe(400);
    expect((await read(await coursesGET(req("GET", "/api/v1/courses?evil=1")))).status).toBe(400);
    expect((await read(await courseGET(req("GET", "/api/v1/courses/nope"), params({ id: "nope" })))).status).toBe(404);
    expect((await read(await courseGET(req("GET", "/api/v1/courses/x"), params({ id: "../../x" })))).status).toBe(404);
  });

  test("the staff catalogue is private and needs a staff sign-in", async () => {
    expect((await read(await adminCatalogueGET(req("GET", "/api/v1/admin/catalogue")))).status).toBe(401);
    expect((await read(await adminCatalogueGET(req("GET", "/api/v1/admin/catalogue", { cookie: await cookie("acc_stu_01") })))).status).toBe(403);
    const res = await adminCatalogueGET(req("GET", "/api/v1/admin/catalogue", { cookie: await cookie("acc_front_desk") }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toMatch(/private/);
  });
});

describe("catalogue writes", () => {
  test("signed out 401, student 403, admin without the emailed code 403, verified admin 201", async () => {
    expect((await read(await coursesPOST(req("POST", "/api/v1/courses", { body: course })))).status).toBe(401);
    expect((await read(await coursesPOST(req("POST", "/api/v1/courses", { body: course, cookie: await cookie("acc_stu_01") })))).status).toBe(403);
    expect((await read(await coursesPOST(req("POST", "/api/v1/courses", { body: course, cookie: await cookie("acc_front_desk") })))).status).toBe(403);
    const pending = await read(await coursesPOST(req("POST", "/api/v1/courses", { body: course, cookie: await cookie("acc_admin") })));
    expect(pending).toMatchObject({ status: 403, body: { error: { code: "second_step_required" } } });
    const created = await read(await coursesPOST(req("POST", "/api/v1/courses", { body: course, cookie: await cookie("acc_admin", { verified: true }) })));
    expect(created).toMatchObject({ status: 201, body: { ok: true, data: { title: "Route Test Course" } } });
  });

  test("unknown fields and another site's request are refused; a patch can't set the id", async () => {
    const admin = await cookie("acc_admin", { verified: true });
    expect((await read(await coursesPOST(req("POST", "/api/v1/courses", { body: { ...course, _id: "mine" }, cookie: admin })))).status).toBe(400);
    expect((await read(await coursesPOST(req("POST", "/api/v1/courses", { body: course, cookie: admin, origin: "https://evil.example" })))).status).toBe(403);
    const patched = await read(await coursePATCH(req("PATCH", "/api/v1/courses/course_01_launchpad", { body: { slug: "hijack" }, cookie: admin }), params({ id: "course_01_launchpad" })));
    expect(patched.status).toBe(400);
  });

  test("delete answers 409 for a course with payments; category delete takes reassignToId from the query when courses use it", async () => {
    const admin = await cookie("acc_admin", { verified: true });
    expect((await read(await courseDELETE(req("DELETE", "/api/v1/courses/course_01_launchpad", { cookie: admin }), params({ id: "course_01_launchpad" })))).status).toBe(409);
    // Courses use cat_amazon: without a target it is refused, then the query moves them.
    expect((await read(await categoryDELETE(req("DELETE", "/api/v1/categories/cat_amazon", { cookie: admin }), params({ id: "cat_amazon" })))).status).toBe(400);
    const moved = await categoryDELETE(req("DELETE", "/api/v1/categories/cat_amazon?reassignToId=cat_design", { cookie: admin }), params({ id: "cat_amazon" }));
    expect((await read(moved)).status).toBe(200);
    expect(await col("courses").countDocuments({ categoryId: "cat_amazon" })).toBe(0);
  });

  test("website edits need website.manage", async () => {
    expect((await read(await landingPUT(req("PUT", "/api/v1/website/landing", { body: { footerNote: "x" }, cookie: await cookie("acc_front_desk") })))).status).toBe(403);
    expect((await read(await landingPUT(req("PUT", "/api/v1/website/landing", { body: { footerNote: "x" }, cookie: await cookie("acc_admin", { verified: true }) })))).status).toBe(200);
  });
});

describe("certificate check and files", () => {
  test("verify answers without a sign-in and is rate limited per network", async () => {
    const ok = await verifyGET(req("GET", "/api/v1/certificates/verify/7KQ-29D", { ip: "198.51.100.40" }), params({ code: "7KQ-29D" }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    let last = 200;
    for (let i = 0; i < 31; i++) last = (await verifyGET(req("GET", "/api/v1/certificates/verify/AAA-AAA", { ip: "198.51.100.41" }), params({ code: "AAA-AAA" }))).status;
    expect(last).toBe(429);
  });

  test("files: 404 for unknown ids, 302 to a short R2 link for a public thumbnail", async () => {
    expect((await read(await fileGET(req("GET", "/api/v1/files/000000000000000000000000"), params({ uploadId: "000000000000000000000000" })))).status).toBe(404);
    await col("uploads").insertOne({ _id: "aaaaaaaaaaaaaaaaaaaaaaaa", key: "thumbnail/2026/a.png", purpose: "thumbnail", ownerType: "course", contentType: "image/png", size: 1, status: "complete", uploadedBy: "acc_admin", createdAt: new Date() });
    const res = await fileGET(req("GET", "/api/v1/files/aaaaaaaaaaaaaaaaaaaaaaaa"), params({ uploadId: "aaaaaaaaaaaaaaaaaaaaaaaa" }));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://r2.test/thumbnail/2026/a.png?get");
  });

  test("presign needs a sign-in and is limited to 30 an hour per user", async () => {
    expect((await read(await presignPOST(req("POST", "/api/v1/uploads/presign", { body: { purpose: "thumbnail", fileName: "a", contentType: "image/png", size: 10 } })))).status).toBe(401);
    const admin = await cookie("acc_admin", { verified: true });
    let last = 200;
    for (let i = 0; i < 31; i++) {
      last = (await presignPOST(req("POST", "/api/v1/uploads/presign", { body: { purpose: "thumbnail", fileName: "a", contentType: "image/png", size: 10 }, cookie: admin }))).status;
    }
    expect(last).toBe(429);
  });
});
