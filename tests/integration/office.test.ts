import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { setR2ForTests, type R2Like } from "@/server/integrations/r2";
import * as office from "@/server/services/office";
import * as settings from "@/server/services/office-settings";
import { dashboard, student360 } from "@/server/services/staff-reads";
import { setupTestDatabase } from "./db";

/** M6 services: student editing and deletion, batches, trainers, staff logins, enquiries, settings, privacy, reads. */
const testDb = setupTestDatabase("office", { apiAdmin: true });
const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const trainer = (n: string): SessionUser => ({ userId: `acc_fac_${n}`, role: "trainer", status: "active", facultyId: `fac_${n}` });
const stu = (n: string): SessionUser => ({ userId: `acc_stu_${n}`, role: "student", status: "active", studentId: `stu_${n}` });
const removed: string[] = [];
const fakeR2: R2Like = {
  presignPut: async () => "https://r2.test/put",
  presignGet: async () => "https://r2.test/get",
  head: async () => null,
  firstBytes: async () => null,
  remove: async (key) => {
    removed.push(key);
  },
  put: async () => {},
};
let hexSeq = 0;
const hexId = () => (++hexSeq).toString(16).padStart(24, "0");
async function idProofUpload(uploadedBy: string, ownerId?: string) {
  const _id = hexId();
  await col("uploads").insertOne({ _id, key: `id-proof/${_id}.pdf`, purpose: "id-proof", ownerType: "student", ...(ownerId ? { ownerId } : {}), contentType: "application/pdf", size: 10, status: "complete", uploadedBy, createdAt: new Date() });
  return _id;
}
const idProof = (url: string) => ({ kind: "id_proof" as const, idType: "aadhaar" as const, label: "Aadhaar", url, fileName: "aadhaar.pdf" });
const tokenVersion = async (id: string) => (await col("users").findOne({ _id: id }, { projection: { tokenVersion: 1 } }))?.tokenVersion ?? 0;

beforeAll(async () => {
  await seedDatabase(testDb());
  setR2ForTests(fakeR2);
}, 120_000);
afterAll(() => setR2ForTests(undefined));

describe("inputs are strict", () => {
  test("every patch refuses fields it doesn't list (mass assignment)", () => {
    expect(office.studentPatchInput.safeParse({ rollNo: "X" }).success).toBe(false);
    expect(office.studentPatchInput.safeParse({ adminNotes: [] }).success).toBe(false);
    expect(office.batchPatch.safeParse({ seatsTaken: 0 }).success).toBe(false);
    expect(office.facultyPatch.safeParse({ _id: "fac_x" }).success).toBe(false);
    expect(office.accountPatch.safeParse({ passwordHash: "x" }).success).toBe(false);
    expect(office.accountPatch.safeParse({ role: "student" }).success).toBe(false);
    expect(office.accountPatch.safeParse({ tokenVersion: 9 }).success).toBe(false);
    expect(office.enquiryPatch.safeParse({ createdAt: "x" }).success).toBe(false);
    expect(settings.academyInput.safeParse({ logo: "x" }).success).toBe(false);
    expect(settings.notificationInput.safeParse({ email: { sender: "a", configured: true } }).success).toBe(false);
    expect(office.consentInput.safeParse({ acceptedAt: new Date().toISOString(), policyVersion: "1", recordedBy: "self", extra: 1 }).success).toBe(false);
  });
});

