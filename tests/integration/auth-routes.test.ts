import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { beforeAll, describe, expect, test } from "vitest";
import { ok } from "@/lib/result";
import { GET as channelsGET } from "@/app/api/v1/auth/channels/route";
import { GET as meGET } from "@/app/api/v1/auth/me/route";
import { POST as changePOST } from "@/app/api/v1/auth/password/change/route";
import { POST as secondStepVerifyPOST } from "@/app/api/v1/auth/second-step/verify/route";
import { GET as authjsGET, POST as authjsPOST } from "@/app/api/auth/[...nextauth]/route";
import { claimsForUser, revokeSession, verifyClaims, type Claims } from "@/server/auth/claims";
import { hashPassword } from "@/server/auth/password";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { ensureIndexes } from "@/server/db/indexes";
import { resetEnvCache } from "@/server/env";
import { handler } from "@/server/http/handler";
import { setupTestDatabase } from "./db";

/**
 * The routes with a real session cookie, made the way Auth.js makes it, so cookie reading, claim checks
 * and access rules run end to end without a browser.
 */
const testDb = setupTestDatabase("auth_routes", { apiAuth: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";

const now = new Date();
const base = { emailVerified: true, phoneVerified: false, tokenVersion: 0, createdAt: now, updatedAt: now };

beforeAll(async () => {
  await ensureIndexes(testDb());
  const passwordHash = await hashPassword("Mango-Tractor-42");
  await col("users").insertMany([
    { ...base, _id: "u_stu", role: "student", status: "active", name: "Zoya", email: "zoya@example.com", passwordHash, studentId: "stu_1" },
    { ...base, _id: "u_admin", role: "admin", status: "active", name: "Admin", email: "admin@example.com", passwordHash },
    { ...base, _id: "u_new", role: "student", status: "pending_profile", name: "New", email: "new@example.com" },
  ]);
});

const cookieFor = async (claims: Claims) => `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
const claimsOf = async (userId: string) => claimsForUser((await findUserById(userId))!);

function request(method: string, path: string, opts: { cookie?: string; body?: unknown; origin?: string } = {}) {
  const headers: Record<string, string> = { origin: opts.origin ?? ORIGIN };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
}
const read = async (res: Response) => ({ status: res.status, body: await res.json() });

const adminOnly = handler({ access: "settings.manage", run: async () => ok("admin area") });
const studentOnly = handler({ access: "student", run: async () => ok("student area") });

describe("session cookie", () => {
  test("no cookie, a tampered cookie or a cookie made with another secret is signed out", async () => {
    expect((await read(await meGET(request("GET", "/api/v1/auth/me")))).status).toBe(401);
    const good = await cookieFor(await claimsOf("u_stu"));
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie: `${good.slice(0, -4)}AAAA` })))).status).toBe(401);
    const other = `${COOKIE}=${await encode({ token: await claimsOf("u_stu"), secret: "another-secret-another-secret-0000", salt: COOKIE })}`;
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie: other })))).status).toBe(401);
  });

  test("a cookie with extra or wrong claims is refused", async () => {
    const forged = { ...(await claimsOf("u_stu")), role: "superuser" } as unknown as Claims;
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie: await cookieFor(forged) })))).status).toBe(401);
  });

  test("me answers with the account, never the hash, and is not cached by a CDN", async () => {
    const res = await meGET(request("GET", "/api/v1/auth/me", { cookie: await cookieFor(await claimsOf("u_stu")) }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data).toMatchObject({ userId: "u_stu", role: "student", studentId: "stu_1", hasPassword: true, secondStepPending: false });
    expect(JSON.stringify(body)).not.toMatch(/scrypt|passwordHash/);
    expect(res.headers.get("cache-control")).toMatch(/private/);
  });

  test("a disabled account stops working at once on writes", async () => {
    const cookie = await cookieFor(await claimsOf("u_stu"));
    await col("users").updateOne({ _id: "u_stu" }, { $set: { status: "disabled" } });
    try {
      const res = await read(await changePOST(request("POST", "/api/v1/auth/password/change", { cookie, body: { current: "x", password: "Another-Pass-77" } })));
      expect(res.status).toBe(401);
    } finally {
      await col("users").updateOne({ _id: "u_stu" }, { $set: { status: "active" } });
    }
  });

  test("with API sign-in switched off, every cookie is ignored", async () => {
    const cookie = await cookieFor(await claimsOf("u_stu"));
    delete process.env.NEXT_PUBLIC_API_AUTH;
    resetEnvCache();
    try {
      expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).status).toBe(401);
      expect((await read(await channelsGET(request("GET", "/api/v1/auth/channels")))).body.data).toEqual({ otp: [], google: false });
    } finally {
      process.env.NEXT_PUBLIC_API_AUTH = "true";
      resetEnvCache();
    }
  });
});

describe("access", () => {
  test("a student can't reach admin routes; staff can't reach student routes", async () => {
    const student = await cookieFor(await claimsOf("u_stu"));
    expect((await read(await adminOnly(request("GET", "/api/v1/x", { cookie: student })))).status).toBe(403);
    expect((await read(await studentOnly(request("GET", "/api/v1/x", { cookie: student })))).status).toBe(200);
    const admin = await claimsOf("u_admin");
    await col("sessionGrants").insertOne({ _id: `second_step:${admin.sessionId}`, kind: "second_step", userId: "u_admin", createdAt: now, expiresAt: new Date(Date.now() + 60_000) } as never);
    expect((await read(await studentOnly(request("GET", "/api/v1/x", { cookie: await cookieFor(admin) })))).status).toBe(403);
  });

  test("a Google sign-up without a profile reaches only me", async () => {
    const cookie = await cookieFor(await claimsOf("u_new"));
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).body.data).toMatchObject({ status: "pending_profile" });
    expect(await read(await studentOnly(request("GET", "/api/v1/x", { cookie })))).toMatchObject({ status: 403, body: { error: { code: "profile_incomplete" } } });
  });
});

describe("admin second step over the API", () => {
  test("before the code: me works, admin routes say second_step_required; after the code they open", async () => {
    const claims = await claimsOf("u_admin");
    const cookie = await cookieFor(claims);
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).body.data.secondStepPending).toBe(true);
    expect(await read(await adminOnly(request("GET", "/api/v1/x", { cookie })))).toMatchObject({ status: 403, body: { error: { code: "second_step_required" } } });

    // A wrong code, then a right one issued the way requestSecondStep issues it.
    const { issueCode } = await import("@/server/auth/otp");
    const { accountCodeKey } = await import("@/server/auth/sign-in");
    const code = await issueCode({ identifier: accountCodeKey("u_admin"), purpose: "second_step", userId: "u_admin" });
    const wrong = code === "000000" ? "111111" : "000000";
    expect((await read(await secondStepVerifyPOST(request("POST", "/api/v1/auth/second-step/verify", { cookie, body: { code: wrong } })))).status).toBe(400);
    expect((await read(await secondStepVerifyPOST(request("POST", "/api/v1/auth/second-step/verify", { cookie, body: { code } })))).status).toBe(200);

    // The same cookie now opens admin routes, before the browser refreshes it.
    expect((await read(await adminOnly(request("GET", "/api/v1/x", { cookie })))).status).toBe(200);
  });

  test("writes from another site are refused before anything else", async () => {
    const cookie = await cookieFor(await claimsOf("u_admin"));
    const res = await read(await secondStepVerifyPOST(request("POST", "/api/v1/auth/second-step/verify", { cookie, body: { code: "123456" }, origin: "https://evil.example" })));
    expect(res.status).toBe(403);
  });
});

describe("me is always checked against the database", () => {
  test("sign out everywhere ends this session at the next page load", async () => {
    const claims = await claimsOf("u_stu");
    const cookie = await cookieFor(claims);
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).status).toBe(200);
    await col("users").updateOne({ _id: "u_stu" }, { $inc: { tokenVersion: 1 } });
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).status).toBe(401);
  });

  test("a revoked session fails its next check; other sessions of the same person keep working", async () => {
    const signedOut = await claimsOf("u_stu");
    const otherDevice = await claimsOf("u_stu");
    await revokeSession(signedOut, 3600);
    expect(await verifyClaims(signedOut, { fresh: true })).toBeNull();
    expect(await verifyClaims(otherDevice, { fresh: true })).not.toBeNull();
    const grant = await col("sessionGrants").findOne({ _id: `revoked:${signedOut.sessionId}` });
    expect(grant?.kind).toBe("revoked");
    expect(grant!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 3500_000);
  });

  test("signing out through Auth.js ends the session on the server: a copied cookie stops working", async () => {
    const cookie = await cookieFor(await claimsOf("u_stu"));
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).status).toBe(200);
    const csrfRes = await authjsGET(new NextRequest(`${ORIGIN}/api/auth/csrf`));
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const csrfCookie = (csrfRes.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).find((c) => c.includes("csrf-token"));
    expect(csrfCookie).toBeTruthy();
    const out = await authjsPOST(
      new NextRequest(`${ORIGIN}/api/auth/signout`, {
        method: "POST",
        headers: { origin: ORIGIN, cookie: `${cookie}; ${csrfCookie}`, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl: `${ORIGIN}/` }).toString(),
      })
    );
    expect(out.status).toBeLessThan(400);
    // The browser dropped its cookie; someone who copied it earlier is refused.
    expect((await read(await meGET(request("GET", "/api/v1/auth/me", { cookie })))).status).toBe(401);
    const write = await read(await changePOST(request("POST", "/api/v1/auth/password/change", { cookie, body: { current: "Mango-Tractor-42", password: "Another-Pass-77" } })));
    expect(write.status).toBe(401);
  });
});
