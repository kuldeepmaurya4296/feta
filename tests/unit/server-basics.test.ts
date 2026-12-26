import { afterEach, describe, expect, test } from "vitest";
import { hashPassword, needsRehash, verifyPassword } from "@/server/auth/password";
import { countersFromExisting, financialYear, NUMBER_FORMATS } from "@/server/db/counters";
import { env, EnvError, resetEnvCache } from "@/server/env";
import { randomCode } from "@/server/ids";
import { maskEmail, maskIp, maskPhone } from "@/server/log";

describe("password hashes", () => {
  test("a hash verifies its own password only, and never contains it", async () => {
    const hash = await hashPassword("feta@123");
    expect(hash).toMatch(/^scrypt\$1\$32768\$8\$3\$[\w-]+\$[\w-]+$/);
    expect(hash).not.toContain("feta@123");
    expect(await verifyPassword("feta@123", hash)).toBe(true);
    expect(await verifyPassword("feta@124", hash)).toBe(false);
    expect(needsRehash(hash)).toBe(false);
  });

  test("two hashes of the same password differ (random salt)", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  test("missing, garbled or tampered hashes are simply wrong", async () => {
    expect(await verifyPassword("x", undefined)).toBe(false);
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "plain-text")).toBe(false);
    // A record edited to ask for an enormous cost is refused instead of exhausting memory.
    expect(await verifyPassword("x", "scrypt$1$1073741824$8$1$AAAA$BBBB")).toBe(false);
    expect(needsRehash("scrypt$1$16384$8$1$AAAA$BBBB")).toBe(true);
  });
});

describe("numbers", () => {
  test("Indian financial year runs April to March in India time", () => {
    expect(financialYear(new Date("2026-12-23T10:00:00Z"))).toBe("2026-27");
    // 31 March 20:00 UTC is already 1 April in India.
    expect(financialYear(new Date("2027-03-31T20:00:00Z"))).toBe("2027-28");
    expect(financialYear(new Date("2027-03-31T18:00:00Z"))).toBe("2026-27");
  });

  test("counters continue after the highest existing number, per year", () => {
    const roll = countersFromExisting("roll", ["FETA-2026-001", "FETA-2026-014", "FETA-2027-003", "junk", undefined]);
    expect(Object.fromEntries(roll)).toEqual({ "roll-2026": 14, "roll-2027": 3 });
    const receipts = countersFromExisting("receipt", ["FETA/26-27/0004", "FETA/27-28/0002", "FETA-RCP-1004", "FETA-TXN-5002", ""]);
    expect(Object.fromEntries(receipts)).toEqual({ "receipt-26-27": 4, "receipt-27-28": 2 });
    expect(NUMBER_FORMATS.receipt.format("26-27", 5)).toBe("FETA/26-27/0005");
    expect(NUMBER_FORMATS.refund.format("26-27", 12)).toBe("FRF/26-27/0012");
    // GST invoice numbers: at most 16 characters, letters, digits, - and / only.
    for (const n of [NUMBER_FORMATS.receipt.format("26-27", 9999), NUMBER_FORMATS.refund.format("26-27", 9999)]) expect(n).toMatch(/^[A-Z0-9/-]{1,16}$/);
    expect(NUMBER_FORMATS.roll.format("2026", 15)).toBe("FETA-2026-015");
  });

  test("random codes avoid look-alike characters and don't repeat", () => {
    const codes = new Set(Array.from({ length: 2000 }, () => randomCode()));
    expect(codes.size).toBe(2000);
    for (const c of codes) expect(c).toMatch(/^[2-9A-HJKMNP-Z]{10}$/);
  });
});

