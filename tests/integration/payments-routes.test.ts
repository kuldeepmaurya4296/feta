import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { POST as registrationsPOST } from "@/app/api/v1/registrations/route";
import { POST as studentsPOST } from "@/app/api/v1/students/route";
import { GET as studentFileGET } from "@/app/api/v1/students/[id]/files/[which]/route";
import { POST as orderPOST } from "@/app/api/v1/payments/order/route";
import { POST as verifyPOST } from "@/app/api/v1/payments/verify/route";
import { POST as centrePOST } from "@/app/api/v1/payments/centre/route";
import { GET as paymentsGET } from "@/app/api/v1/payments/route";
import { POST as refundsPOST } from "@/app/api/v1/refunds/route";
import { POST as couponCheckPOST } from "@/app/api/v1/coupons/check/route";
import { GET as couponsGET } from "@/app/api/v1/coupons/route";
import { GET as peopleGET } from "@/app/api/v1/admin/people/route";
import { GET as meGET } from "@/app/api/v1/me/account/route";
import { POST as webhookPOST } from "@/app/api/webhooks/razorpay/route";
import { GET as cronOutboxGET } from "@/app/api/cron/outbox/route";
import { GET as cronReconcileGET } from "@/app/api/cron/reconcile/route";
import { claimsForUser } from "@/server/auth/claims";
import { issueCode } from "@/server/auth/otp";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { resetEnvCache } from "@/server/env";
import { FAKE_SECRET, fakeGatewayForTests, hmacHex, setGatewayForTests } from "@/server/integrations/razorpay";
import { registrationCodeKey } from "@/server/services/auth";
import { setupTestDatabase } from "./db";

