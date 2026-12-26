import { afterEach, expect, test, vi } from "vitest";
import { api } from "@/services/http";

afterEach(() => vi.unstubAllGlobals());

const respond = (body: unknown, status = 200) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })));

test("success and error bodies come back as Result", async () => {
  respond({ ok: true, data: { n: 1 } });
  expect(await api("/api/v1/x")).toEqual({ ok: true, data: { n: 1 } });
  respond({ ok: false, error: { code: "invalid", message: "Enter a phone", field: "phone" } }, 400);
  expect(await api("/api/v1/x", { body: {} })).toEqual({ ok: false, error: { code: "invalid", message: "Enter a phone", field: "phone" } });
});

test("network failures and non-JSON pages never throw", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  expect((await api("/api/v1/x")).ok).toBe(false);
  respond("<html>Bad gateway</html>", 502);
  const r = await api("/api/v1/x");
  expect(!r.ok && r.error.code).toBe("unavailable");
  respond({ ok: false, error: { code: "made_up", message: "x" } }, 418);
  const r2 = await api("/api/v1/x");
  expect(!r2.ok && r2.error.code).toBe("unknown");
});

test("sends JSON, the query and the idempotency key", async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: null })));
  vi.stubGlobal("fetch", fetchMock);
  await api("/api/v1/payments", { body: { a: 1 }, query: { page: 2, skip: undefined }, idempotencyKey: "k1" });
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/v1/payments?page=2");
  expect(init.method).toBe("POST");
  expect(init.body).toBe('{"a":1}');
  expect((init.headers as Record<string, string>)["idempotency-key"]).toBe("k1");
});
