import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { POST as graphqlPOST } from "@/app/api/graphql/route";
import { GET as backupGET } from "@/app/api/cron/backup-export/route";
import { GET as feeRemindersGET } from "@/app/api/cron/fee-reminders/route";
import { GET as reportGET } from "@/app/api/v1/reports/[name]/route";
import { REPORT } from "@/lib/graphql/documents";
import { claimsForUser } from "@/server/auth/claims";
import type { SessionUser } from "@/server/auth/session";
import { findUserById } from "@/server/auth/users";
import { db } from "@/server/db/client";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { setR2ForTests, type R2Like } from "@/server/integrations/r2";
import { decodeCollection, exportBackup, restoreCollections } from "@/server/services/backup";
import { indiaDate } from "@/server/services/common";
import { cleanup, feeReminders } from "@/server/services/jobs";
import { jobStatus } from "@/server/services/office-settings";
import { report, writeDailyStats } from "@/server/services/reports";
import { setupTestDatabase } from "./db";

/** M7: reports (scope, money, CSV injection, GraphQL), daily stats, fee reminders, cleanup, backup and restore. */
const testDb = setupTestDatabase("reports_jobs", { apiAdmin: true, apiGraphql: true });
const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-0123";
const COOKIE = "authjs.session-token";
const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const trainer: SessionUser = { userId: "acc_fac_01", role: "trainer", status: "active", facultyId: "fac_01" };
const objects = new Map<string, Uint8Array>();
const removed: string[] = [];
const fakeR2: R2Like = {
  presignPut: async () => "https://r2.test/put",
  presignGet: async () => "https://r2.test/get",
  head: async () => null,
  firstBytes: async () => null,
  remove: async (key) => void removed.push(key),
  put: async (key, body) => void objects.set(key, body),
};

beforeAll(async () => {
  await seedDatabase(testDb());
  setR2ForTests(fakeR2);
}, 120_000);
afterAll(() => setR2ForTests(undefined));

async function cookie(userId: string) {
  const claims = claimsForUser((await findUserById(userId))!);
  return `${COOKIE}=${await encode({ token: claims, secret: SECRET, salt: COOKIE })}`;
}
const get = (path: string, c?: string, auth?: string) => {
  const headers: Record<string, string> = { origin: ORIGIN };
  if (c) headers.cookie = c;
  if (auth) headers.authorization = auth;
  return new NextRequest(`${ORIGIN}${path}`, { method: "GET", headers });
};
const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) });

