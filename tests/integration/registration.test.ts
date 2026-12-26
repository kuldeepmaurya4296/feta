import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { issueCode } from "@/server/auth/otp";
import { registrationSignIn } from "@/server/auth/sign-in";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { setMailSenderForTests } from "@/server/integrations/mail";
import { registrationCodeKey, requestOtp } from "@/server/services/auth";
import { dispatchOutbox } from "@/server/services/outbox";
import { assignBatch, enrollStudent, registerAtCentre, registerOnline, registrationInput } from "@/server/services/registration";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("registration", { apiPayments: true });
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const sent: { to: string; subject: string; text: string }[] = [];

beforeAll(async () => {
  await seedDatabase(testDb());
  setMailSenderForTests(async (m) => {
    sent.push(m);
  });
}, 120_000);
afterAll(() => setMailSenderForTests(undefined));

const consent = { acceptedAt: "2000-01-01T00:00:00Z", policyVersion: "2026-10", recordedBy: "self" as const };
let n = 0;
/** A fresh visitor each time: new phone and email. */
function form(over: Record<string, unknown> = {}) {
  n += 1;
  return registrationInput.parse({
    name: `Test Student ${n}`,
    email: `visitor${n}@example.com`,
    phone: `98${String(76500000 + n).padStart(8, "0")}`,
    batchId: "batch_feta_03",
    courseId: "course_01_launchpad",
    totalFee: 14500,
    initialPayment: 0,
    paymentMode: "UPI",
    channel: "online",
    consent,
    ...over,
  });
}

async function codeFor(email: string) {
  return issueCode({ identifier: registrationCodeKey("email", email), purpose: "registration" });
}

describe("website registration (decision G)", () => {
  test("needs the code sent to the same email; a wrong or missing code changes nothing", async () => {
    const f = form();
    const before = await col("students").countDocuments();
    expect((await registerOnline({ ...f, contactCode: "" })).ok).toBe(false);
    await codeFor(f.email);
    const wrong = await registerOnline({ ...f, contactCode: "000000" });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.error.field).toBe("code");
    // A code for another email doesn't work for this one.
    const other = form();
    const otherCode = await codeFor(other.email);
    expect((await registerOnline({ ...f, contactCode: otherCode })).ok).toBe(false);
    expect(await col("students").countDocuments()).toBe(before);
  });

  test("creates the student, the login and the enrolment with the seat, and signs in once with the token", async () => {
    const f = form();
    const seatsBefore = (await col("batches").findOne({ _id: "batch_feta_03" }))!.seatsTaken;
    const res = await registerOnline({ ...f, contactCode: await codeFor(f.email) });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { student, enrollment, signInToken, paymentPending } = res.data;
    expect(student.rollNo).toMatch(/^FETA-\d{4}-\d{3}$/);
    expect(student).not.toHaveProperty("nameLower");
    expect(enrollment).toMatchObject({ courseId: "course_01_launchpad", batchId: "batch_feta_03", amountPaid: 0, paymentMode: "Pay Later", netFee: 14500 });
    expect(paymentPending).toBe(false);
    expect((await col("batches").findOne({ _id: "batch_feta_03" }))!.seatsTaken).toBe(seatsBefore + 1);
    const user = await col("users").findOne({ studentId: student._id });
    expect(user).toMatchObject({ role: "student", status: "active", emailVerified: true, email: f.email });
    expect(user).not.toHaveProperty("passwordHash");

    const first = await registrationSignIn({ token: signInToken }, "203.0.113.9");
    expect(first.ok).toBe(true);
    // The token works once.
    expect((await registrationSignIn({ token: signInToken }, "203.0.113.9")).ok).toBe(false);
    expect((await registrationSignIn({ token: "nonsense" }, "203.0.113.9")).ok).toBe(false);

    // The welcome email and the batch email are queued with the registration and sent by the dispatcher.
    for (let i = 0; i < 50 && (await col("outbox").countDocuments({ status: { $in: ["queued", "sending"] } })); i++) {
      await dispatchOutbox();
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(sent.filter((m) => m.to === f.email).map((m) => m.subject)).toEqual(expect.arrayContaining([expect.stringContaining("Welcome"), expect.stringContaining("batch")]));
  });

  test("a recorded course isn't enrolled until it is paid, and needs the full fee", async () => {
    const half = form({ courseId: "course_03_expert_online", batchId: "", totalFee: 12999, initialPayment: 5000 });
    expect((await registerOnline({ ...half, contactCode: await codeFor(half.email) })).ok).toBe(false);
    const f = form({ courseId: "course_03_expert_online", batchId: "", totalFee: 12999, initialPayment: 12999 });
    const res = await registerOnline({ ...f, contactCode: await codeFor(f.email) });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.enrollment).toBeUndefined();
    expect(res.data.paymentPending).toBe(true);
    expect(await col("enrollments").countDocuments({ studentId: res.data.student._id })).toBe(0);
    expect(await col("fees").countDocuments({ studentId: res.data.student._id })).toBe(0);
  });

  test("the fee comes from the course, and money can't be recorded through the website form", async () => {
    const f = form({ totalFee: 1 });
    expect((await registerOnline({ ...f, contactCode: await codeFor(f.email) })).ok).toBe(false);
    const part = form({ initialPayment: 5000 });
    const res = await registerOnline({ ...part, contactCode: await codeFor(part.email) });
    expect(res.ok).toBe(false);
  });

  test("a registered phone or email is refused without telling the visitor the roll number", async () => {
    const f = form({ phone: "9826011234", email: "aarav.sharma@example.com" });
    const res = await registerOnline({ ...f, contactCode: await codeFor(f.email) });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("conflict");
      expect(res.error.message).not.toMatch(/FETA-\d{4}/);
    }
  });

  test("the code request goes to the typed email and can't be repeated at once", async () => {
    const res = await requestOtp({ identifier: "new.person@example.com", channel: "email", purpose: "registration" }, "198.51.100.7");
    expect(res.ok).toBe(true);
    expect(sent.at(-1)?.to).toBe("new.person@example.com");
    const again = await requestOtp({ identifier: "new.person@example.com", channel: "email", purpose: "registration" }, "198.51.100.7");
    expect(again.ok).toBe(false);
    expect((await requestOtp({ identifier: "FETA-2026-001", channel: "email", purpose: "registration" }, "198.51.100.7")).ok).toBe(false);
  });
});