describe("students", () => {
  test("front desk edits a student; the login follows; another student's phone is refused", async () => {
    const res = await office.updateStudent(desk, "stu_02", { name: "Renamed Two", city: "Pune" });
    expect(res).toMatchObject({ ok: true, data: { name: "Renamed Two", city: "Pune" } });
    expect(await col("users").findOne({ studentId: "stu_02" })).toMatchObject({ name: "Renamed Two" });
    const other = await col("students").findOne({ _id: "stu_01" });
    expect(await office.updateStudent(desk, "stu_02", { phone: other!.phone })).toMatchObject({ ok: false, error: { code: "conflict", field: "phone" } });
    expect(await office.updateStudent(desk, "stu_02", { email: "ADMIN@learnatfeta.com" })).toMatchObject({ ok: false, error: { code: "conflict", field: "email" } });
    expect(await office.updateStudent(desk, "stu_02", {})).toMatchObject({ ok: false, error: { code: "invalid" } });
  });

  test("a trainer can't edit students; a student can't edit anyone", async () => {
    expect(await office.updateStudent(trainer("01"), "stu_01", { city: "X" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.updateStudent(stu("01"), "stu_01", { city: "X" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.addStudentNote(trainer("01"), "stu_01", { text: "hi" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  test("dropping a student switches off their login and ends their sessions", async () => {
    const before = await tokenVersion("acc_stu_05");
    expect(await office.updateStudent(admin, "stu_05", { status: "dropped" })).toMatchObject({ ok: true });
    expect(await col("users").findOne({ _id: "acc_stu_05" })).toMatchObject({ status: "disabled" });
    expect(await tokenVersion("acc_stu_05")).toBe(before + 1);
    await office.updateStudent(admin, "stu_05", { status: "active" });
    expect(await col("users").findOne({ _id: "acc_stu_05" })).toMatchObject({ status: "active" });
  });

  test("notes go newest first and need students.edit", async () => {
    await office.addStudentNote(desk, "stu_03", { text: "First" });
    const res = await office.addStudentNote(desk, "stu_03", { text: "Second" });
    const notes = (await col("students").findOne({ _id: "stu_03" }))!.adminNotes!;
    expect(notes[0]).toMatchObject({ text: "Second" });
    expect(res.ok).toBe(true);
  });

  test("ID proof: own upload only, replaced file leaves storage, checked proof is locked for the student", async () => {
    const mine = await idProofUpload("acc_stu_04");
    const someoneElse = await idProofUpload("acc_stu_03");
    expect(await office.addDocument(stu("04"), "stu_04", idProof(`/api/v1/files/${someoneElse}`))).toMatchObject({ ok: false, error: { field: "url" } });
    expect(await office.addDocument(stu("04"), "stu_03", idProof(`/api/v1/files/${mine}`))).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.addDocument(stu("04"), "stu_04", idProof("https://evil.example/x.pdf"))).toMatchObject({ ok: false, error: { field: "url" } });
    const first = await office.addDocument(stu("04"), "stu_04", idProof(`/api/v1/files/${mine}`));
    expect(first.ok).toBe(true);
    const second = await idProofUpload("acc_stu_04");
    removed.length = 0;
    const res = await office.addDocument(stu("04"), "stu_04", idProof(`/api/v1/files/${second}`));
    expect(res.ok && res.data.documents?.filter((d) => d.kind === "id_proof")).toHaveLength(1);
    expect(removed).toEqual([`id-proof/${mine}.pdf`]);
    expect(await col("uploads").findOne({ _id: mine })).toBeNull();
    const doc = res.ok ? res.data.documents![0] : null;
    expect(await office.verifyDocument(stu("04"), "stu_04", doc!._id)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.verifyDocument(desk, "stu_04", doc!._id)).toMatchObject({ ok: true });
    const third = await idProofUpload("acc_stu_04");
    expect(await office.addDocument(stu("04"), "stu_04", idProof(`/api/v1/files/${third}`))).toMatchObject({ ok: false, error: { code: "forbidden" } });
    removed.length = 0;
    expect(await office.removeDocument(desk, "stu_04", doc!._id)).toMatchObject({ ok: true });
    expect(removed).toEqual([`id-proof/${second}.pdf`]);
  });

  test("consent recorded by staff is always marked as staff", async () => {
    const res = await office.recordConsent(desk, "stu_03", { acceptedAt: new Date().toISOString(), policyVersion: "2026-12", recordedBy: "self" });
    expect(res.ok && res.data.consent).toMatchObject({ recordedBy: "staff", policyVersion: "2026-12" });
  });

  test("deleting needs students.delete; it removes their records, login and files and keeps the privacy record", async () => {
    expect(await office.deleteStudent(desk, "stu_06")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const file = await idProofUpload("acc_stu_06", "stu_06");
    await col("privacyRequests").insertOne({ _id: "pr_keep", studentId: "stu_06", type: "deletion", status: "open", createdAt: new Date().toISOString() } as never);
    removed.length = 0;
    const res = await office.deleteStudent(admin, "stu_06");
    expect(res).toMatchObject({ ok: true, data: { removedFiles: 1 } });
    expect(removed).toEqual([`id-proof/${file}.pdf`]);
    expect(await col("students").findOne({ _id: "stu_06" })).toBeNull();
    expect(await col("users").countDocuments({ studentId: "stu_06" })).toBe(0);
    for (const name of ["enrollments", "fees", "attendance", "lessonProgress", "quizAttempts", "certificates"] as const)
      expect(await col(name).countDocuments({ studentId: "stu_06" } as never), name).toBe(0);
    expect(await col("privacyRequests").findOne({ _id: "pr_keep" })).not.toBeNull();
    expect(await col("activityLog").findOne({ entityId: "stu_06", action: "deleted" })).not.toBeNull();
  });
});

describe("batches and trainers", () => {
  const batch = { name: "Weekend Smoke", code: "SMK-01", startDate: "2027-01-10", endDate: "2027-04-10", capacity: 20, status: "upcoming" as const, timing: "" };

  test("batch setup is admin only; codes are unique; dates and links are checked", async () => {
    expect(await office.addBatch(desk, batch)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const res = await office.addBatch(admin, batch);
    expect(res.ok && "seatsTaken" in res.data).toBe(false);
    expect(await office.addBatch(admin, batch)).toMatchObject({ ok: false, error: { code: "conflict", field: "code" } });
    expect(await office.addBatch(admin, { ...batch, code: "SMK-02", endDate: "2027-01-01" })).toMatchObject({ ok: false, error: { field: "endDate" } });
    expect(await office.addBatch(admin, { ...batch, code: "SMK-03", assignedCourseIds: ["course_nope"] })).toMatchObject({ ok: false, error: { field: "assignedCourseIds" } });
    const id = res.ok ? res.data._id : "";
    expect(await office.updateBatch(admin, id, { endDate: "2027-01-01" })).toMatchObject({ ok: false, error: { field: "endDate" } });
    expect(await office.deleteBatch(admin, id)).toMatchObject({ ok: true });
  });

  test("seats can't go below the students holding one; a course students take can't be removed", async () => {
    const b = await col("batches").findOne({ _id: "batch_feta_01" });
    expect(await office.updateBatch(admin, "batch_feta_01", { capacity: Math.max(1, (b!.seatsTaken ?? 1) - 1) })).toMatchObject({ ok: false, error: { field: "capacity" } });
    expect(await office.updateBatch(admin, "batch_feta_01", { assignedCourseIds: [] })).toMatchObject({ ok: false, error: { field: "assignedCourseIds" } });
  });

  test("removing a trainer hands their batches over, switches off their login and ends their sessions", async () => {
    expect(await office.deleteFaculty(desk, "fac_02", {})).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.deleteFaculty(admin, "fac_02", { reassignToId: "fac_02" })).toMatchObject({ ok: false, error: { field: "reassignToId" } });
    const had = await col("batches").countDocuments({ facultyIds: "fac_02" });
    const before = await tokenVersion("acc_fac_02");
    expect(await office.deleteFaculty(admin, "fac_02", { reassignToId: "fac_01" })).toMatchObject({ ok: true });
    expect(await col("batches").countDocuments({ facultyIds: "fac_02" })).toBe(0);
    if (had) expect(await col("batches").countDocuments({ facultyIds: "fac_01" })).toBeGreaterThan(0);
    expect(await col("users").findOne({ _id: "acc_fac_02" })).toMatchObject({ status: "disabled" });
    expect(await tokenVersion("acc_fac_02")).toBe(before + 1);
  });
});

describe("staff logins", () => {
  const newDesk = { role: "front_desk" as const, name: "Desk Two", email: "desk2@learnatfeta.com", phone: "9876500011", password: "Strong-pass-2026!" };

  test("only admins manage logins; no hash is ever returned; contacts are unique", async () => {
    expect(await office.addStaffAccount(desk, newDesk)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const res = await office.addStaffAccount(admin, newDesk);
    expect(res.ok && Object.keys(res.data)).not.toContain("passwordHash");
    expect((await col("users").findOne({ email: "desk2@learnatfeta.com" }))?.passwordHash).toMatch(/^scrypt/);
    expect(await office.addStaffAccount(admin, { ...newDesk, phone: "9876500012" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await office.addStaffAccount(admin, { ...newDesk, email: "desk3@learnatfeta.com", phone: "9876500013", password: "password123" })).toMatchObject({ ok: false, error: { field: "password" } });
  });

  test("no own role change, no student logins, a role change or switch-off ends sessions", async () => {
    expect(await office.updateAccount(admin, "acc_admin", { role: "front_desk" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.updateAccount(admin, "acc_stu_01", { name: "X" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.setAccountStatus(admin, "acc_stu_01", { status: "disabled" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.setAccountStatus(admin, "acc_admin", { status: "disabled" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const id = (await col("users").findOne({ email: "desk2@learnatfeta.com" }))!._id;
    const v = await tokenVersion(id);
    expect(await office.updateAccount(admin, id, { role: "admin" })).toMatchObject({ ok: true, data: { role: "admin" } });
    expect(await tokenVersion(id)).toBe(v + 1);
    expect(await office.setAccountStatus(admin, id, { status: "disabled" })).toMatchObject({ ok: true });
    expect(await tokenVersion(id)).toBe(v + 2);
  });

  test("the last active admin can't be switched off or moved to another role", async () => {
    const other: SessionUser = { userId: "acc_admin_2", role: "admin", status: "active" };
    await col("users").insertOne({ _id: "acc_admin_2", role: "admin", name: "Admin Two", email: "admin2@learnatfeta.com", phone: "9876500099", status: "active", tokenVersion: 0, createdAt: new Date(), updatedAt: new Date() } as never);
    await col("users").updateMany({ role: "admin", _id: { $nin: ["acc_admin", "acc_admin_2"] } }, { $set: { status: "disabled" } });
    expect(await office.setAccountStatus(other, "acc_admin", { status: "disabled" })).toMatchObject({ ok: true });
    expect(await office.updateAccount(admin, "acc_admin_2", { role: "front_desk" })).toMatchObject({ ok: false, error: { message: expect.stringContaining("one active admin") } });
    await office.setAccountStatus(other, "acc_admin", { status: "active" });
    expect(await office.updateAccount(admin, "acc_admin_2", { role: "front_desk" })).toMatchObject({ ok: true });
  });

  test("an admin sets a new password; the old sessions end", async () => {
    const v = await tokenVersion("acc_front_desk");
    expect(await office.setAccountPassword(admin, "acc_front_desk", { password: "short" })).toMatchObject({ ok: false, error: { field: "password" } });
    expect(await office.setAccountPassword(admin, "acc_front_desk", { password: "Another-strong-2026!" })).toMatchObject({ ok: true });
    expect(await tokenVersion("acc_front_desk")).toBe(v + 1);
  });
});

describe("enquiries", () => {
  test("a visitor's enquiry is saved without echoing anything back; staff follow it up", async () => {
    const res = await office.submitEnquiry({ name: "Visitor", phone: "9876512345", email: "", message: "Fees for the expert course?", courseId: "" });
    expect(res).toEqual({ ok: true, data: { received: true } });
    const e = await col("enquiries").findOne({ phone: "9876512345" });
    expect(e).toMatchObject({ status: "new" });
    expect(await office.addEnquiryNote(trainer("01"), e!._id, { text: "x" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await office.addEnquiryNote(desk, e!._id, { text: "Called back" })).toMatchObject({ ok: true, data: { status: "contacted" } });
    const later = await office.updateEnquiry(desk, e!._id, { nextFollowUpOn: "2027-01-05" });
    expect(later.ok && later.data.nextFollowUpOn).toBe("2027-01-05");
    const cleared = await office.updateEnquiry(desk, e!._id, { nextFollowUpOn: "" });
    expect(cleared.ok && cleared.data.nextFollowUpOn).toBeUndefined();
    expect(await office.deleteEnquiry(desk, e!._id)).toMatchObject({ ok: true });
  });
});

describe("settings", () => {
  test("only admins change settings; GSTIN is checked; provider keys show only as configured", async () => {
    expect(await settings.updateAcademy(desk, { helpline: "1" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await settings.updateAcademy(admin, { helpline: "080-1234" })).toMatchObject({ ok: true, data: { helpline: "080-1234" } });
    const billing = { gstEnabled: true, legalName: "", gstin: "BAD", hsnSac: "999293", ratePercent: 18, pricesIncludeGst: true as const, splitType: "cgst_sgst" as const };
    expect(await settings.updateBilling(admin, billing)).toMatchObject({ ok: false, error: { field: "gstin" } });
    const res = await settings.updateNotificationSettings(admin, { email: { sender: "FETA Academy" }, events: { fee_reminder: false } });
    expect(res.ok && res.data).toMatchObject({ email: { sender: "FETA Academy", configured: false }, events: { fee_reminder: false } });
    expect(await settings.updateNotificationSettings(desk, {})).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  test("the messages log never shows sign-in or reset codes, and only admins see it", async () => {
    const now = new Date();
    await col("outbox").insertMany([
      { _id: "ob_otp", event: "otp", channel: "email", to: "a@x.in", recipientName: "A", subject: "Code", body: "Your code is 123456", status: "sent", dedupeKey: "k1", attempts: 1, nextAttemptAt: now, createdAt: now },
      { _id: "ob_fee", event: "fee_reminder", channel: "email", to: "a@x.in", recipientName: "A", subject: "Fee", body: "Please pay", status: "pending", dedupeKey: "k2", attempts: 0, nextAttemptAt: now, createdAt: now },
    ] as never);
    const snap = await settings.officeSnapshot(admin);
    const log = snap.ok ? snap.data.outbox! : [];
    expect(log.find((m) => m._id === "ob_otp")).toMatchObject({ body: "" });
    expect(log.find((m) => m._id === "ob_fee")).toMatchObject({ body: "Please pay", status: "queued" });
    const deskSnap = await settings.officeSnapshot(desk);
    expect(deskSnap.ok && deskSnap.data.outbox).toBeUndefined();
    expect(deskSnap.ok && deskSnap.data.notificationSettings).toBeUndefined();
    expect(deskSnap.ok && deskSnap.data.accounts!.map((a) => a._id)).toEqual(["acc_front_desk"]);
    const trainerSnap = await settings.officeSnapshot(trainer("01"));
    expect(trainerSnap.ok && trainerSnap.data.enquiries).toBeUndefined();
    expect(trainerSnap.ok && trainerSnap.data.activityLog).toBeUndefined();
  });
});

describe("privacy", () => {
  test("a student asks for their data; the file leaves out staff notes, answers and gateway ids", async () => {
    expect(await settings.createMyPrivacyRequest(desk, { type: "export", reason: "" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const req = await settings.createMyPrivacyRequest(stu("03"), { type: "export", reason: "" });
    expect(req.ok).toBe(true);
    const mine = await settings.myPrivacyRequests(stu("03"));
    expect(mine.ok && mine.data.privacyRequests.every((r) => r.studentId === "stu_03")).toBe(true);
    const file = await settings.exportMyData(stu("03"));
    const text = JSON.stringify(file.ok ? file.data : {});
    expect(text).not.toContain("adminNotes");
    expect(text).not.toContain("razorpayPaymentId");
    expect(text).not.toContain("razorpayOrderId");
    expect(text).not.toContain("passwordHash");
    expect(await settings.exportStudentData(desk, "stu_03")).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await settings.exportStudentData(admin, "stu_03")).toMatchObject({ ok: true });
    expect(await settings.exportMyData(desk)).toMatchObject({ ok: false });
  });

  test("a request is resolved once, with a note, by privacy.manage", async () => {
    const open = await col("privacyRequests").findOne({ studentId: "stu_03", status: "open" });
    expect(await settings.resolvePrivacyRequest(desk, open!._id, { status: "completed", resolution: "Sent" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await settings.resolvePrivacyRequest(admin, open!._id, { status: "completed", resolution: "Sent" })).toMatchObject({ ok: true, data: { status: "completed" } });
    expect(await settings.resolvePrivacyRequest(admin, open!._id, { status: "rejected", resolution: "x" })).toMatchObject({ ok: false });
  });
});

describe("staff reads", () => {
  test("the dashboard shows money only with fees.view and scopes a trainer to their batches", async () => {
    const all = await dashboard(admin);
    expect(all.collectedThisMonth).not.toBeNull();
    const t = await dashboard(trainer("01"));
    expect(t.collectedThisMonth).toBeNull();
    expect(t.newEnquiries).toBeNull();
    expect(t.activeBatches).toBeLessThanOrEqual(all.activeBatches);
    await expect(dashboard(stu("01"))).rejects.toMatchObject({ code: "forbidden" });
  });

  test("Student 360: a trainer sees only their students and no money", async () => {
    const own = await student360(trainer("01"), "stu_01");
    expect(own).toMatchObject({ student: { _id: "stu_01" } });
    expect(JSON.stringify(own)).not.toMatch(/"(paid|due|netFee)":\d/);
    await expect(student360(trainer("03"), "stu_01")).rejects.toMatchObject({ code: "not_found" });
  });
});