describe("reports", () => {
  test("every report answers for an admin; unknown names and reversed dates are refused", async () => {
    for (const name of ["admissions", "collection", "payment-modes", "courses", "batches", "enquiries"]) {
      const res = await report(admin, name, {});
      expect(res.ok, name).toBe(true);
    }
    expect(await report(admin, "students", {})).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await report(admin, "admissions", { from: "2026-12-10", to: "2026-12-01" })).toMatchObject({ ok: false });
    expect(await report(admin, "admissions", { from: "2020-01-01", to: "2026-12-01" })).toMatchObject({ ok: false, error: { field: "from" } });
  });

  test("a trainer gets only their batches and no money or enquiries; the front desk gets money", async () => {
    const own = await report(trainer, "batches", {});
    const all = await report(admin, "batches", {});
    expect(own.ok && own.data.rows.length).toBeLessThan(all.ok ? all.data.rows.length : 0);
    const courses = await report(trainer, "courses", {});
    expect(courses.ok && courses.data.headers).toEqual(["Course", "Students"]);
    expect(await report(trainer, "collection", {})).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await report(trainer, "enquiries", {})).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await report({ userId: "acc_stu_01", role: "student", status: "active", studentId: "stu_01" }, "admissions", {})).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect((await report(desk, "collection", {})).ok).toBe(true);
  });

  test("money in the collection report matches the payments, pending ones left out", async () => {
    const day = "2026-12-03";
    const before = await report(admin, "collection", { from: day, to: day });
    const base = { studentId: "stu_01", courseId: "course_03_expert", enrollmentId: "enr_x", mode: "UPI", paidAt: day, createdAt: new Date().toISOString() };
    await col("fees").insertMany([
      { ...base, _id: "fee_rep_1", amount: 1000, receiptNo: "R-REP-1", channel: "online", status: "success" },
      { ...base, _id: "fee_rep_2", amount: 700, receiptNo: "R-REP-2", channel: "centre" },
      { ...base, _id: "fee_rep_3", amount: 5000, receiptNo: "FETA-TXN-REP", channel: "online", status: "pending" },
    ] as never);
    const after = await report(admin, "collection", { from: day, to: day });
    const sum = (r: typeof after) => (r.ok ? r.data.rows.reduce((t, row) => t + Number(row[4]), 0) : 0);
    expect(sum(after) - sum(before)).toBe(1700);
    await col("fees").deleteMany({ _id: { $in: ["fee_rep_1", "fee_rep_2", "fee_rep_3"] } });
  });

  test("CSV download: a formula in a cell is escaped; the file is private; a trainer can't get money reports", async () => {
    await col("courses").updateOne({ _id: "course_03_expert" }, { $set: { title: '=HYPERLINK("http://evil.example","x")' } });
    const res = await reportGET(get("/api/v1/reports/courses.csv", await cookie("acc_admin")), params({ name: "courses.csv" }));
    // The admin needs the emailed code for API calls; the CSV route is an API call too.
    expect(res.status).toBe(403);
    const deskRes = await reportGET(get("/api/v1/reports/courses.csv", await cookie("acc_front_desk")), params({ name: "courses.csv" }));
    expect(deskRes.status).toBe(200);
    expect(deskRes.headers.get("content-type")).toContain("text/csv");
    expect(deskRes.headers.get("content-disposition")).toMatch(/^attachment; filename="feta-courses-/);
    expect(deskRes.headers.get("cache-control")).toContain("no-store");
    const text = await deskRes.text();
    expect(text).toContain(`"'=HYPERLINK(""http://evil.example"",""x"")"`);
    expect(text).not.toMatch(/(^|,)"=HYPERLINK/m);
    expect((await reportGET(get("/api/v1/reports/collection.csv", await cookie("acc_fac_01")), params({ name: "collection.csv" }))).status).toBe(403);
    expect((await reportGET(get("/api/v1/reports/batches.csv"), params({ name: "batches.csv" }))).status).toBe(401);
    expect((await reportGET(get("/api/v1/reports/batches.csv?extra=1", await cookie("acc_front_desk")), params({ name: "batches.csv" }))).status).toBe(400);
  });

  test("GraphQL report: same rules", async () => {
    const q = async (user: string, name: string) => {
      const res = await graphqlPOST(
        new NextRequest(`${ORIGIN}/api/graphql`, {
          method: "POST",
          headers: { origin: ORIGIN, "content-type": "application/json", accept: "application/json", cookie: await cookie(user) },
          body: JSON.stringify({ variables: { name }, extensions: { persistedQuery: { version: 1, sha256Hash: REPORT.hash } } }),
        })
      );
      return (await res.json()) as { data?: { report?: { headers: string[]; rows: string[][] } }; errors?: { extensions?: { code?: string } }[] };
    };
    const own = await q("acc_fac_01", "batches");
    expect(own.errors).toBeUndefined();
    expect(own.data?.report?.headers).toEqual(["Batch", "Seats", "Avg attendance", "Status"]);
    expect((await q("acc_fac_01", "collection")).errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

describe("daily stats", () => {
  test("counts one IST day and writing it again replaces it", async () => {
    const day = "2026-11-20";
    await col("enrollments").insertOne({ _id: "enr_stats", studentId: "stu_02", courseId: "course_01_launchpad", netFee: 0, enrolledAt: "2026-11-19T20:00:00.000Z" } as never);
    await col("fees").insertOne({ _id: "fee_stats", studentId: "stu_02", courseId: "course_01_launchpad", enrollmentId: "enr_stats", amount: 500, mode: "Cash", paidAt: day, receiptNo: "R-STATS", channel: "centre", createdAt: new Date().toISOString() } as never);
    const a = await writeDailyStats(day);
    expect(a.admissions).toBeGreaterThanOrEqual(1); // 20:00 UTC on the 19th is 01:30 IST on the 20th
    expect(a.collected).toBeGreaterThanOrEqual(500);
    await writeDailyStats(day);
    expect(await col("dailyStats").countDocuments({ date: day })).toBe(1);
  });
});

describe("fee reminders", () => {
  test("students with fees due get one a week, at most `max` a run; switched off in settings sends none", async () => {
    await col("feeReminders").deleteMany({});
    const first = await feeReminders(new Date(), 2);
    expect(first.queued).toBeLessThanOrEqual(2);
    expect(first.due).toBeGreaterThan(0);
    const second = await feeReminders(new Date(), 2);
    const total = await col("feeReminders").countDocuments({ auto: true });
    expect(total).toBe(first.queued + second.queued);
    // The ones reminded in the first run aren't reminded again this week.
    const again = await col("feeReminders").aggregate([{ $group: { _id: { s: "$studentId", c: "$courseId" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }]).toArray();
    expect(again).toEqual([]);
    await col("settings").updateOne({ _id: "notifications" }, { $set: { "events.fee_reminder": false } }, { upsert: true });
    expect(await feeReminders(new Date(), 2)).toMatchObject({ queued: 0, off: true });
    await col("settings").updateOne({ _id: "notifications" }, { $unset: { "events.fee_reminder": "" } });
  });

  test("the cron route needs the secret", async () => {
    expect((await feeRemindersGET(get("/api/cron/fee-reminders"))).status).toBe(401);
  });
});

describe("cleanup", () => {
  test("old unfinished uploads, stale Google sign-ins and old failed messages go; recent ones stay", async () => {
    const old = new Date(Date.now() - 2 * 86_400_000);
    await col("uploads").insertMany([
      { _id: "a".repeat(24), key: "thumbnail/old.png", purpose: "thumbnail", ownerType: "course", contentType: "image/png", size: 1, status: "pending", uploadedBy: "acc_admin", createdAt: old },
      { _id: "b".repeat(24), key: "thumbnail/new.png", purpose: "thumbnail", ownerType: "course", contentType: "image/png", size: 1, status: "pending", uploadedBy: "acc_admin", createdAt: new Date() },
      { _id: "c".repeat(24), key: "thumbnail/done.png", purpose: "thumbnail", ownerType: "course", contentType: "image/png", size: 1, status: "complete", uploadedBy: "acc_admin", createdAt: old },
    ]);
    await col("users").insertOne({ _id: "acc_pending_old", role: "student", name: "G", email: "g@example.com", status: "pending_profile", tokenVersion: 0, createdAt: new Date(Date.now() - 40 * 86_400_000), updatedAt: new Date() } as never);
    await col("outbox").insertOne({ _id: "ob_old_failed", event: "fee_reminder", channel: "email", to: "x@y.in", recipientName: "X", body: "b", status: "failed", dedupeKey: "old-failed", attempts: 5, nextAttemptAt: new Date(), createdAt: new Date(Date.now() - 100 * 86_400_000) } as never);
    removed.length = 0;
    const out = await cleanup();
    expect(out).toMatchObject({ uploads: 1, users: 1, messages: 1 });
    expect(removed).toEqual(["thumbnail/old.png"]);
    expect(await col("uploads").countDocuments({ _id: { $in: ["b".repeat(24), "c".repeat(24)] } })).toBe(2);
  });
});

describe("backup and restore", () => {
  test("every collection but short-lived codes goes to storage with a manifest, and restores into an empty database", async () => {
    objects.clear();
    const day = indiaDate();
    const res = await exportBackup(day);
    expect("collections" in res).toBe(true);
    const manifest = JSON.parse(new TextDecoder().decode(objects.get(`backups/${day}/manifest.json`)));
    const names = manifest.collections.map((c: { name: string }) => c.name);
    expect(names).toContain("students");
    expect(names).toContain("fees");
    expect(names).not.toContain("otpCodes");
    expect(names).not.toContain("rateLimits");
    const students = decodeCollection(objects.get(`backups/${day}/students.ejson.gz`)!);
    expect(students.length).toBe(await col("students").countDocuments());
    // Dates keep their type through the backup.
    const users = decodeCollection(objects.get(`backups/${day}/users.ejson.gz`)!);
    expect(users[0].createdAt).toBeInstanceOf(Date);

    const target = db().client.db("test_restore_drill");
    await target.dropDatabase();
    const files = manifest.collections.map((c: { name: string }) => ({ name: c.name, bytes: objects.get(`backups/${day}/${c.name}.ejson.gz`)! }));
    const out = await restoreCollections(target, files);
    expect(out.find((c) => c.name === "students")?.documents).toBe(students.length);
    expect(await target.collection("fees").countDocuments()).toBe(await col("fees").countDocuments());
    await expect(restoreCollections(target, files.slice(0, 1))).rejects.toThrow(/empty database/);
    await target.dropDatabase();
  });

  test("the backup cron needs the secret; job status is for admins and shows the last run", async () => {
    expect((await backupGET(get("/api/cron/backup-export"))).status).toBe(401);
    const ok = await backupGET(get("/api/cron/backup-export", undefined, "Bearer test-cron-secret-0123456789"));
    expect(ok.status).toBe(200);
    const status = await jobStatus(admin);
    expect(status.ok && status.data.jobs.find((j) => j.name === "backup-export")).toMatchObject({ lastStatus: "ok" });
    expect(status.ok && status.data.emailsToday.limit).toBeGreaterThan(0);
    expect(await jobStatus(desk)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });
});
