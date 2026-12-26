import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { POST as graphqlPOST } from "@/app/api/graphql/route";
import { GET as officeGET } from "@/app/api/v1/admin/office/route";
import { POST as enquiryPOST } from "@/app/api/v1/enquiries/route";
import { GET as myExportGET } from "@/app/api/v1/me/export/route";
import { GET as myPrivacyGET, POST as myPrivacyPOST } from "@/app/api/v1/me/privacy-requests/route";
import { GET as privacyExportGET } from "@/app/api/v1/privacy-requests/[id]/export/route";
import { PUT as academyPUT } from "@/app/api/v1/settings/academy/route";
import { POST as staffPOST } from "@/app/api/v1/staff/route";
import { DELETE as studentDELETE, PATCH as studentPATCH } from "@/app/api/v1/students/[id]/route";
import { DASHBOARD, STUDENT_360, type PersistedDocument } from "@/lib/graphql/documents";
import { claimsForUser } from "@/server/auth/claims";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { resetEnvCache } from "@/server/env";
import { resetGraphqlServer } from "@/server/graphql/yoga";
import { setupTestDatabase } from "./db";

/** The M6 routes over HTTP (11-vapt.md §3): roles, strict input, privacy owner checks, the flag, the public form, GraphQL. */
const testDb = setupTestDatabase("office_routes", { apiAdmin: true, apiGraphql: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";

beforeAll(async () => {
  await seedDatabase(testDb());
}, 120_000);

afterEach(() => {
  process.env.NEXT_PUBLIC_API_ADMIN = "true";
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
function req(method: string, path: string, opts: { cookie?: string; body?: unknown; origin?: string; ip?: string } = {}) {
  const headers: Record<string, string> = { origin: opts.origin ?? ORIGIN };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip) headers["x-real-ip"] = opts.ip;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
}
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });
const read = async (res: Response) => {
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json?.data ?? json };
};
const patchStudent = (c: string | undefined, id: string, body: unknown, origin?: string) =>
  studentPATCH(req("PATCH", `/api/v1/students/${id}`, { cookie: c, body, origin }), params({ id }));

describe("students over HTTP", () => {
  test("visitor 401, student and trainer 403, front desk 200; unknown fields and another site refused", async () => {
    expect((await patchStudent(undefined, "stu_02", { city: "Pune" })).status).toBe(401);
    expect((await patchStudent(await cookie("acc_stu_02"), "stu_02", { city: "Pune" })).status).toBe(403);
    expect((await patchStudent(await cookie("acc_fac_01"), "stu_02", { city: "Pune" })).status).toBe(403);
    const desk = await cookie("acc_front_desk");
    expect((await patchStudent(desk, "stu_02", { rollNo: "FETA-9999" })).status).toBe(400);
    expect((await patchStudent(desk, "stu_02", { city: "Pune" }, "https://evil.example")).status).toBe(403);
    const ok = await read(await patchStudent(desk, "stu_02", { city: "Pune" }));
    expect(ok).toMatchObject({ status: 200, body: { city: "Pune" } });
    expect(ok.body).not.toHaveProperty("adminNotes.0.by");
  });

  test("delete is admin only and needs the admin's emailed code", async () => {
    const del = (c: string) => studentDELETE(req("DELETE", "/api/v1/students/stu_07", { cookie: c }), params({ id: "stu_07" }));
    expect((await del(await cookie("acc_front_desk"))).status).toBe(403);
    expect((await del(await cookie("acc_admin"))).status).toBe(403);
    expect((await del(await cookie("acc_admin", { verified: true }))).status).toBe(200);
    expect(await col("students").findOne({ _id: "stu_07" })).toBeNull();
  });

  test("with the admin flag off the routes answer 503", async () => {
    process.env.NEXT_PUBLIC_API_ADMIN = "false";
    resetEnvCache();
    expect((await patchStudent(await cookie("acc_front_desk"), "stu_02", { city: "Pune" })).status).toBe(503);
  });
});

