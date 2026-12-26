import { describe, expect, test } from "vitest";
import { initialAccounts, initialBatches, initialStudents } from "@/data";
import { verifyPassword } from "@/server/auth/password";
import { inLine, withTransaction } from "@/server/db/client";
import { col } from "@/server/db/collections";
import { nextNumber, nextSeq } from "@/server/db/counters";
import { ensureIndexes, INDEXES } from "@/server/db/indexes";
import { seedDatabase } from "@/server/db/seed";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("database");

describe("indexes", () => {
  test("every planned index exists, and running again changes nothing", async () => {
    await ensureIndexes(testDb());
    await ensureIndexes(testDb());
    for (const [name, defs] of Object.entries(INDEXES)) {
      const existing = await testDb().collection(name).indexes();
      // +1 for the built-in _id index.
      expect(existing.length, name).toBe((defs?.length ?? 0) + 1);
    }
  });
});

describe("seed", () => {
  test("loads the demo data, twice without duplicates", async () => {
    const first = await seedDatabase(testDb(), { reset: true });
    const second = await seedDatabase(testDb());
    expect(second).toEqual(first);
    expect(await col("students", testDb()).countDocuments()).toBe(initialStudents.length);
    expect(await col("users", testDb()).countDocuments()).toBe(initialAccounts.length);
    expect(await col("settings", testDb()).countDocuments()).toBe(4);
  });

  test("users get real password hashes; nothing the browser had is kept as-is", async () => {
    const admin = await col("users", testDb()).findOne({ role: "admin" });
    expect(admin?.passwordHash).toMatch(/^scrypt\$1\$/);
    expect(await verifyPassword("feta@123", admin?.passwordHash)).toBe(true);
    expect(await verifyPassword("wrong", admin?.passwordHash)).toBe(false);
    expect(admin?.tokenVersion).toBe(0);
    expect(admin?.createdAt).toBeInstanceOf(Date);
  });

  test("phones are 10 digits and emails lowercase, so unique indexes catch duplicates", async () => {
    const students = await col("students", testDb()).find({}, { projection: { phone: 1, email: 1, nameLower: 1 } }).toArray();
    for (const s of students) {
      expect(s.phone).toMatch(/^\d{10}$/);
      expect(s.email).toBe(s.email.toLowerCase());
      expect(s.nameLower).toBe(s.nameLower.toLowerCase());
    }
    const [one] = students;
    await expect(col("students", testDb()).insertOne({ ...(await col("students", testDb()).findOne({ _id: one._id }))!, _id: "dup", rollNo: "FETA-DUP" })).rejects.toMatchObject({ code: 11000 });
  });

  test("batches carry seatsTaken and coupons usedCount", async () => {
    const batches = await col("batches", testDb()).find().toArray();
    expect(batches).toHaveLength(initialBatches.length);
    for (const b of batches) expect(b.seatsTaken).toBeGreaterThanOrEqual(0);
    for (const c of await col("coupons", testDb()).find().toArray()) {
      expect(c.code).toBe(c.code.toUpperCase());
      expect(typeof c.usedCount).toBe("number");
    }
  });

  test("new numbers continue after the seeded ones", async () => {
    const maxRoll = Math.max(...initialStudents.filter((s) => s.rollNo.startsWith("FETA-2026-")).map((s) => Number(s.rollNo.slice(10))));
    const roll = await nextNumber("roll", "2026", { db: testDb() });
    expect(roll).toBe(`FETA-2026-${String(maxRoll + 1).padStart(3, "0")}`);
  });

  test("the production database name is refused", async () => {
    const prod = testDb().client.db("feta_lms");
    await expect(seedDatabase(prod)).rejects.toThrow(/production/);
  });
});

describe("counters and transactions", () => {
  test("50 parallel requests get 50 different numbers", async () => {
    const seqs = await Promise.all(Array.from({ length: 50 }, () => nextSeq("race-test", { db: testDb() })));
    expect(new Set(seqs).size).toBe(50);
    expect(Math.max(...seqs)).toBe(50);
  });

  test("a transaction commits all or nothing (Atlas-style replica set)", async () => {
    await withTransaction(async (session) => {
      await col("counters", testDb()).insertOne({ _id: "tx-ok", seq: 1 }, { session });
      await nextSeq("tx-ok-2", { session, db: testDb() });
    });
    expect(await col("counters", testDb()).countDocuments({ _id: { $in: ["tx-ok", "tx-ok-2"] } })).toBe(2);

    await expect(
      withTransaction(async (session) => {
        await col("counters", testDb()).insertOne({ _id: "tx-rolled-back", seq: 1 }, { session });
        await nextSeq("tx-rolled-back-2", { session, db: testDb() });
        throw new Error("payment failed half way");
      })
    ).rejects.toThrow("payment failed half way");
    expect(await col("counters", testDb()).countDocuments({ _id: { $in: ["tx-rolled-back", "tx-rolled-back-2"] } })).toBe(0);
  });

  test("numbered transactions wait in line: 30 at once get gap-free numbers without aborts", async () => {
    const status = async () => ((await testDb().admin().command({ serverStatus: 1 })) as { transactions: { totalAborted: number } }).transactions.totalAborted;
    const abortedBefore = await status();
    const numbers = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        withTransaction(
          async (session) => {
            const n = await nextSeq("line-test", { session, db: testDb() });
            // Some work after taking the number, as a payment does, keeps the counter locked a while.
            await col("counters", testDb()).insertOne({ _id: `line-test-${i}`, seq: n }, { session });
            return n;
          },
          { inLine: "numbers" }
        )
      )
    );
    expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect((await status()) - abortedBefore).toBe(0);
  });

  test("a failed transaction doesn't block the line", async () => {
    const failed = withTransaction(async () => Promise.reject(new Error("declined")), { inLine: "numbers" });
    const next = withTransaction(async (session) => nextSeq("line-after-fail", { session, db: testDb() }), { inLine: "numbers" });
    await expect(failed).rejects.toThrow("declined");
    await expect(next).resolves.toBe(1);
  });

  test("inLine runs work one at a time, in order", async () => {
    const order: string[] = [];
    let running = 0;
    const job = (name: string, ms: number) =>
      inLine("order-test", async () => {
        running++;
        expect(running).toBe(1);
        order.push(`start ${name}`);
        await new Promise((r) => setTimeout(r, ms));
        order.push(`end ${name}`);
        running--;
      });
    await Promise.all([job("a", 20), job("b", 1), job("c", 5)]);
    expect(order).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"]);
  });
});