describe("seats", () => {
  test("of many people taking the last seats at once, only as many as there are seats get in", async () => {
    await col("batches").insertOne({
      _id: "batch_tiny",
      name: "Tiny Batch",
      code: "FETA-T1",
      startDate: "2027-01-10",
      endDate: "2027-03-10",
      timing: "10 AM",
      capacity: 2,
      status: "upcoming",
      assignedCourseIds: ["course_01_launchpad"],
      createdAt: new Date().toISOString(),
      seatsTaken: 0,
    });
    const forms = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const f = form({ batchId: "batch_tiny" });
        return { ...f, contactCode: await codeFor(f.email) };
      })
    );
    const results = await Promise.all(forms.map((f) => registerOnline(f)));
    const won = results.filter((r) => r.ok).length;
    expect(won).toBe(2);
    for (const r of results.filter((x) => !x.ok)) if (!r.ok) expect(r.error.code).toBe("conflict");
    expect((await col("batches").findOne({ _id: "batch_tiny" }))!.seatsTaken).toBe(2);
    expect(await col("enrollments").countDocuments({ batchId: "batch_tiny" })).toBe(2);
  });

  test("moving a student frees the old seat and takes the new one; a full batch refuses", async () => {
    const f = form({ batchId: "" });
    const res = await registerOnline({ ...f, contactCode: await codeFor(f.email) });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const enr = res.data.enrollment!;
    const full = await assignBatch(desk, enr._id, "batch_tiny", "req-1");
    expect(full.ok).toBe(false);
    const before = (await col("batches").findOne({ _id: "batch_feta_03" }))!.seatsTaken;
    expect((await assignBatch(desk, enr._id, "batch_feta_03", "req-2")).ok).toBe(true);
    expect((await col("batches").findOne({ _id: "batch_feta_03" }))!.seatsTaken).toBe(before + 1);
    expect((await assignBatch(desk, enr._id, "", "req-3")).ok).toBe(true);
    expect((await col("batches").findOne({ _id: "batch_feta_03" }))!.seatsTaken).toBe(before);
    // A batch that doesn't teach the course is refused.
    expect((await assignBatch(desk, enr._id, "batch_feta_01", "req-4")).ok).toBe(false);
  });
});

describe("centre registration and enrolment", () => {
  test("staff register with a first payment: receipt with the financial-year number, no code needed", async () => {
    const f = form({ channel: "centre", initialPayment: 5000, paymentMode: "Cash" });
    const res = await registerAtCentre(desk, f);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.payment).toMatchObject({ amount: 5000, status: "success", channel: "centre", category: "registration", mode: "Cash" });
    expect(res.data.receiptNo).toMatch(/^FETA\/\d{2}-\d{2}\/\d{4}$/);
    expect(res.data.enrollment).toMatchObject({ amountPaid: 5000, receiptNo: res.data.receiptNo });
    const user = await col("users").findOne({ studentId: res.data.student._id });
    expect(user?.emailVerified).toBe(false);
    expect(await col("activityLog").countDocuments({ entityId: res.data.student._id, action: "registered" })).toBe(1);
  });

  test("staff see the roll number of a duplicate; enrolling twice in one course is refused", async () => {
    const dup = await registerAtCentre(desk, form({ channel: "centre", phone: "9826011234" }));
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error.message).toMatch(/FETA-\d{4}-\d{3}/);
    const first = await enrollStudent(desk, { studentId: "stu_03", courseId: "course_03_expert_online", netFee: 10000 });
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.data).toMatchObject({ discount: 2999, netFee: 10000, paymentMode: "Pay Later" });
    const again = await enrollStudent(desk, { studentId: "stu_03", courseId: "course_03_expert_online", netFee: 10000 });
    expect(again.ok).toBe(false);
    expect((await enrollStudent(desk, { studentId: "stu_01", courseId: "course_01_launchpad", netFee: 99999 })).ok).toBe(false);
  });

  test("an ID proof is kept only as an upload link or a small photo or PDF", async () => {
    const idProof = { kind: "id_proof" as const, idType: "aadhaar" as const, label: "Aadhaar", fileName: "a.png" };
    const bad = form({ channel: "centre", idProof: { ...idProof, url: "javascript:alert(1)" } });
    const refused = await registerAtCentre(desk, bad);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toMatchObject({ code: "invalid", field: "idProof" });
    const good = form({ channel: "centre", idProof: { ...idProof, url: "data:image/png;base64,iVBORw0KGgo=" } });
    const res = await registerAtCentre(desk, good);
    expect(res.ok).toBe(true);
  });
});