describe("admin-only routes refuse the front desk", () => {
  test("staff logins and settings", async () => {
    const desk = await cookie("acc_front_desk");
    const staff = { role: "front_desk", name: "X", email: "x@learnatfeta.com", phone: "9876500021", password: "Strong-pass-2026!" };
    expect((await staffPOST(req("POST", "/api/v1/staff", { cookie: desk, body: staff }))).status).toBe(403);
    expect((await academyPUT(req("PUT", "/api/v1/settings/academy", { cookie: desk, body: { helpline: "1" } }))).status).toBe(403);
    expect((await privacyExportGET(req("GET", "/api/v1/privacy-requests/stu_03/export", { cookie: desk }), params({ id: "stu_03" }))).status).toBe(403);
    const admin = await cookie("acc_admin", { verified: true });
    expect((await staffPOST(req("POST", "/api/v1/staff", { cookie: admin, body: { ...staff, tokenVersion: 0 } }))).status).toBe(400);
    const made = await read(await staffPOST(req("POST", "/api/v1/staff", { cookie: admin, body: staff })));
    expect(made.status).toBe(201);
    expect(JSON.stringify(made.body)).not.toContain("scrypt");
  });

  test("the office copy: staff get what their role allows; a student only their own login", async () => {
    const desk = await read(await officeGET(req("GET", "/api/v1/admin/office", { cookie: await cookie("acc_front_desk") })));
    expect(desk.status).toBe(200);
    expect(desk.body.enquiries).toBeDefined();
    expect(desk.body.outbox).toBeUndefined();
    expect(desk.body.privacyRequests).toBeUndefined();
    expect(JSON.stringify(desk.body)).not.toMatch(/passwordHash|tokenVersion|googleSub/);
    expect((await officeGET(req("GET", "/api/v1/admin/office"))).status).toBe(401);
  });
});

describe("privacy over HTTP", () => {
  test("a student downloads only their own data and files a request; staff can't use the student routes", async () => {
    const s = await cookie("acc_stu_03");
    const mine = await read(await myExportGET(req("GET", "/api/v1/me/export", { cookie: s })));
    expect(mine.status).toBe(200);
    expect(JSON.stringify(mine.body)).toContain("stu_03");
    expect(JSON.stringify(mine.body)).not.toContain("stu_01\"");
    expect((await myExportGET(req("GET", "/api/v1/me/export", { cookie: await cookie("acc_front_desk") }))).status).toBe(403);
    expect((await myPrivacyPOST(req("POST", "/api/v1/me/privacy-requests", { cookie: s, body: { type: "deletion", studentId: "stu_01" } }))).status).toBe(400);
    expect((await myPrivacyPOST(req("POST", "/api/v1/me/privacy-requests", { cookie: s, body: { type: "deletion" } }))).status).toBe(201);
    const list = await read(await myPrivacyGET(req("GET", "/api/v1/me/privacy-requests", { cookie: s })));
    expect((list.body.privacyRequests as { studentId: string }[]).every((r) => r.studentId === "stu_03")).toBe(true);
  });
});

describe("the public enquiry form", () => {
  test("anyone may send it; the sixth in an hour from one address is refused; unknown fields are refused", async () => {
    const body = { name: "Visitor", phone: "9876512399", message: "Batch timings?" };
    expect((await enquiryPOST(req("POST", "/api/v1/enquiries", { body: { ...body, status: "converted" }, ip: "203.0.113.9" }))).status).toBe(400);
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await enquiryPOST(req("POST", "/api/v1/enquiries", { body, ip: "203.0.113.7" }))).status);
    expect(codes.slice(0, 5).every((c) => c === 201)).toBe(true);
    expect(codes[5]).toBe(429);
    expect((await enquiryPOST(req("POST", "/api/v1/enquiries", { body, ip: "203.0.113.8" }))).status).toBe(201);
  });
});

describe("GraphQL dashboard and Student 360", () => {
  async function query(user: string, doc: PersistedDocument, variables: Record<string, unknown> = {}) {
    const res = await graphqlPOST(
      new NextRequest(`${ORIGIN}/api/graphql`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", accept: "application/json", cookie: await cookie(user) },
        body: JSON.stringify({ variables, extensions: { persistedQuery: { version: 1, sha256Hash: doc.hash } } }),
      })
    );
    return (await res.json()) as { data?: Record<string, Record<string, unknown> | null>; errors?: { extensions?: { code?: string } }[] };
  }

  test("dashboard: a trainer gets no money; a student is refused", async () => {
    const t = await query("acc_fac_01", DASHBOARD);
    expect(t.errors).toBeUndefined();
    expect(t.data?.dashboard).toMatchObject({ collectedThisMonth: null, newEnquiries: null });
    const s = await query("acc_stu_01", DASHBOARD);
    expect(s.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  test("Student 360: own student for a trainer, not found for another trainer's", async () => {
    const own = await query("acc_fac_01", STUDENT_360, { id: "stu_01" });
    expect(own.errors).toBeUndefined();
    expect(own.data?.student).toMatchObject({ student: { _id: "stu_01" } });
    const other = await query("acc_fac_03", STUDENT_360, { id: "stu_01" });
    expect(other.data?.student ?? null).toBeNull();
    expect(other.errors?.[0]?.extensions?.code).toBe("not_found");
  });
});
