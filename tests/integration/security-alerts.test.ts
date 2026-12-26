import { NextRequest } from "next/server";
import { beforeAll, describe, expect, test } from "vitest";
import { GET as securityGET } from "@/app/api/cron/security-alerts/route";
import { POST as webhookPOST } from "@/app/api/webhooks/razorpay/route";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { newId } from "@/server/ids";
import { indiaDate } from "@/server/services/common";
import { queueMessage } from "@/server/services/outbox";
import { securityCheck } from "@/server/services/security-alerts";
import { setupTestDatabase } from "./db";

/** M8 monitoring: the hourly security and health check and the bad-signature counters. */
const testDb = setupTestDatabase("security_alerts", { apiAdmin: true });
const ORIGIN = "http://localhost:3000";
const cron = (auth?: string) => new NextRequest(`${ORIGIN}/api/cron/security-alerts`, { method: "GET", headers: auth ? { authorization: auth } : {} });

beforeAll(async () => {
  await seedDatabase(testDb());
});

const alertMail = () => col("outbox").find({ event: "security_alert" }).toArray();

describe("security check", () => {
  test("a quiet hour raises nothing and emails no one", async () => {
    const out = await securityCheck();
    expect(out.alerts).toEqual([]);
    expect(out.storageMb).toBeGreaterThan(0);
    expect(await alertMail()).toHaveLength(0);
  });

  test("a burst of failed sign-ins emails each active admin once a day", async () => {
    const now = new Date();
    await col("authEvents").insertMany(Array.from({ length: 55 }, () => ({ _id: newId(), at: new Date(now.getTime() - 60_000), type: "sign_in_failed" as const, identifier: "a•••@example.com" })));
    const first = await securityCheck(now);
    expect(first.alerts.map((a) => a.kind)).toEqual(["sign_in_failed"]);
    expect(first.alerts[0].message).toContain("55 failed sign-ins");
    const admins = await col("users").countDocuments({ role: "admin", status: "active", email: { $exists: true } });
    expect(admins).toBeGreaterThan(0);
    expect(await alertMail()).toHaveLength(admins);
    // The next hour's run finds the same burst but doesn't email again today.
    await securityCheck(now);
    expect(await alertMail()).toHaveLength(admins);
    const mail = (await alertMail())[0];
    expect(mail.body).not.toMatch(/@example\.com/);
  });

  test("events older than an hour don't count", async () => {
    await col("authEvents").deleteMany({});
    await col("outbox").deleteMany({ event: "security_alert" });
    const old = new Date(Date.now() - 2 * 3600_000);
    await col("authEvents").insertMany(Array.from({ length: 60 }, () => ({ _id: newId(), at: old, type: "otp_failed" as const })));
    expect((await securityCheck()).alerts).toEqual([]);
  });

  test("one bad Razorpay webhook signature is counted and alerts; the body is never stored", async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_0123456789";
    const res = await webhookPOST(
      new NextRequest(`${ORIGIN}/api/webhooks/razorpay`, { method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": "0".repeat(64) }, body: JSON.stringify({ event: "payment.captured", secret: "junk" }) })
    );
    expect(res.status).toBe(400);
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const out = await securityCheck();
    expect(out.alerts.map((a) => a.kind)).toContain("signature_webhook");
    // Counted in an expiring hourly counter, not a record per request.
    expect(await col("authEvents").countDocuments({})).toBe(60);
    expect(JSON.stringify(await col("rateLimits").find({}).toArray())).not.toContain("junk");
  });

  test("the cron route needs the secret, and wrong secrets are counted", async () => {
    await col("outbox").deleteMany({ event: "security_alert" });
    for (let i = 0; i < 5; i++) expect((await securityGET(cron("Bearer wrong-secret"))).status).toBe(401);
    expect((await securityGET(cron())).status).toBe(401);
    const ok = await securityGET(cron("Bearer test-cron-secret-0123456789"));
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { data: { alerts: { kind: string }[] } };
    expect(body.data.alerts.map((a) => a.kind)).toContain("signature_cron");
    expect((await col("jobRuns").findOne({ _id: "security-alerts" }))?.lastStatus).toBe("ok");
  });

  test("storage near the plan's limit, email near the day's cap, failed mail and a stopped job all alert", async () => {
    await col("outbox").deleteMany({});
    process.env.ATLAS_STORAGE_LIMIT_MB = "1";
    const { resetEnvCache } = await import("@/server/env");
    resetEnvCache();
    const now = new Date();
    await col("counters").updateOne({ _id: `email:${indiaDate(now)}` }, { $set: { seq: 400 } }, { upsert: true });
    await col("outbox").insertMany(
      Array.from({ length: 5 }, (_, i) => ({ _id: newId(), event: "fee_reminder" as const, channel: "email" as const, to: `s${i}@example.com`, recipientName: "Student", subject: "x", body: "x", status: "failed" as const, dedupeKey: `t:${i}`, attempts: 5, nextAttemptAt: now, createdAt: now }))
    );
    await col("jobRuns").updateOne({ _id: "outbox" }, { $set: { lastFinishedAt: new Date(now.getTime() - 3 * 3600_000), lastStatus: "ok" } }, { upsert: true });
    await col("jobRuns").updateOne({ _id: "cleanup" }, { $set: { lastFinishedAt: now, lastStatus: "failed", lastError: "R2 timed out" } }, { upsert: true });
    const kinds = (await securityCheck(now)).alerts.map((a) => a.kind);
    expect(kinds).toEqual(expect.arrayContaining(["storage", "email_limit", "outbox_failed", "job_outbox", "job_cleanup"]));
    delete process.env.ATLAS_STORAGE_LIMIT_MB;
    resetEnvCache();
  });

  test("a line break in a subject can't add a mail header", async () => {
    await queueMessage({ event: "registration", to: { name: "Eve", email: "eve@example.com" }, subject: "Welcome Eve\r\nBcc: everyone@example.com", body: "Hi", dedupeKey: "header-test" });
    const doc = await col("outbox").findOne({ dedupeKey: "header-test" });
    expect(doc?.subject).toBe("Welcome Eve Bcc: everyone@example.com");
  });
});
