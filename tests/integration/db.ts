import { afterAll, beforeAll, inject } from "vitest";
import { resetEnvCache } from "@/server/env";
import { closeMongo, db } from "@/server/db/client";

/**
 * Points this test file at its own empty database on the shared in-memory replica set, and replaces
 * every database and secret variable, so a developer's real .env values never reach a test.
 * Call once at the top of the file: `const testDb = setupTestDatabase("counters");`.
 */
export function setupTestDatabase(name: string, opts: { apiAuth?: boolean; apiPayments?: boolean; apiLearning?: boolean; apiGraphql?: boolean; apiClassroom?: boolean; apiAdmin?: boolean } = {}) {
  beforeAll(async () => {
    if (opts.apiAdmin) opts.apiClassroom = true;
    if (opts.apiClassroom || opts.apiGraphql) opts.apiLearning = true;
    for (const [flag, on] of [["NEXT_PUBLIC_API_CLASSROOM", opts.apiClassroom], ["NEXT_PUBLIC_API_ADMIN", opts.apiAdmin]] as const) {
      if (on) process.env[flag] = "true";
      else delete process.env[flag];
    }
    if (opts.apiGraphql) process.env.NEXT_PUBLIC_API_GRAPHQL = "true";
    else delete process.env.NEXT_PUBLIC_API_GRAPHQL;
    if (opts.apiAuth || opts.apiPayments || opts.apiLearning) process.env.NEXT_PUBLIC_API_AUTH = "true";
    else delete process.env.NEXT_PUBLIC_API_AUTH;
    if (opts.apiPayments || opts.apiLearning) process.env.NEXT_PUBLIC_API_PAYMENTS = "true";
    else delete process.env.NEXT_PUBLIC_API_PAYMENTS;
    if (opts.apiLearning) process.env.NEXT_PUBLIC_API_LEARNING = "true";
    else delete process.env.NEXT_PUBLIC_API_LEARNING;
    // Real gateway keys never reach a test: payments use the fake gateway set by the test itself.
    for (const k of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "NEXT_PUBLIC_RAZORPAY_KEY_ID", "RAZORPAY_FAKE", "SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) delete process.env[k];
    process.env.CRON_SECRET = "test-cron-secret-0123456789";
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    process.env.MONGODB_URI = inject("mongoUri");
    process.env.MONGODB_DB_NAME = `test_${name}`.slice(0, 38);
    process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-0123";
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    delete process.env.NEXTAUTH_SECRET;
    delete process.env.VERCEL_ENV;
    resetEnvCache();
    await db().dropDatabase();
  });
  afterAll(async () => {
    await db().dropDatabase();
    await closeMongo();
  });
  return () => db();
}
