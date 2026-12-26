import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { beforeAll, describe, expect, test } from "vitest";
import { can, type Permission } from "@/lib/permissions";
import { claimsForUser } from "@/server/auth/claims";
import { findUserById } from "@/server/auth/users";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { setupTestDatabase } from "./db";

/**
 * Every API route × every role (11-vapt.md §3, M8). Reads each route file's `access`, then calls the route as a
 * visitor, a student, a trainer, the front desk and an admin who has entered the emailed code:
 * a visitor gets 401 on anything not public; a role without the permission gets 403; a role with it is let past
 * the gate (any answer but 401/403-from-the-gate). A new route without the standard `handler({ access })` fails here.
 */
const testDb = setupTestDatabase("permission_matrix", { apiAdmin: true, apiGraphql: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";
const API = path.join(process.cwd(), "src/app/api");
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Role = "visitor" | "student" | "trainer" | "front_desk" | "admin";
const ACCOUNTS: Record<Exclude<Role, "visitor">, string> = { student: "acc_stu_01", trainer: "acc_fac_01", front_desk: "acc_front_desk", admin: "acc_admin" };

interface Entry {
  file: string;
  route: string;
  method: Method;
  access: string;
}

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? routeFiles(full) : name === "route.ts" ? [full] : [];
  });
}

const entries: Entry[] = [];
const unmatched: string[] = [];
for (const file of routeFiles(API)) {
  const rel = path.relative(API, file);
  if (rel.startsWith("graphql")) continue; // its own tests (graphql.test.ts and the *-routes tests)
  const text = readFileSync(file, "utf8");
  const exported = [...text.matchAll(/^export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/gm)].map((m) => m[1]);
  const found = [...text.matchAll(/^export const (GET|POST|PUT|PATCH|DELETE) = handler\(\{[^]*?\baccess: "([^"]+)"/gm)];
  if (found.length !== exported.length) unmatched.push(rel);
  const route = "/api/" + path.dirname(rel).replace(/\[\.\.\.[^\]]+\]/g, "x").replace(/\[[^\]]+\]/g, "x0");
  for (const m of found) entries.push({ file, route, method: m[1] as Entry["method"], access: m[2] });
}

beforeAll(async () => {
  await seedDatabase(testDb());
}, 120_000);

/** A fresh session each call: some routes (sign out everywhere, password change) end the caller's other sessions. */
async function cookieFor(role: Role): Promise<string | undefined> {
  if (role === "visitor") return undefined;
  const id = ACCOUNTS[role];
  await col("users").updateOne({ _id: id }, { $set: { status: "active" } });
  const claims = claimsForUser((await findUserById(id))!);
  if (role === "admin") {
    await col("sessionGrants").insertOne({ _id: `second_step:${claims.sessionId}`, kind: "second_step", userId: id, createdAt: new Date(), expiresAt: new Date(Date.now() + 3600_000) } as never);
  }
  return `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
}

function allowed(access: string, role: Role): boolean | "skip" {
  if (access === "public") return "skip";
  if (role === "visitor") return false;
  if (access === "signed_in") return true;
  if (access === "student") return role === "student";
  return can(role, access as Permission);
}

async function call(e: Entry, role: Role): Promise<number> {
  const mod = (await import(e.file)) as Record<string, (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>>;
  const headers: Record<string, string> = { origin: ORIGIN };
  const cookie = await cookieFor(role);
  if (cookie) headers.cookie = cookie;
  const hasBody = e.method !== "GET";
  if (hasBody) headers["content-type"] = "application/json";
  const req = new NextRequest(`${ORIGIN}${e.route}`, { method: e.method, headers, body: hasBody ? "{}" : undefined });
  const params = Object.fromEntries([...e.file.matchAll(/\[(?:\.\.\.)?([^\]]+)\]/g)].map((m) => [m[1], "x0"]));
  const res = await mod[e.method](req, { params: Promise.resolve(params) });
  return res.status;
}

describe("permission matrix", () => {
  test("every route file uses handler({ access }) for every method", () => {
    expect(unmatched).toEqual([]);
    expect(entries.length).toBeGreaterThan(150);
  });

  test("every route × every role", async () => {
    const wrong: string[] = [];
    for (const e of entries) {
      for (const role of ["visitor", "student", "trainer", "front_desk", "admin"] as Role[]) {
        const want = allowed(e.access, role);
        if (want === "skip") continue;
        const status = await call(e, role);
        if (want === false && status !== (role === "visitor" ? 401 : 403)) wrong.push(`${e.method} ${e.route} (${e.access}) as ${role}: ${status}, wanted ${role === "visitor" ? 401 : 403}`);
        if (want === true && status === 401) wrong.push(`${e.method} ${e.route} (${e.access}) as ${role}: 401, should be let in`);
      }
    }
    expect(wrong).toEqual([]);
  }, 300_000);
});
