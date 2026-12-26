import { NextRequest } from "next/server";
import { expect, test } from "vitest";
import { GET } from "@/app/api/health/route";
import { closeMongo } from "@/server/db/client";
import { resetEnvCache } from "@/server/env";
import { setupTestDatabase } from "./db";

setupTestDatabase("health");
const call = async () => {
  const res = await GET(new NextRequest("http://localhost:3000/api/health"));
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
};

test("200 with the database up; no secrets or provider details in the answer", async () => {
  const res = await call();
  expect(res).toMatchObject({ status: 200, body: { ok: true, data: { status: "ok", database: "up", version: "local" } } });
  expect(res.cache).toBe("no-store");
  expect(JSON.stringify(res.body)).not.toMatch(/mongodb|secret|test_health/i);
});

test("503 when the database isn't set up", async () => {
  const uri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  resetEnvCache();
  await closeMongo();
  const res = await call();
  expect(res).toMatchObject({ status: 503, body: { ok: false, data: { database: "not_configured" } } });
  process.env.MONGODB_URI = uri;
  resetEnvCache();
});
