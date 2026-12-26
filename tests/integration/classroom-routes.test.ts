import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { POST as graphqlPOST } from "@/app/api/graphql/route";
import { GET as adminClassroomGET } from "@/app/api/v1/admin/classroom/route";
import { GET as meClassroomGET } from "@/app/api/v1/me/classroom/route";
import { PUT as attendancePUT } from "@/app/api/v1/batches/[batchId]/attendance/[date]/[studentId]/route";
import { POST as livePOST } from "@/app/api/v1/live-sessions/route";
import { POST as joinPOST } from "@/app/api/v1/me/live/[id]/join/route";
import { POST as certPOST } from "@/app/api/v1/certificates/route";
import { GET as cronFinalizeGET } from "@/app/api/cron/live-finalize/route";
import { GET as cronRemindGET } from "@/app/api/cron/live-reminders/route";
import { BATCH } from "@/lib/graphql/documents";
import { claimsForUser } from "@/server/auth/claims";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { resetEnvCache } from "@/server/env";
import { resetGraphqlServer } from "@/server/graphql/yoga";
import { setupTestDatabase } from "./db";

/** The M5 routes over HTTP (11-vapt.md §3): roles, batch scope, origin, strict input, the flag, cron secret, GraphQL `batch`. */
const testDb = setupTestDatabase("classroom_routes", { apiClassroom: true, apiGraphql: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";

beforeAll(async () => {
  await seedDatabase(testDb());
}, 120_000);

afterEach(() => {
  process.env.NEXT_PUBLIC_API_CLASSROOM = "true";
  resetEnvCache();
  resetGraphqlServer();
});

async function cookie(userId: string, opts: { verified?: boolean } = {}) {
  const claims = claimsForUser((await findUserById(userId))!);
  if (opts.verified) {
    await col("sessionGrants").insertOne({ _id: `second_step:${claims.sessionId}`, kind: "second_step", userId, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) } as never);
  }
  return `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
}
function req(method: string, path: string, opts: { cookie?: string; body?: unknown; origin?: string; auth?: string } = {}) {
  const headers: Record<string, string> = { origin: opts.origin ?? ORIGIN };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.auth) headers.authorization = opts.auth;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
}
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });
/** Success bodies come as `{ ok: true, data }`; `body` is the data. */
const read = async (res: Response) => {
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json?.data ?? json };
};
const mark = (c: string | undefined, batchId: string, studentId: string, body: unknown = { status: "present" }, origin?: string) =>
  attendancePUT(req("PUT", `/api/v1/batches/${batchId}/attendance/2026-12-10/${studentId}`, { cookie: c, body, origin }), params({ batchId, date: "2026-12-10", studentId }));

describe("attendance over HTTP", () => {
  test("visitor 401, student 403, another trainer's batch 404, own batch 200", async () => {
    expect((await mark(undefined, "batch_feta_01", "stu_01")).status).toBe(401);
    expect((await mark(await cookie("acc_stu_01"), "batch_feta_01", "stu_01")).status).toBe(403);
    expect((await mark(await cookie("acc_fac_03"), "batch_feta_01", "stu_01")).status).toBe(404);
    const ok = await read(await mark(await cookie("acc_fac_01"), "batch_feta_01", "stu_01"));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: "present", studentId: "stu_01" });
  });

  test("another site, unknown fields, a malformed date and an admin without the emailed code are refused", async () => {
    const t = await cookie("acc_fac_01");
    expect((await mark(t, "batch_feta_01", "stu_01", { status: "present" }, "https://evil.example")).status).toBe(403);
    expect((await mark(t, "batch_feta_01", "stu_01", { status: "present", source: "auto_live" })).status).toBe(400);
    expect((await mark(t, "batch_feta_01", "stu_01", { status: "excused" })).status).toBe(400);
    const badDate = await attendancePUT(req("PUT", "/api/v1/batches/batch_feta_01/attendance/10-12-2026/stu_01", { cookie: t, body: { status: "present" } }), params({ batchId: "batch_feta_01", date: "10-12-2026", studentId: "stu_01" }));
    expect(badDate.status).toBe(404); // a malformed path segment is "not found", like a bad id
    expect((await mark(await cookie("acc_admin"), "batch_feta_01", "stu_01")).status).toBe(403);
    expect((await mark(await cookie("acc_admin", { verified: true }), "batch_feta_01", "stu_01")).status).toBe(200);
  });

  test("with the classroom flag off the routes answer 503", async () => {
    process.env.NEXT_PUBLIC_API_CLASSROOM = "false";
    resetEnvCache();
    expect((await mark(await cookie("acc_fac_01"), "batch_feta_01", "stu_01")).status).toBe(503);
  });
});

describe("live classes and certificates over HTTP", () => {
  test("a trainer can't schedule for another batch; a javascript: link is refused", async () => {
    const body = { courseId: "course_02_professional_live", batchId: "batch_feta_live_01", title: "Day", startAt: new Date(Date.now() + 3600_000).toISOString(), endAt: new Date(Date.now() + 7200_000).toISOString(), joinUrl: "https://meet.example/x" };
    expect((await livePOST(req("POST", "/api/v1/live-sessions", { cookie: await cookie("acc_fac_01"), body }))).status).toBe(404);
    expect((await livePOST(req("POST", "/api/v1/live-sessions", { cookie: await cookie("acc_fac_05"), body: { ...body, joinUrl: "javascript:alert(1)" } }))).status).toBe(400);
    const made = await read(await livePOST(req("POST", "/api/v1/live-sessions", { cookie: await cookie("acc_fac_05"), body })));
    expect(made.status).toBe(201);
    // Another batch's student can't join; the class hasn't opened for its own student either.
    const id = made.body._id as string;
    expect((await joinPOST(req("POST", `/api/v1/me/live/${id}/join`, { cookie: await cookie("acc_stu_01"), body: {} }), params({ id }))).status).toBe(403);
    expect((await joinPOST(req("POST", `/api/v1/me/live/${id}/join`, { cookie: await cookie("acc_stu_09"), body: {} }), params({ id }))).status).toBe(400);
  });

  test("certificates: front desk and trainers are refused; the student copy hides class links", async () => {
    const body = { studentId: "stu_01", courseId: "course_03_expert" };
    expect((await certPOST(req("POST", "/api/v1/certificates", { cookie: await cookie("acc_front_desk"), body }))).status).toBe(403);
    expect((await certPOST(req("POST", "/api/v1/certificates", { cookie: await cookie("acc_fac_01"), body }))).status).toBe(403);
    const mine = await read(await meClassroomGET(req("GET", "/api/v1/me/classroom", { cookie: await cookie("acc_stu_09") })));
    expect(mine.status).toBe(200);
    expect((mine.body.liveSessions as { joinUrl: string }[]).every((l) => l.joinUrl === "")).toBe(true);
    expect((await meClassroomGET(req("GET", "/api/v1/me/classroom", { cookie: await cookie("acc_fac_01") }))).status).toBe(403);
  });

  test("the staff classroom copy: trainers get their batches, students are refused", async () => {
    const t = await read(await adminClassroomGET(req("GET", "/api/v1/admin/classroom", { cookie: await cookie("acc_fac_01") })));
    expect(t.status).toBe(200);
    expect((t.body.batches as { _id: string }[]).map((b) => b._id).sort()).toEqual(["batch_feta_00", "batch_feta_01"]);
    expect((await adminClassroomGET(req("GET", "/api/v1/admin/classroom", { cookie: await cookie("acc_stu_01") }))).status).toBe(403);
  });
});

describe("cron and GraphQL", () => {
  test("cron routes need the secret", async () => {
    expect((await cronFinalizeGET(req("GET", "/api/cron/live-finalize"))).status).toBe(401);
    expect((await cronRemindGET(req("GET", "/api/cron/live-reminders", { auth: "Bearer wrong" }))).status).toBe(401);
    expect((await cronFinalizeGET(req("GET", "/api/cron/live-finalize", { auth: "Bearer test-cron-secret-0123456789" }))).status).toBe(200);
  });

  async function batchQuery(user: string, id: string) {
    const res = await graphqlPOST(
      new NextRequest(`${ORIGIN}/api/graphql`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", accept: "application/json", cookie: await cookie(user) },
        body: JSON.stringify({ variables: { id, from: "2026-12-01", to: "2026-12-20" }, extensions: { persistedQuery: { version: 1, sha256Hash: BATCH.hash } } }),
      })
    );
    return (await res.json()) as { data?: { batch?: { students: { _id: string }[] } | null }; errors?: { extensions?: { code?: string } }[] };
  }

  test("`batch`: own batch for a trainer, not found for another's, forbidden for a student", async () => {
    const own = await batchQuery("acc_fac_01", "batch_feta_01");
    expect(own.errors).toBeUndefined();
    expect(own.data!.batch!.students.map((s) => s._id)).toEqual(expect.arrayContaining(["stu_01"]));
    const other = await batchQuery("acc_fac_01", "batch_feta_02");
    expect(other.data?.batch ?? null).toBeNull();
    expect(other.errors?.[0]?.extensions?.code).toBe("not_found");
    const student = await batchQuery("acc_stu_01", "batch_feta_01");
    expect(student.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});
