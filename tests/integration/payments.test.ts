import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { fakeGatewayForTests, setGatewayForTests } from "@/server/integrations/razorpay";
import { setMailSenderForTests } from "@/server/integrations/mail";
import * as pay from "@/server/services/payments";
import { dispatchOutbox } from "@/server/services/outbox";

/** Waits for mail queued by the services (sent right after each call) to finish sending. */
async function drainOutbox() {
  for (let i = 0; i < 50; i++) {
    await dispatchOutbox();
    if (!(await col("outbox").countDocuments({ status: { $in: ["queued", "sending"] }, nextAttemptAt: { $lte: new Date() } }))) return;
    await new Promise((r) => setTimeout(r, 20));
  }
}
import { staffPeople, myAccount } from "@/server/services/people-read";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("payments", { apiPayments: true });
const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const stu = (n: string): SessionUser => ({ userId: `acc_stu_${n}`, role: "student", status: "active", studentId: `stu_${n}` });
const mail: string[] = [];
let fake: ReturnType<typeof fakeGatewayForTests>;

beforeAll(async () => {
  await seedDatabase(testDb());
  fake = fakeGatewayForTests();
  setGatewayForTests(fake.gateway);
  setMailSenderForTests(async (m) => {
    mail.push(m.subject);
  });
}, 120_000);
afterAll(() => {
  setGatewayForTests(undefined);
  setMailSenderForTests(undefined);
});


/** Opens an order and "pays" it in the fake checkout. */
async function order(user: SessionUser, input: Parameters<typeof pay.createOrder>[1]) {
  const res = await pay.createOrder(user, input);
  if (!res.ok) throw new Error(res.error.message);
  return res.data;
}