describe("environment", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    resetEnvCache();
  });

  test("a deployment without its database or secret fails with names, never values", () => {
    process.env = { ...saved, VERCEL_ENV: "production", MONGODB_URI: "", AUTH_SECRET: "short-secret-value", NEXTAUTH_SECRET: "" };
    delete process.env.MONGODB_DB_NAME;
    delete process.env.CRON_SECRET;
    resetEnvCache();
    let error: unknown;
    try {
      env();
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(EnvError);
    const message = (error as Error).message;
    expect(message).toContain("MONGODB_URI is required");
    expect(message).toContain("CRON_SECRET is required");
    expect(message).toContain("AUTH_SECRET must be at least 32 characters");
    expect(message).not.toContain("short-secret-value");
  });

  test("local runs and builds work with nothing set", () => {
    process.env = { NODE_ENV: "production" } as NodeJS.ProcessEnv;
    resetEnvCache();
    expect(env().MONGODB_URI).toBeUndefined();
    expect(env().MONGODB_MAX_POOL_SIZE).toBe(5);
  });

  test("each pull request preview gets its own database", () => {
    process.env = {
      ...saved,
      VERCEL_ENV: "preview",
      VERCEL_GIT_PULL_REQUEST_ID: "42",
      MONGODB_URI: "mongodb://localhost:27017",
      MONGODB_DB_NAME: "feta_lms_dev",
      AUTH_SECRET: "x".repeat(32),
    };
    resetEnvCache();
    expect(env().dbName).toBe("feta_lms_pr_42");
  });
});

test("masking keeps logs free of contact details", () => {
  expect(maskEmail("ayesha@example.com")).toBe("a•••@example.com");
  expect(maskPhone("+91 98765 43210")).toBe("•••••43210");
  expect(maskIp("203.0.113.77")).toBe("203.0.113.0");
  expect(maskIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3::");
});

test("live watch visits fold into one record per student and class, minutes summed", async () => {
  const { mergeWatchLogs } = await import("@/server/db/seed");
  const merged = mergeWatchLogs([
    { _id: "a", sessionId: "s1", studentId: "u1", joinedAt: "2026-12-09T13:40:00Z", leftAt: "2026-12-09T14:00:00Z" },
    { _id: "b", sessionId: "s1", studentId: "u1", joinedAt: "2026-12-09T15:10:00Z", leftAt: "2026-12-09T15:26:00Z" },
    { _id: "c", sessionId: "s1", studentId: "u2", joinedAt: "2026-12-09T13:00:00Z", leftAt: "2026-12-09T13:30:00Z" },
    { _id: "d", sessionId: "s1", studentId: "u2", joinedAt: "2026-12-09T14:00:00Z" },
  ]);
  expect(merged).toEqual([
    { _id: "a", sessionId: "s1", studentId: "u1", joinedAt: "2026-12-09T13:40:00Z", leftAt: "2026-12-09T15:26:00Z", minutes: 36 },
    { _id: "c", sessionId: "s1", studentId: "u2", joinedAt: "2026-12-09T14:00:00Z", minutes: 30 },
  ]);
});

test("errors bound for logs lose connection strings, tokens and passwords", async () => {
  const { errorFields, redact } = await import("@/server/log");
  const e = new Error("connect failed mongodb+srv://feta:S3cret!@cluster0.abcd.mongodb.net/feta_lms?retryWrites=true");
  const fields = errorFields(e);
  expect(JSON.stringify(fields)).not.toContain("S3cret");
  expect(fields.detail).toContain("mongodb://…");
  expect(redact("Authorization: Bearer abc.def.ghi")).toBe("Authorization: Bearer …");
  expect(redact("url?password=hunter2&x=1")).toBe("url?password=…&x=1");
});

test("an empty site URL in .env means the default, not a crash", () => {
  const saved = { ...process.env };
  process.env = { ...saved, NEXT_PUBLIC_SITE_URL: "" };
  delete process.env.VERCEL_ENV;
  resetEnvCache();
  expect(env().NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  process.env = saved;
  resetEnvCache();
});

test("blank number and on/off settings in .env take their defaults instead of failing", () => {
  const saved = { ...process.env };
  process.env = { ...saved, SESSION_TTL_DAYS: "", OTP_MAX_ATTEMPTS: " ", SMTP_PORT: "", SMTP_SECURE: "", NEXT_PUBLIC_API_AUTH: "", APP_TIMEZONE: "" };
  delete process.env.VERCEL_ENV;
  resetEnvCache();
  expect(env()).toMatchObject({ SESSION_TTL_DAYS: 7, OTP_MAX_ATTEMPTS: 5, SMTP_PORT: 465, SMTP_SECURE: true, NEXT_PUBLIC_API_AUTH: false, APP_TIMEZONE: "Asia/Kolkata" });
  process.env = saved;
  resetEnvCache();
});