/** The M3 routes end to end: session cookies, origin, permissions, Idempotency-Key, signatures. */
const testDb = setupTestDatabase("payments_routes", { apiPayments: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";
let fake: ReturnType<typeof fakeGatewayForTests>;

beforeAll(async () => {
  await seedDatabase(testDb());
  fake = fakeGatewayForTests();
  setGatewayForTests(fake.gateway);
}, 120_000);
afterAll(() => setGatewayForTests(undefined));

async function cookie(userId: string, opts: { verified?: boolean } = {}) {
  const claims = claimsForUser((await findUserById(userId))!);
  if (opts.verified) {
    await col("sessionGrants").insertOne({ _id: `second_step:${claims.sessionId}`, kind: "second_step", userId, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) } as never);
  }
  return `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
}

function req(method: string, path: string, opts: { cookie?: string; body?: unknown; origin?: string | null; ip?: string; headers?: Record<string, string>; raw?: string } = {}) {
  const headers: Record<string, string> = { ...(opts.origin === null ? {} : { origin: opts.origin ?? ORIGIN }), ...opts.headers };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip) headers["x-real-ip"] = opts.ip;
  if (opts.body !== undefined || opts.raw !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)) });
}
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });
const read = async (res: Response) => ({ status: res.status, body: await res.json().catch(() => null), headers: res.headers });

const consent = { acceptedAt: "2000-01-01T00:00:00Z", policyVersion: "2026-10", recordedBy: "self" };
const registration = (n: number) => ({
  name: `Route Visitor ${n}`,
  email: `route${n}@example.com`,
  phone: `97${String(11100000 + n).padStart(8, "0")}`,
  batchId: "batch_feta_03",
  courseId: "course_01_launchpad",
  totalFee: 14500,
  initialPayment: 0,
  paymentMode: "UPI",
  channel: "online",
  consent,
});

describe("Idempotency-Key", () => {
  test("a retry gets the first answer back; the same key with another body is refused", async () => {
    const body = registration(1);
    const code = await issueCode({ identifier: registrationCodeKey("email", body.email), purpose: "registration" });
    const send = (b: unknown, key = "reg-key-00000001") =>
      registrationsPOST(req("POST", "/api/v1/registrations", { body: b, ip: "198.51.100.20", headers: { "idempotency-key": key } }));
    const first = await read(await send({ ...body, contactCode: code }));
    expect(first.status).toBe(201);
    expect(first.body.data.signInToken).toMatch(/^[a-f0-9]{24}\./);
    const again = await read(await send({ ...body, contactCode: code }));
    expect(again.status).toBe(201);
    expect(again.headers.get("idempotent-replay")).toBe("true");
    expect(again.body.data.student._id).toBe(first.body.data.student._id);
    expect(await col("students").countDocuments({ email: body.email })).toBe(1);
    expect((await read(await send({ ...body, name: "Someone Else", contactCode: code }))).status).toBe(409);
    // No key: refused before anything runs.
    expect((await read(await registrationsPOST(req("POST", "/api/v1/registrations", { body: registration(2), ip: "198.51.100.21" })))).status).toBe(400);
  });

  test("website registration is limited per IP", async () => {
    let last = 0;
    for (let i = 0; i < 6; i++) {
      const res = await registrationsPOST(req("POST", "/api/v1/registrations", { body: { ...registration(10 + i), contactCode: "000000" }, ip: "198.51.100.99", headers: { "idempotency-key": `limit-key-${i}0000` } }));
      last = res.status;
    }
    expect(last).toBe(429);
  });
});

describe("who may call what", () => {
  test("visitors, students, trainers, front desk and admins each get only their part", async () => {
    const student = await cookie("acc_stu_03");
    const desk = await cookie("acc_front_desk");
    const admin = await cookie("acc_admin", { verified: true });
    const adminNoCode = await cookie("acc_admin");
    const centre = { studentId: "stu_05", courseId: "course_01_launchpad", amount: 100, mode: "Cash" };

    expect((await orderPOST(req("POST", "/api/v1/payments/order", { body: { kind: "purchase", courseId: "course_03_expert_online" } }))).status).toBe(401);
    expect((await orderPOST(req("POST", "/api/v1/payments/order", { cookie: desk, body: { kind: "purchase", courseId: "course_03_expert_online" } }))).status).toBe(403);
    expect((await centrePOST(req("POST", "/api/v1/payments/centre", { cookie: student, body: centre, headers: { "idempotency-key": "centre-key-0001" } }))).status).toBe(403);
    expect((await refundsPOST(req("POST", "/api/v1/refunds", { cookie: desk, body: { paymentId: "x", amount: 1, mode: "Cash", reason: "r" }, headers: { "idempotency-key": "refund-key-0001" } }))).status).toBe(403);
    expect((await paymentsGET(req("GET", "/api/v1/payments", { cookie: student }))).status).toBe(403);
    expect((await couponsGET(req("GET", "/api/v1/coupons", { cookie: desk }))).status).toBe(403);
    expect((await couponsGET(req("GET", "/api/v1/coupons", { cookie: adminNoCode }))).status).toBe(403);
    expect((await couponsGET(req("GET", "/api/v1/coupons", { cookie: admin }))).status).toBe(200);
    expect((await peopleGET(req("GET", "/api/v1/admin/people", { cookie: student }))).status).toBe(403);
    expect((await meGET(req("GET", "/api/v1/me/account", { cookie: desk }))).status).toBe(403);
    expect((await studentsPOST(req("POST", "/api/v1/students", { cookie: student, body: { ...registration(30), channel: "centre" }, headers: { "idempotency-key": "student-key-0001" } }))).status).toBe(403);

    const people = await read(await peopleGET(req("GET", "/api/v1/admin/people", { cookie: desk })));
    expect(people.status).toBe(200);
    expect(people.body.data.fees.length).toBeGreaterThan(0);
    expect(people.body.data.coupons).toBeUndefined();
    expect(people.headers.get("cache-control")).toBe("private, no-store");

    const me = await read(await meGET(req("GET", "/api/v1/me/account", { cookie: student })));
    expect(me.body.data.students.map((s: { _id: string }) => s._id)).toEqual(["stu_03"]);

    const paid = await read(await centrePOST(req("POST", "/api/v1/payments/centre", { cookie: desk, body: centre, headers: { "idempotency-key": "centre-key-0002" } })));
    expect(paid.status).toBe(201);
    // Writes from another site are refused before anything else.
    expect((await centrePOST(req("POST", "/api/v1/payments/centre", { cookie: desk, body: centre, origin: "https://evil.example", headers: { "idempotency-key": "centre-key-0003" } }))).status).toBe(403);
  });

  test("an inline ID proof is served only to its student and staff, as a file that can't run scripts", async () => {
    const desk = await cookie("acc_front_desk");
    const body = { ...registration(40), channel: "centre", idProof: { kind: "id_proof", idType: "pan", label: "PAN", fileName: "p.png", url: "data:image/png;base64,iVBORw0KGgo=" } };
    const made = await read(await studentsPOST(req("POST", "/api/v1/students", { cookie: desk, body, headers: { "idempotency-key": "student-key-0002" } })));
    expect(made.status).toBe(201);
    const s = made.body.data.student;
    const docId = s.documents[0]._id;
    const file = await studentFileGET(req("GET", `/api/v1/students/${s._id}/files/${docId}`, { cookie: desk }), params({ id: s._id, which: docId }));
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(file.headers.get("content-security-policy")).toContain("sandbox");
    const other = await cookie("acc_stu_02");
    expect((await studentFileGET(req("GET", `/api/v1/students/${s._id}/files/${docId}`, { cookie: other }), params({ id: s._id, which: docId }))).status).toBe(404);
    // The people list carries a link, not the file.
    const people = await read(await peopleGET(req("GET", "/api/v1/admin/people", { cookie: desk })));
    const listed = people.body.data.students.find((x: { _id: string }) => x._id === s._id);
    expect(listed.documents[0].url).toBe(`/api/v1/students/${s._id}/files/${docId}`);
  });
});

describe("checkout, webhook and cron", () => {
  test("order → verify through the routes; the coupon check tells only the discount", async () => {
    const student = await cookie("acc_stu_04");
    const check = await read(await couponCheckPOST(req("POST", "/api/v1/coupons/check", { body: { code: "feta20", courseId: "course_03_expert_online" }, ip: "198.51.100.30" })));
    expect(check.body).toEqual({ ok: true, data: { code: "FETA20", percent: 20 } });
    const o = await read(await orderPOST(req("POST", "/api/v1/payments/order", { cookie: student, body: { kind: "purchase", courseId: "course_03_expert_online", couponCode: "FETA20" } })));
    expect(o.status).toBe(200);
    expect(o.body.data.amountPaise).toBe(Math.round(12999 * 0.8) * 100);
    const v = await read(await verifyPOST(req("POST", "/api/v1/payments/verify", { cookie: student, body: { orderId: o.body.data.orderId, paymentId: o.body.data.fake.paymentId, signature: o.body.data.fake.signature } })));
    expect(v.status).toBe(200);
    expect(v.body.data.status).toBe("success");
  });

  test("the webhook needs Razorpay's signature on the exact body, and handles each event once", async () => {
    process.env.RAZORPAY_FAKE = "true";
    resetEnvCache();
    try {
      const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_unknown_000001", order_id: "order_unknown_00001", amount: 100, currency: "INR", status: "captured" } } } });
      const signed = hmacHex(FAKE_SECRET, raw);
      const send = (signature: string, body = raw, eventId = "evt_route_00000001") =>
        webhookPOST(req("POST", "/api/webhooks/razorpay", { raw: body, origin: null, headers: { "x-razorpay-signature": signature, "x-razorpay-event-id": eventId } }));
      expect((await send("0".repeat(64))).status).toBe(400);
      expect((await send(signed, raw.replace("100", "1")))).toHaveProperty("status", 400);
      const first = await read(await send(signed));
      expect(first.status).toBe(200);
      expect(first.body.data.duplicate).toBe(false);
      expect((await read(await send(signed))).body.data.duplicate).toBe(true);
    } finally {
      delete process.env.RAZORPAY_FAKE;
      resetEnvCache();
    }
  });

  test("cron jobs need the secret", async () => {
    expect((await cronOutboxGET(req("GET", "/api/cron/outbox"))).status).toBe(401);
    expect((await cronOutboxGET(req("GET", "/api/cron/outbox", { headers: { authorization: "Bearer wrong-secret-000000000" } }))).status).toBe(401);
    const ok = await read(await cronOutboxGET(req("GET", "/api/cron/outbox", { headers: { authorization: "Bearer test-cron-secret-0123456789" } })));
    expect(ok.status).toBe(200);
    const rec = await read(await cronReconcileGET(req("GET", "/api/cron/reconcile", { headers: { authorization: "Bearer test-cron-secret-0123456789" } })));
    expect(rec.status).toBe(200);
  });

  test("with the payments switch off, every M3 route says so", async () => {
    delete process.env.NEXT_PUBLIC_API_PAYMENTS;
    resetEnvCache();
    try {
      const desk = await cookie("acc_front_desk");
      expect((await peopleGET(req("GET", "/api/v1/admin/people", { cookie: desk }))).status).toBe(503);
      expect((await couponCheckPOST(req("POST", "/api/v1/coupons/check", { body: { code: "FETA20", courseId: "course_01_launchpad" }, ip: "198.51.100.31" }))).status).toBe(503);
    } finally {
      process.env.NEXT_PUBLIC_API_PAYMENTS = "true";
      resetEnvCache();
    }
  });
});