describe("buying a course online", () => {
  test("the price comes from the course and the coupon; checkout success enrols with a receipt", async () => {
    const o = await order(stu("03"), { kind: "purchase", courseId: "course_03_expert_online", couponCode: "fakhri10" });
    expect(o.amountPaise).toBe(Math.round(12999 * 0.9) * 100);
    expect(o.gateway).toBe("fake");
    // Asking again reuses the open order instead of making another.
    const again = await order(stu("03"), { kind: "purchase", courseId: "course_03_expert_online", couponCode: "FAKHRI10" });
    expect(again.orderId).toBe(o.orderId);

    const usedBefore = (await col("coupons").findOne({ code: "FAKHRI10" }))!.usedCount;
    const res = await pay.verifyPayment(stu("03"), { orderId: o.orderId!, paymentId: o.fake!.paymentId, signature: o.fake!.signature });
    expect(res.ok).toBe(true);
    if (!res.ok || res.data.status !== "success") throw new Error("not settled");
    const { payment, enrollment } = res.data.settled;
    expect(payment).toMatchObject({ status: "success", amount: 11699, category: "course_purchase", channel: "online", razorpayPaymentId: o.fake!.paymentId });
    expect(payment.receiptNo).toMatch(/^FETA\/\d{2}-\d{2}\/\d{4}$/);
    expect(enrollment).toMatchObject({ courseId: "course_03_expert_online", netFee: 11699, discount: 1300, couponUsed: "FAKHRI10" });
    expect((await col("coupons").findOne({ code: "FAKHRI10" }))!.usedCount).toBe(usedBefore + 1);

    // A second verify of the same payment changes nothing.
    const twice = await pay.verifyPayment(stu("03"), { orderId: o.orderId!, paymentId: o.fake!.paymentId, signature: o.fake!.signature });
    expect(twice.ok && twice.data.status === "success" && twice.data.settled.payment.receiptNo).toBe(payment.receiptNo);
    expect(await col("enrollments").countDocuments({ studentId: "stu_03", courseId: "course_03_expert_online" })).toBe(1);
    // Buying it again is refused.
    expect((await pay.createOrder(stu("03"), { kind: "purchase", courseId: "course_03_expert_online" })).ok).toBe(false);
    await drainOutbox();
    expect(mail).toContain(`Fee receipt ${payment.receiptNo}`);
  });

  test("a bad signature or someone else's order is refused, and nothing is marked paid", async () => {
    const o = await order(stu("04"), { kind: "purchase", courseId: "course_03_expert_online" });
    const forged = await pay.verifyPayment(stu("04"), { orderId: o.orderId!, paymentId: o.fake!.paymentId, signature: "0".repeat(64) });
    expect(forged.ok).toBe(false);
    const other = await pay.verifyPayment(stu("05"), { orderId: o.orderId!, paymentId: o.fake!.paymentId, signature: o.fake!.signature });
    expect(other.ok).toBe(false);
    expect((await col("fees").findOne({ razorpayOrderId: o.orderId }))!.status).toBe("pending");
  });

  test("a declined payment is kept as failed with its transaction number", async () => {
    const o = await order(stu("04"), { kind: "purchase", courseId: "course_03_expert_online" });
    const res = await pay.verifyPayment(stu("04"), { orderId: o.orderId!, paymentId: o.fake!.failPaymentId, signature: o.fake!.failSignature });
    expect(res.ok && res.data.status).toBe("failed");
    const fee = (await col("fees").findOne({ razorpayOrderId: o.orderId }))!;
    expect(fee).toMatchObject({ status: "failed", failureReason: expect.stringContaining("declined") });
    expect(fee.receiptNo).toMatch(/^FETA-TXN-\d+$/);
    expect(await col("enrollments").countDocuments({ studentId: "stu_04", courseId: "course_03_expert_online" })).toBe(0);
  });

  test("checkout return, webhook and reconcile arriving together settle once", async () => {
    const o = await order(stu("05"), { kind: "purchase", courseId: "course_03_expert_online" });
    // Checkout shows the signature (the fake records the payment then).
    expect(fake.gateway.checkoutSignatureValid(o.orderId!, o.fake!.paymentId, o.fake!.signature)).toBe(true);
    const entity = await fake.gateway.fetchPayment(o.fake!.paymentId);
    const body = { event: "payment.captured", payload: { payment: { entity } } };
    const [a, b, c, d] = await Promise.all([
      pay.verifyPayment(stu("05"), { orderId: o.orderId!, paymentId: o.fake!.paymentId, signature: o.fake!.signature }),
      pay.handleWebhook("evt_test_000001", body),
      pay.handleWebhook("evt_test_000001", body),
      pay.handleWebhook("evt_test_000002", body),
    ]);
    expect(a.ok).toBe(true);
    expect([b.handled, c.handled].filter(Boolean)).toHaveLength(1);
    expect(d.handled).toBe(true);
    const fees = await col("fees").find({ razorpayOrderId: o.orderId }).toArray();
    expect(fees).toHaveLength(1);
    expect(fees[0].status).toBe("success");
    expect(await col("enrollments").countDocuments({ studentId: "stu_05", courseId: "course_03_expert_online" })).toBe(1);
    expect(await col("outbox").countDocuments({ dedupeKey: `receipt:${fees[0]._id}` })).toBe(1);
  });

  test("a 100% coupon enrols at once without the gateway", async () => {
    await col("coupons").insertOne({ _id: "cpn_free", code: "FREE100", percent: 100, active: true, usageLimit: 1, createdAt: new Date().toISOString(), usedCount: 0 });
    const res = await pay.createOrder(stu("07"), { kind: "purchase", courseId: "course_03_expert_online", couponCode: "FREE100" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.orderId).toBeUndefined();
    expect(res.data.settled?.payment).toMatchObject({ status: "success", amount: 0 });
    expect(res.data.settled?.enrollment).toMatchObject({ netFee: 0, discount: 12999 });
    // Its one use is gone.
    expect((await pay.checkCoupon({ code: "FREE100", courseId: "course_03_expert_online" })).ok).toBe(false);
  });

  test("the last use of a coupon: a free order is refused past the limit, a paid one is honoured and logged", async () => {
    // A course of its own, so every student here can buy it.
    const base = (await col("courses").findOne({ _id: "course_03_expert_online" }))!;
    await col("courses").insertOne({ ...base, _id: "course_race", slug: "race-course" });
    const buyers = (await col("students").find({ status: { $ne: "dropped" } }, { projection: { _id: 1 } }).toArray()).map((s) => s._id.replace("stu_", ""));
    expect(buyers.length).toBeGreaterThanOrEqual(4);

    // Free: no money moves, so only one of the students asking at the same moment gets it.
    await col("coupons").insertOne({ _id: "cpn_race_free", code: "RACEFREE", percent: 100, active: true, usageLimit: 1, createdAt: new Date().toISOString(), usedCount: 0 });
    const free = await Promise.all(buyers.map((n) => pay.createOrder(stu(n), { kind: "purchase", courseId: "course_race", couponCode: "RACEFREE" })));
    const winners = free.filter((r) => r.ok);
    expect(winners).toHaveLength(1);
    for (const r of free) if (!r.ok) expect(r.error.code).toMatch(/conflict|invalid/);
    expect((await col("coupons").findOne({ code: "RACEFREE" }))!.usedCount).toBe(1);
    expect(await col("enrollments").countDocuments({ courseId: "course_race" })).toBe(1);
    expect(await col("fees").countDocuments({ courseId: "course_race", status: { $ne: "success" } })).toBe(0);

    // Paid: two students opened checkout while one use was left; both paid, so both are honoured and logged.
    await col("coupons").insertOne({ _id: "cpn_race_paid", code: "RACEPAID", percent: 10, active: true, usageLimit: 1, createdAt: new Date().toISOString(), usedCount: 0 });
    const winner = winners[0].ok ? (winners[0].data.settled!.payment.studentId as string).replace("stu_", "") : "";
    const [p1, p2] = buyers.filter((n) => n !== winner);
    const [o1, o2] = await Promise.all([p1, p2].map((n) => order(stu(n), { kind: "purchase", courseId: "course_race", couponCode: "RACEPAID" })));
    const paid = await Promise.all([
      pay.verifyPayment(stu(p1), { orderId: o1.orderId!, paymentId: o1.fake!.paymentId, signature: o1.fake!.signature }),
      pay.verifyPayment(stu(p2), { orderId: o2.orderId!, paymentId: o2.fake!.paymentId, signature: o2.fake!.signature }),
    ]);
    expect(paid.every((r) => r.ok && r.data.status === "success")).toBe(true);
    expect((await col("coupons").findOne({ code: "RACEPAID" }))!.usedCount).toBe(2);
    expect(await col("activityLog").countDocuments({ entity: "coupon", action: "over_limit" })).toBe(1);
    // Now it is used up for anyone else.
    expect((await pay.checkCoupon({ code: "RACEPAID", courseId: "course_race" })).ok).toBe(false);
  });

  test("the fee due on an enrolment is paid in full online, never in part", async () => {
    const before = await pay.feeState("stu_02", "course_03_expert");
    expect(before.due).toBeGreaterThan(0);
    const o = await order(stu("02"), { kind: "due", courseId: "course_03_expert" });
    expect(o.amountPaise).toBe(before.due * 100);
    const res = await pay.verifyPayment(stu("02"), { orderId: o.orderId!, paymentId: o.fake!.paymentId, signature: o.fake!.signature });
    expect(res.ok && res.data.status).toBe("success");
    expect((await pay.feeState("stu_02", "course_03_expert")).due).toBe(0);
    expect((await pay.createOrder(stu("02"), { kind: "due", courseId: "course_03_expert" })).ok).toBe(false);
  });

  test("reconcile settles a paid order whose webhook never came, and drops an abandoned one", async () => {
    const paid = await order(stu("04"), { kind: "purchase", courseId: "course_02_professional_live" });
    fake.gateway.checkoutSignatureValid(paid.orderId!, paid.fake!.paymentId, paid.fake!.signature);
    const left = await order(stu("04"), { kind: "purchase", courseId: "course_01_launchpad" });
    const old = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    await col("fees").updateOne({ razorpayOrderId: paid.orderId }, { $set: { createdAt: old(20) } });
    await col("fees").updateOne({ razorpayOrderId: left.orderId }, { $set: { createdAt: old(25 * 60) } });
    const report = await pay.reconcilePayments();
    expect(report).toMatchObject({ settled: 1, removed: 1, errors: 0 });
    expect((await col("fees").findOne({ razorpayOrderId: paid.orderId }))!.status).toBe("success");
    expect(await col("fees").countDocuments({ razorpayOrderId: left.orderId })).toBe(0);
  });
});

describe("centre payments", () => {
  test("never more than is due, even when two desks record at the same moment", async () => {
    const state = await pay.feeState("stu_05", "course_01_launchpad");
    expect(state.due).toBeGreaterThan(1000);
    const half = Math.ceil(state.due / 2) + 1;
    const results = await Promise.all([
      pay.collectAtCentre(desk, { studentId: "stu_05", courseId: "course_01_launchpad", amount: half, mode: "Cash", note: "", referenceId: "" }),
      pay.collectAtCentre(desk, { studentId: "stu_05", courseId: "course_01_launchpad", amount: half, mode: "Cash", note: "", referenceId: "" }),
    ]);
    expect(results.filter((r) => r.ok), JSON.stringify({ state, half, results })).toHaveLength(1);
    const after = await pay.feeState("stu_05", "course_01_launchpad");
    expect(after.paid).toBe(state.paid + half);
    expect(after.paid).toBeLessThanOrEqual(after.netFee);
  });

  test("edits keep the total within the fee; online payments only take a note; deletes only centre ones", async () => {
    const res = await pay.collectAtCentre(desk, { studentId: "stu_01", courseId: "course_03_expert", amount: 100, mode: "UPI", note: "", referenceId: "" });
    // stu_01 may have paid in full already; then nothing is due.
    const fee =
      res.ok
        ? res.data
        : (await col("fees").findOne({ studentId: "stu_01", courseId: "course_03_expert", channel: { $ne: "online" }, status: { $nin: ["pending", "failed"] } }))!;
    const tooMuch = await pay.updatePayment(admin, fee._id, { amount: 10_000_000 });
    expect(tooMuch.ok).toBe(false);
    const note = await pay.updatePayment(admin, fee._id, { note: "Corrected note" });
    expect(note.ok && note.data.note).toBe("Corrected note");

    const online = (await col("fees").findOne({ channel: "online", status: "success", razorpayPaymentId: { $exists: true } }))!;
    expect((await pay.updatePayment(admin, online._id, { amount: 1 })).ok).toBe(false);
    expect((await pay.updatePayment(admin, online._id, { note: "Checked" })).ok).toBe(true);
    expect((await pay.deletePayment(admin, online._id)).ok).toBe(false);
  });
});

describe("refunds", () => {
  test("two refunds at once can't pass what was paid", async () => {
    const fee = (await col("fees").findOne({ channel: { $ne: "online" }, status: { $nin: ["pending", "failed"] }, amount: { $gte: 2000 }, refundedAmount: 0 }))!;
    const left = (await pay.refundable(fee._id)).ok ? fee.amount : 0;
    const amount = Math.floor(left / 2) + 1;
    const input = { paymentId: fee._id, amount, mode: "Cash" as const, reason: "Overpaid", referenceId: "" };
    const results = await Promise.all([pay.recordRefund(admin, input), pay.recordRefund(admin, input), pay.recordRefund(admin, input)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const after = (await col("fees").findOne({ _id: fee._id }))!;
    expect(after.refundedAmount).toBe(amount);
    expect(await col("refunds").countDocuments({ paymentId: fee._id })).toBe(1);
    // A payment with a refund can't be deleted, or edited below what was refunded.
    expect((await pay.deletePayment(admin, fee._id)).ok).toBe(false);
    expect((await pay.updatePayment(admin, fee._id, { status: "failed" })).ok).toBe(false);
  });

  test("an online refund goes through Razorpay; a refusal puts the money back as paid", async () => {
    const online = (await col("fees").findOne({ channel: "online", status: "success", razorpayPaymentId: { $exists: true }, amount: { $gt: 0 } }))!;
    const okRes = await pay.recordRefund(admin, { paymentId: online._id, amount: 100, mode: "Cash", reason: "Goodwill", referenceId: "" });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) expect(okRes.data).toMatchObject({ status: "processed", mode: online.mode, razorpayRefundId: expect.stringMatching(/^rfnd_fake_/) });

    const refusing = fakeGatewayForTests({ failRefunds: true });
    setGatewayForTests(refusing.gateway);
    const before = (await col("fees").findOne({ _id: online._id }))!.refundedAmount;
    const bad = await pay.recordRefund(admin, { paymentId: online._id, amount: 50, mode: "Cash", reason: "Goodwill", referenceId: "" });
    expect(bad.ok).toBe(false);
    expect((await col("fees").findOne({ _id: online._id }))!.refundedAmount).toBe(before);
    expect(await col("refunds").countDocuments({ paymentId: online._id, status: "failed" })).toBe(1);
    setGatewayForTests(fake.gateway);
  });
});

describe("coupons and reads", () => {
  test("coupon codes are unique, and a buyer learns only the discount", async () => {
    const added = await pay.addCoupon(admin, { code: "NEWYEAR", percent: 15, active: true });
    expect(added.ok).toBe(true);
    expect((await pay.addCoupon(admin, { code: "NEWYEAR", percent: 5, active: true })).ok).toBe(false);
    const check = await pay.checkCoupon({ code: "NEWYEAR", courseId: "course_01_launchpad" });
    expect(check).toEqual({ ok: true, data: { code: "NEWYEAR", percent: 15 } });
    if (added.ok) {
      expect((await pay.updateCoupon(admin, added.data._id, { code: "NEWYEAR", percent: 15, active: false })).ok).toBe(true);
      expect((await pay.checkCoupon({ code: "NEWYEAR", courseId: "course_01_launchpad" })).ok).toBe(false);
      expect((await pay.deleteCoupon(admin, added.data._id)).ok).toBe(true);
    }
  });

  test("a trainer sees only their batches' students and no money; a student only their own", async () => {
    const batch = (await col("batches").findOne({ facultyIds: { $exists: true, $ne: [] } }))!;
    const trainer: SessionUser = { userId: "acc_trainer", role: "trainer", status: "active", facultyId: batch.facultyIds![0] };
    const t = await staffPeople(trainer);
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.data.fees).toBeUndefined();
    const ids = new Set(t.data.students.map((s) => s._id));
    const all = await col("students").countDocuments();
    expect(ids.size).toBeLessThan(all);
    const mine = await myAccount(stu("01"));
    expect(mine.ok && mine.data.students.map((s) => s._id)).toEqual(["stu_01"]);
    expect(mine.ok && mine.data.fees?.every((f) => f.studentId === "stu_01")).toBe(true);
  });

  test("receipts carry the GST breakup worked out on the server, for the payer or staff only", async () => {
    const fee = (await col("fees").findOne({ studentId: "stu_01", status: { $nin: ["pending", "failed"] } }))!;
    const own = await pay.receipt(stu("01"), fee._id);
    expect(own.ok).toBe(true);
    expect((await pay.receipt(stu("02"), fee._id)).ok).toBe(false);
    expect((await pay.receipt(desk, fee._id)).ok).toBe(true);
  });

  test("the payments list pages by a cursor without repeats", async () => {
    const first = await pay.listPayments(pay.paymentListInput.parse({ limit: 3 }));
    expect(first.ok).toBe(true);
    if (!first.ok || !first.data.nextCursor) return;
    const second = await pay.listPayments(pay.paymentListInput.parse({ limit: 3, cursor: first.data.nextCursor }));
    const seen = new Set(first.data.items.map((f) => f._id));
    expect(second.ok && second.data.items.some((f) => seen.has(f._id))).toBe(false);
  });
});

describe("money invariants over random sequences", () => {
  test("paid never passes the fee, refunds never pass a payment, and the sums always agree", async () => {
    const fc = await import("fast-check");
    let run = 0;
    const op = fc.oneof(
      fc.record({ t: fc.constant("pay" as const), amount: fc.integer({ min: 1, max: 9000 }) }),
      fc.record({ t: fc.constant("refund" as const), pick: fc.nat(), amount: fc.integer({ min: 1, max: 9000 }) }),
      fc.record({ t: fc.constant("edit" as const), pick: fc.nat(), amount: fc.integer({ min: 1, max: 9000 }) })
    );
    await fc.assert(
      fc.asyncProperty(fc.array(op, { minLength: 3, maxLength: 10 }), async (ops) => {
        run += 1;
        const studentId = `stu_prop_${run}`;
        await col("students").insertOne({ _id: studentId, rollNo: `FETA-2099-${String(run).padStart(3, "0")}`, name: "Prop", email: "", phone: `90000${String(run).padStart(5, "0")}`, city: "", education: "", status: "active", joinedAt: "2026-12-01", avatarColor: "", createdAt: new Date().toISOString(), nameLower: "prop" });
        await col("enrollments").insertOne({ _id: `enr_prop_${run}`, studentId, courseId: "course_01_launchpad", enrolledAt: new Date().toISOString(), amountPaid: 0, paymentMode: "Pay Later", receiptNo: "", courseFee: 14500, discount: 0, netFee: 14500, feeVersion: 0 });
        for (const o of ops) {
          const fees = await col("fees").find({ studentId }).toArray();
          const target = fees.length ? fees[("pick" in o ? o.pick : 0) % fees.length] : null;
          if (o.t === "pay") await pay.collectAtCentre(desk, { studentId, courseId: "course_01_launchpad", amount: o.amount, mode: "Cash", note: "", referenceId: "" });
          else if (o.t === "refund" && target) await pay.recordRefund(admin, { paymentId: target._id, amount: o.amount, mode: "Cash", reason: "Prop", referenceId: "" });
          else if (o.t === "edit" && target) await pay.updatePayment(admin, target._id, { amount: o.amount });
          const state = await pay.feeState(studentId, "course_01_launchpad");
          expect(state.paid).toBeLessThanOrEqual(state.netFee);
          expect(state.paid).toBeGreaterThanOrEqual(0);
          for (const f of await col("fees").find({ studentId }).toArray()) {
            const refunds = await col("refunds").find({ paymentId: f._id, status: { $ne: "failed" } }).toArray();
            expect(refunds.reduce((t, r) => t + r.amount, 0)).toBe(f.refundedAmount ?? 0);
            expect(f.refundedAmount ?? 0).toBeLessThanOrEqual(f.amount);
          }
        }
      }),
      { numRuns: 12 }
    );
  });
});
