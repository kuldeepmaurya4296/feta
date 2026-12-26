import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { ok, fail } from "@/lib/result";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { HttpError } from "@/server/http/errors";
import { handler } from "@/server/http/handler";
import { setupTestDatabase } from "./db";

// M1 puts NextAuth behind getSessionUser; here each test chooses who is calling.
let caller: SessionUser | null = null;
vi.mock("@/server/auth/session", () => ({ getSessionUser: async () => caller }));

const testDb = setupTestDatabase("handler");
const ORIGIN = "http://localhost:3000";

function request(method: string, path: string, init: { body?: unknown; raw?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { origin: ORIGIN, ...init.headers };
  let body: string | undefined = init.raw;
  if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers["content-type"] ??= "application/json";
  }
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body });
}
const read = async (res: Response) => ({ status: res.status, body: await res.json(), headers: res.headers });
const student: SessionUser = { userId: "acc_stu_01", role: "student", status: "active", studentId: "stu_01" };
const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };

beforeEach(() => {
  caller = null;
});

const echo = handler({
  access: "public",
  input: z.object({ name: z.string().min(2, "Enter your name.") }),
  run: async ({ input }) => ok({ hello: input.name }),
});

describe("input", () => {
  test("valid JSON body reaches the service; the response is Result-shaped with tracing headers", async () => {
    const res = await read(await echo(request("POST", "/api/v1/echo", { body: { name: "Zoya" } })));
    expect(res).toMatchObject({ status: 200, body: { ok: true, data: { hello: "Zoya" } } });
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get("server-timing")).toMatch(/^app;dur=/);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  test("bad input → 400 with the field, so the page can focus it", async () => {
    const res = await read(await echo(request("POST", "/api/v1/echo", { body: { name: "Z" } })));
    expect(res).toMatchObject({ status: 400, body: { ok: false, error: { code: "invalid", field: "name", message: "Enter your name." } } });
  });

  test("unknown fields are refused, never saved (mass assignment)", async () => {
    const res = await read(await echo(request("POST", "/api/v1/echo", { body: { name: "Zoya", role: "admin" } })));
    expect(res).toMatchObject({ status: 400, body: { error: { code: "invalid", field: "role" } } });
  });

  test("broken JSON, non-JSON and oversized bodies are refused", async () => {
    expect((await echo(request("POST", "/x", { raw: "{oops", headers: { "content-type": "application/json" } }))).status).toBe(400);
    expect((await echo(request("POST", "/x", { raw: "name=Zoya", headers: { "content-type": "application/x-www-form-urlencoded" } }))).status).toBe(400);
    const big = await read(await echo(request("POST", "/x", { body: { name: "x".repeat(1024 * 1024 + 10) } })));
    expect(big).toMatchObject({ status: 413, body: { error: { code: "too_large" } } });
  });

  test("GET reads the query string", async () => {
    const search = handler({
      access: "public",
      input: z.object({ q: z.string().max(100), tag: z.array(z.string()).optional() }),
      run: async ({ input }) => ok(input),
    });
    const res = await read(await search(request("GET", "/x?q=excel&tag=a&tag=b")));
    expect(res.body.data).toEqual({ q: "excel", tag: ["a", "b"] });
    // Repeated __proto__ keys can't change the input object's prototype.
    const polluted = await read(await search(request("GET", "/x?q=a&__proto__=1&__proto__=2&constructor=x")));
    expect(polluted.body).toEqual({ ok: true, data: { q: "a" } });
  });
});

describe("origin", () => {
  test("writes from another site, or with no Origin, are refused and logged", async () => {
    expect((await echo(request("POST", "/x", { body: { name: "Zoya" }, headers: { origin: "https://evil.example" } }))).status).toBe(403);
    const noOrigin = new NextRequest(`${ORIGIN}/x`, { method: "POST", body: '{"name":"Zoya"}', headers: { "content-type": "application/json" } });
    expect((await echo(noOrigin)).status).toBe(403);
    await vi.waitFor(async () => expect(await col("authEvents", testDb()).countDocuments({ code: "bad_origin" })).toBe(2));
  });

  test("webhook-style routes can skip it", async () => {
    const hook = handler({ access: "public", origin: "skip", run: async () => ok(true) });
    expect((await hook(new NextRequest(`${ORIGIN}/hook`, { method: "POST" }))).status).toBe(200);
  });
});

describe("access", () => {
  const staffOnly = handler({ access: "fees.edit", run: async ({ user }) => ok(user?.role) });
  const signedIn = handler({ access: "signed_in", run: async () => ok(true) });
  const studentOnly = handler({ access: "student", run: async () => ok(true) });

  test("signed out → 401; wrong role → 403; right role → 200", async () => {
    expect((await staffOnly(request("GET", "/x"))).status).toBe(401);
    caller = student;
    expect((await read(await staffOnly(request("GET", "/x")))).body.error.code).toBe("forbidden");
    expect((await studentOnly(request("GET", "/x"))).status).toBe(200);
    caller = admin;
    expect((await read(await staffOnly(request("GET", "/x")))).body).toEqual({ ok: true, data: "admin" });
    expect((await studentOnly(request("GET", "/x"))).status).toBe(403);
  });

  test("an admin who hasn't entered the emailed code is held back everywhere except public routes (decision H)", async () => {
    caller = { ...admin, secondStepPending: true };
    const res = await read(await staffOnly(request("GET", "/x")));
    expect(res).toMatchObject({ status: 403, body: { error: { code: "second_step_required" } } });
    expect((await echo(request("POST", "/x", { body: { name: "Zoya" } }))).status).toBe(200);
    const codeRoute = handler({ access: "signed_in", allowSecondStepPending: true, run: async () => ok(true) });
    expect((await codeRoute(request("POST", "/x"))).status).toBe(200);
  });

  test("a new Google user must finish the profile first; a disabled user is signed out", async () => {
    caller = { userId: "g1", role: "student", status: "pending_profile" };
    expect((await read(await signedIn(request("GET", "/x")))).body.error.code).toBe("profile_incomplete");
    caller = { ...student, status: "disabled" };
    expect((await signedIn(request("GET", "/x"))).status).toBe(401);
  });

  test("denials go to the security log with a masked IP", async () => {
    caller = student;
    await staffOnly(request("GET", "/admin-thing", { headers: { "x-real-ip": "203.0.113.77" } }));
    await vi.waitFor(async () => {
      const ev = await col("authEvents", testDb()).findOne({ route: "/admin-thing" });
      expect(ev).toMatchObject({ type: "access_denied", userId: "acc_stu_01", code: "forbidden", ip: "203.0.113.0" });
    });
  });
});

describe("rate limits", () => {
  const limited = handler({
    access: "public",
    input: z.object({ phone: z.string() }),
    rateLimits: [
      { rule: { name: "test-ip", limit: 3, windowSec: 60 }, by: "ip" },
      { rule: { name: "test-phone", limit: 2, windowSec: 60 }, by: ({ input }) => input.phone },
    ],
    run: async () => ok(true),
  });

  test("per value: the third try for the same phone is refused with Retry-After", async () => {
    const send = () => limited(request("POST", "/otp", { body: { phone: "9826750041" }, headers: { "x-real-ip": "198.51.100.1" } }));
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    const third = await read(await send());
    expect(third).toMatchObject({ status: 429, body: { error: { code: "rate_limited" } } });
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  test("a forged X-Forwarded-For doesn't reset the per-IP limit", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await limited(
        request("POST", "/otp", { body: { phone: `98000000${10 + i}` }, headers: { "x-real-ip": "198.51.100.2", "x-forwarded-for": `10.0.0.${i}` } })
      );
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  test("no phone number is stored in the counters", async () => {
    const docs = await col("rateLimits", testDb()).find().toArray();
    expect(docs.length).toBeGreaterThan(0);
    for (const d of docs) expect(d._id).not.toContain("9826750041");
  });
});

describe("errors", () => {
  test("service failures map to their status; crashes give a generic message with a reference only", async () => {
    const conflict = handler({ access: "public", run: async () => fail("conflict", "This phone is already registered.", "phone") });
    expect(await read(await conflict(request("GET", "/x")))).toMatchObject({ status: 409, body: { error: { field: "phone" } } });

    const thrown = handler({ access: "public", run: async () => { throw new HttpError("not_found", "No such course."); } });
    expect((await thrown(request("GET", "/x"))).status).toBe(404);

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const crash = handler({ access: "public", run: async () => { throw new Error("secret connection detail mongodb://user:pass@host"); } });
    const res = await read(await crash(request("GET", "/x")));
    expect(res.status).toBe(500);
    expect(res.body.error.message).toMatch(/^Something went wrong\. Please try again\. \(ref [0-9a-f]{8}\)$/);
    expect(JSON.stringify(res.body)).not.toContain("secret");
    spy.mockRestore();
  });

  test("cdn caching can't be put on a signed-in route", () => {
    expect(() => handler({ access: "signed_in", cache: "cdn-1m", run: async () => ok(1) })).toThrow();
  });
});
