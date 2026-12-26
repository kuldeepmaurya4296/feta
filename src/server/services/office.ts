import "server-only";
import { z } from "zod";
import type { Batch, Enquiry, Faculty, Student, StudentDocument, UserAccount } from "@/data/types";
import { fail, ok, type Result } from "@/lib/result";
import { contactEnquirySchema, idProofSchema, isoDate, optionalText, requiredText, staffAccountSchema } from "@/lib/schemas";
import { recordId } from "@/lib/schemas/catalogue";
import { passwordSchema } from "@/lib/schemas/auth";
import { phoneDigits, validateIndianPhone } from "@/lib/validation";
import { isCommonPassword } from "../auth/common-passwords";
import { hashPassword, isBreachedPassword } from "../auth/password";
import { assertStudentInScope, need } from "../auth/rbac";
import type { SessionUser } from "../auth/session";
import { bumpTokenVersion } from "../auth/users";
import { withTransaction } from "../db/client";
import { col, type StudentDoc } from "../db/collections";
import type { UserDoc } from "../db/types";
import { apiAdminOn } from "../env";
import { HttpError } from "../http/errors";
import { r2 } from "../integrations/r2";
import { newId } from "../ids";
import { log } from "../log";
import { asResult, audit, nowIso } from "./common";
import { studentOut } from "./people-read";

/**
 * People and the office (04-rest-api.md "Staff" and "Settings, staff, privacy, logs", M6): student edits,
 * documents and consent, batches, trainers, staff logins and enquiries. Same rules as the browser store
 * (`LMSContext.tsx`, `slices/admin.ts`, `slices/auth.ts`). Every function checks its permission itself.
 */

export function whenAdminOn<T>(fn: () => Promise<Result<T> | Response>): Promise<Result<T> | Response> {
  return apiAdminOn() ? fn() : Promise.resolve(fail("unavailable", "This isn't open on this site yet."));
}

async function actorName(user: SessionUser) {
  return (await col("users").findOne({ _id: user.userId }, { projection: { name: 1 } }))?.name ?? "Staff";
}

const optionalPhone = z.string().trim().max(20).optional();
const email = z.string().trim().max(200).optional();

// ---------------------------------------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------------------------------------

export const studentPatchInput = z.strictObject({
  name: z.string().trim().min(1, "Enter the name.").max(100).optional(),
  phone: optionalPhone,
  email,
  city: z.string().trim().max(100).optional(),
  education: z.string().trim().max(150).optional(),
  status: z.enum(["active", "completed", "inquiry", "dropped"]).optional(),
  address: z.string().trim().max(300).optional(),
  dob: z.union([z.literal(""), isoDate]).optional(),
  gender: z.string().trim().max(30).optional(),
  currentRole: z.string().trim().max(50).optional(),
  guardianName: z.string().trim().max(100).optional(),
  guardianPhone: optionalPhone,
  careerGoal: z.string().trim().max(500).optional(),
  photoUrl: z.union([z.literal(""), z.string().regex(/^(\/api\/v1\/files\/[a-f0-9]{24}|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,700000})$/, "Choose the photo again.")]).optional(),
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Staff edit a student. The login follows the name, contact details and status (dropped → signed out). */
export function updateStudent(user: SessionUser, studentId: string, input: z.infer<typeof studentPatchInput>): Promise<Result<Student>> {
  return asResult(async () => {
    need(user, "students.edit");
    await assertStudentInScope(user, studentId);
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    if (!Object.keys(patch).length) throw new HttpError("invalid", "Nothing to save.");
    const current = await col("students").findOne({ _id: studentId });
    if (!current) throw new HttpError("not_found", "This student doesn't exist.");
    const account = await col("users").findOne({ studentId }, { projection: { _id: 1 } });
    if (typeof patch.phone === "string") {
      if (validateIndianPhone(patch.phone)) throw new HttpError("invalid", "Enter a 10-digit mobile number.", "phone");
      const phone = phoneDigits(patch.phone);
      patch.phone = phone;
      const taken =
        (await col("students").findOne({ phone, _id: { $ne: studentId } }, { projection: { _id: 1 } })) ??
        (await col("users").findOne({ phone, ...(account ? { _id: { $ne: account._id } } : {}) }, { projection: { _id: 1 } }));
      if (taken) throw new HttpError("conflict", "Another person already uses this phone number.", "phone");
    }
    if (typeof patch.email === "string" && patch.email) {
      const mail = (patch.email as string).toLowerCase();
      patch.email = mail;
      if (!EMAIL.test(mail)) throw new HttpError("invalid", "Enter a valid email address.", "email");
      const taken =
        (await col("students").findOne({ email: mail, _id: { $ne: studentId } }, { projection: { _id: 1 } })) ??
        (await col("users").findOne({ email: mail, ...(account ? { _id: { $ne: account._id } } : {}) }, { projection: { _id: 1 } }));
      if (taken) throw new HttpError("conflict", "Another person already uses this email.", "email");
    }
    if (typeof patch.guardianPhone === "string" && patch.guardianPhone && validateIndianPhone(patch.guardianPhone))
      throw new HttpError("invalid", "Enter a 10-digit mobile number or leave it blank.", "guardianPhone");
    if (typeof patch.name === "string") patch.nameLower = (patch.name as string).toLowerCase();
    const saved = await withTransaction(async (session) => {
      const doc = await col("students").findOneAndUpdate({ _id: studentId }, { $set: patch }, { session, returnDocument: "after" });
      if (account) {
        const userSet: Partial<UserDoc> = {};
        if (typeof patch.name === "string") userSet.name = patch.name as string;
        if (typeof patch.phone === "string") userSet.phone = patch.phone as string;
        if (typeof patch.email === "string" && patch.email) userSet.email = patch.email as string;
        if (patch.status === "dropped") await bumpTokenVersion(account._id, { ...userSet, status: "disabled" }, session);
        else {
          if (patch.status) userSet.status = "active";
          if (Object.keys(userSet).length) await col("users").updateOne({ _id: account._id }, { $set: { ...userSet, updatedAt: new Date() } }, { session });
        }
      }
      await audit(user, { entity: "student", entityId: studentId, action: "updated", summary: `Updated ${doc!.name}: ${Object.keys(input).join(", ")}` }, session);
      return doc!;
    });
    return ok(studentOut(saved));
  });
}

/** Collections that hold a student's records, removed with the student. Privacy requests stay as the record. */
const STUDENT_OWNED = [
  "enrollments",
  "fees",
  "refunds",
  "feeReminders",
  "attendance",
  "lessonProgress",
  "bookmarks",
  "lessonNotes",
  "activityDays",
  "moduleOverrides",
  "submissions",
  "quizAttempts",
  "assessmentResults",
  "supportTickets",
  "certificates",
  "liveWatchLogs",
] as const;

/** Removes a student and everything about them, their login, their messages, and their files in storage. */
export function deleteStudent(user: SessionUser, studentId: string): Promise<Result<{ removedFiles: number }>> {
  return asResult(async () => {
    need(user, "students.delete");
    const student = await col("students").findOne({ _id: studentId }, { projection: { name: 1 } });
    if (!student) throw new HttpError("not_found", "This student doesn't exist.");
    const accounts = await col("users").find({ studentId }, { projection: { _id: 1 } }).toArray();
    const accountIds = accounts.map((a) => a._id);
    const submissionIds = (await col("submissions").find({ studentId }, { projection: { _id: 1 } }).toArray()).map((s) => s._id);
    // Files they or the centre uploaded for them, and their practical files.
    const files = await col("uploads")
      .find({ $or: [{ ownerType: "student", ownerId: studentId }, { uploadedBy: { $in: accountIds } }, { ownerType: "submission", ownerId: { $in: submissionIds } }] }, { projection: { key: 1 } })
      .toArray();
    await withTransaction(async (session) => {
      for (const name of STUDENT_OWNED) await col(name).deleteMany({ studentId } as never, { session });
      await col("outbox").deleteMany({ studentId } as never, { session });
      await col("notificationReads").deleteMany({ userId: { $in: accountIds } } as never, { session });
      await col("guestLectures").updateMany({ attendedStudentIds: studentId }, { $pull: { attendedStudentIds: studentId } } as never, { session });
      await col("users").deleteMany({ studentId }, { session });
      await col("uploads").deleteMany({ _id: { $in: files.map((f) => f._id) } }, { session });
      await col("students").deleteOne({ _id: studentId }, { session });
      await audit(user, { entity: "student", entityId: studentId, action: "deleted", summary: `Deleted student ${student.name} and their records` }, session);
    });
    // Storage last: the records are gone either way; a file that fails to delete is logged for the cleanup job.
    let removed = 0;
    for (const f of files) {
      try {
        await r2().remove(f.key);
        removed += 1;
      } catch (e) {
        log.warn("student_file_delete_failed", { uploadId: f._id, error: e instanceof Error ? e.name : "error" });
      }
    }
    return ok({ removedFiles: removed });
  });
}

export const noteInput = z.strictObject({ text: requiredText("Note", 1000) });

export function addStudentNote(user: SessionUser, studentId: string, input: z.infer<typeof noteInput>): Promise<Result<Student>> {
  return asResult(async () => {
    need(user, "students.edit");
    await assertStudentInScope(user, studentId);
    const note = { _id: newId(), text: input.text, by: await actorName(user), at: nowIso() };
    const doc = await col("students").findOneAndUpdate({ _id: studentId }, { $push: { adminNotes: { $each: [note], $position: 0, $slice: 200 } } } as never, { returnDocument: "after" });
    if (!doc) throw new HttpError("not_found", "This student doesn't exist.");
    return ok(studentOut(doc as StudentDoc));
  });
}

const FILE_LINK = /^\/api\/v1\/files\/([a-f0-9]{24})$/;
const DOC_DATA_URL = /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;
export const documentInput = idProofSchema.extend({ url: z.string().min(1).max(1_000_000), fileName: z.string().min(1).max(200) }).strict();

/** Staff add an ID proof for a student; a student adds their own (until the centre has checked it). One at a time. */
export function addDocument(user: SessionUser, studentId: string, input: z.infer<typeof documentInput>): Promise<Result<Student>> {
  return asResult(async () => {
    const own = user.role === "student" && user.studentId === studentId;
    if (!own) {
      need(user, "students.edit");
      await assertStudentInScope(user, studentId);
    }
    const student = await col("students").findOne({ _id: studentId }, { projection: { documents: 1, name: 1 } });
    if (!student) throw new HttpError("not_found", "This student doesn't exist.");
    const current = student.documents?.find((d) => d.kind === "id_proof");
    if (own && current?.verifiedAt) throw new HttpError("forbidden", "Your ID proof is already checked. Ask the centre to change it.");
    const link = FILE_LINK.exec(input.url);
    if (link) {
      const upload = await col("uploads").findOne({ _id: link[1], purpose: "id-proof", status: "complete", ...(own ? { uploadedBy: user.userId } : {}) }, { projection: { _id: 1 } });
      if (!upload) throw new HttpError("invalid", "Upload the file again.", "url");
      await col("uploads").updateOne({ _id: link[1] }, { $set: { ownerType: "student", ownerId: studentId } });
    } else if (!DOC_DATA_URL.test(input.url)) {
      throw new HttpError("invalid", "Upload a photo or a PDF of the ID.", "url");
    }
    const doc: StudentDocument = {
      _id: newId(),
      kind: "id_proof",
      idType: input.idType,
      label: input.label,
      url: input.url,
      fileName: input.fileName,
      ...(input.sizeBytes ? { sizeBytes: input.sizeBytes } : {}),
      uploadedAt: nowIso(),
    };
    const documents = [...(student.documents ?? []).filter((d) => d.kind !== "id_proof"), doc];
    const saved = await col("students").findOneAndUpdate({ _id: studentId }, { $set: { documents } }, { returnDocument: "after" });
    await audit(user, { entity: "student", entityId: studentId, action: "document_added", summary: `Added ${doc.label} for ${student.name}` });
    // The ID proof it replaces leaves storage too.
    const old = current ? FILE_LINK.exec(current.url) : null;
    if (old && old[1] !== link?.[1]) await removeUpload(old[1]);
    return ok(studentOut(saved!));
  });
}

/** Deletes an upload record and its file in storage; a failed storage delete is logged for the cleanup job. */
async function removeUpload(uploadId: string) {
  const upload = await col("uploads").findOneAndDelete({ _id: uploadId });
  if (upload) await r2().remove(upload.key).catch(() => log.warn("document_file_delete_failed", { uploadId: upload._id }));
}

export function verifyDocument(user: SessionUser, studentId: string, docId: string): Promise<Result<Student>> {
  return asResult(async () => {
    need(user, "students.edit");
    await assertStudentInScope(user, studentId);
    const by = await actorName(user);
    const saved = await col("students").findOneAndUpdate(
      { _id: studentId, "documents._id": docId },
      { $set: { "documents.$.verifiedAt": nowIso(), "documents.$.verifiedBy": by } },
      { returnDocument: "after" }
    );
    if (!saved) throw new HttpError("not_found", "This document doesn't exist.");
    await audit(user, { entity: "student", entityId: studentId, action: "document_verified", summary: `Checked the ID proof of ${saved.name}` });
    return ok(studentOut(saved));
  });
}

export function removeDocument(user: SessionUser, studentId: string, docId: string): Promise<Result<Student>> {
  return asResult(async () => {
    need(user, "students.edit");
    await assertStudentInScope(user, studentId);
    const student = await col("students").findOne({ _id: studentId, "documents._id": docId }, { projection: { documents: 1 } });
    const doc = student?.documents?.find((d) => d._id === docId);
    if (!doc) throw new HttpError("not_found", "This document doesn't exist.");
    const saved = await col("students").findOneAndUpdate({ _id: studentId }, { $pull: { documents: { _id: docId } } } as never, { returnDocument: "after" });
    const link = FILE_LINK.exec(doc.url);
    if (link) await removeUpload(link[1]);
    await audit(user, { entity: "student", entityId: studentId, action: "document_removed", summary: `Removed ${doc.label}` });
    return ok(studentOut(saved as StudentDoc));
  });
}

export const consentInput = z.strictObject({
  acceptedAt: z.iso.datetime({ offset: true }),
  policyVersion: requiredText("Policy version", 20),
  recordedBy: z.enum(["self", "staff"]),
  marketing: z.boolean().optional(),
});

export function recordConsent(user: SessionUser, studentId: string, input: z.infer<typeof consentInput>): Promise<Result<Student>> {
  return asResult(async () => {
    need(user, "students.edit");
    await assertStudentInScope(user, studentId);
    // Staff record what the student agreed to at the centre; it is always marked as recorded by staff.
    const consent = { ...input, recordedBy: "staff" as const };
    const saved = await col("students").findOneAndUpdate({ _id: studentId }, { $set: { consent } }, { returnDocument: "after" });
    if (!saved) throw new HttpError("not_found", "This student doesn't exist.");
    await audit(user, { entity: "student", entityId: studentId, action: "consent", summary: `Recorded consent (policy ${input.policyVersion}) for ${saved.name}` });
    return ok(studentOut(saved));
  });
}

// ---------------------------------------------------------------------------------------------------------
// Batches
// ---------------------------------------------------------------------------------------------------------

export const batchFields = z.strictObject({
  name: requiredText("Batch name", 100),
  code: z.string().trim().min(2, "Enter a batch code.").max(30).regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers and dashes."),
  startDate: isoDate,
  endDate: isoDate,
  timing: optionalText(100),
  capacity: z.number().int().min(1, "Seats must be at least 1.").max(1000),
  status: z.enum(["active", "upcoming", "completed"]),
  mode: z.enum(["offline", "live"]).optional(),
  assignedCourseIds: z.array(recordId).max(20).optional(),
  facultyIds: z.array(recordId).max(20).optional(),
  holidays: z.array(isoDate).max(366).optional(),
});
export const batchPatch = batchFields.partial();

const batchOut = (b: Batch & { seatsTaken?: number }): Batch => {
  const { seatsTaken, ...rest } = b;
  void seatsTaken;
  return rest;
};

async function checkBatch(v: Partial<z.infer<typeof batchFields>>, exceptId?: string) {
  if (v.startDate && v.endDate && v.endDate < v.startDate) throw new HttpError("invalid", "The batch must end after it starts.", "endDate");
  if (v.code) {
    const clash = await col("batches").findOne({ code: v.code, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { projection: { _id: 1 } });
    if (clash) throw new HttpError("conflict", "Another batch already uses this code.", "code");
  }
  if (v.assignedCourseIds?.length) {
    const n = await col("courses").countDocuments({ _id: { $in: v.assignedCourseIds } });
    if (n !== new Set(v.assignedCourseIds).size) throw new HttpError("invalid", "Pick courses from the list.", "assignedCourseIds");
  }
  if (v.facultyIds?.length) {
    const n = await col("faculty").countDocuments({ _id: { $in: v.facultyIds } });
    if (n !== new Set(v.facultyIds).size) throw new HttpError("invalid", "Pick trainers from the list.", "facultyIds");
  }
}

export function addBatch(user: SessionUser, input: z.infer<typeof batchFields>): Promise<Result<Batch>> {
  return asResult(async () => {
    need(user, "batches.manage");
    await checkBatch(input);
    const batch = { ...input, assignedCourseIds: input.assignedCourseIds ?? [], _id: newId(), createdAt: nowIso(), seatsTaken: 0 };
    await col("batches").insertOne(batch);
    await audit(user, { entity: "batch", entityId: batch._id, action: "created", summary: `Created batch ${batch.code}` });
    return ok(batchOut(batch));
  });
}

export function updateBatch(user: SessionUser, batchId: string, patch: z.infer<typeof batchPatch>): Promise<Result<Batch>> {
  return asResult(async () => {
    need(user, "batches.manage");
    const current = await col("batches").findOne({ _id: batchId });
    if (!current) throw new HttpError("not_found", "This batch doesn't exist.");
    await checkBatch({ ...current, ...patch, code: patch.code }, batchId);
    if (patch.capacity !== undefined && patch.capacity < (current.seatsTaken ?? 0))
      throw new HttpError("conflict", `${current.seatsTaken} students already hold a seat. Seats can't go below that.`, "capacity");
    if (patch.assignedCourseIds) {
      const dropped = current.assignedCourseIds.filter((c) => !patch.assignedCourseIds!.includes(c));
      if (dropped.length && (await col("enrollments").countDocuments({ batchId, courseId: { $in: dropped } }, { limit: 1 })))
        throw new HttpError("conflict", "Students in this batch take a course you removed. Move them to another batch first.", "assignedCourseIds");
    }
    const saved = await col("batches").findOneAndUpdate({ _id: batchId }, { $set: patch }, { returnDocument: "after" });
    await audit(user, { entity: "batch", entityId: batchId, action: "updated", summary: `Updated batch ${saved!.code}: ${Object.keys(patch).join(", ")}` });
    return ok(batchOut(saved!));
  });
}

/** Students keep their enrolment (no batch); the batch's classes, marks, notices and lectures go. */
export function deleteBatch(user: SessionUser, batchId: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "batches.manage");
    const batch = await col("batches").findOne({ _id: batchId }, { projection: { code: 1 } });
    if (!batch) throw new HttpError("not_found", "This batch doesn't exist.");
    await withTransaction(async (session) => {
      const sessionIds = (await col("liveSessions").find({ batchId }, { projection: { _id: 1 }, session }).toArray()).map((s) => s._id);
      await col("enrollments").updateMany({ batchId }, { $unset: { batchId: "" } }, { session });
      await col("attendance").deleteMany({ batchId }, { session });
      await col("announcements").deleteMany({ batchId }, { session });
      await col("guestLectures").deleteMany({ batchId }, { session });
      await col("liveWatchLogs").deleteMany({ sessionId: { $in: sessionIds } }, { session });
      await col("liveSessions").deleteMany({ batchId }, { session });
      await col("batches").deleteOne({ _id: batchId }, { session });
      await audit(user, { entity: "batch", entityId: batchId, action: "deleted", summary: `Deleted batch ${batch.code}` }, session);
    });
    return ok(true as const);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Trainers
// ---------------------------------------------------------------------------------------------------------

export const facultyFields = z.strictObject({
  name: requiredText("Name", 100),
  photoUrl: z.union([z.literal(""), z.string().regex(/^(\/api\/v1\/files\/[a-f0-9]{24}|https:\/\/\S+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,700000})$/)]).optional(),
  avatarColor: z.string().trim().max(40).default("bg-teal-600"),
  designation: requiredText("Designation", 100),
  categoryIds: z.array(recordId).max(20).default([]),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  bio: optionalText(2000),
  qualifications: z.array(z.strictObject({ title: z.string().trim().min(1).max(120), institute: z.string().trim().max(120), year: z.string().trim().max(10).optional() })).max(20).default([]),
  experienceYears: z.number().int().min(0).max(60).default(0),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  email: z.string().trim().toLowerCase().regex(EMAIL, "Enter a valid email address."),
  phone: z.string().trim().max(20),
  city: optionalText(100),
  linkedinUrl: z.union([z.literal(""), z.string().regex(/^https:\/\/\S+$/, "Use the https:// link.")]).optional(),
  employmentType: z.enum(["full_time", "part_time", "guest"]),
  status: z.enum(["active", "on_leave", "inactive"]),
  joinedAt: isoDate,
  weeklyHours: z.number().int().min(0).max(80).optional(),
});
export const facultyPatch = facultyFields.partial();

export function addFaculty(user: SessionUser, input: z.infer<typeof facultyFields>): Promise<Result<Faculty>> {
  return asResult(async () => {
    need(user, "faculty.manage");
    if (validateIndianPhone(input.phone)) throw new HttpError("invalid", "Enter a 10-digit mobile number.", "phone");
    const fac = { ...input, phone: phoneDigits(input.phone), _id: newId(), createdAt: nowIso() } as Faculty;
    await col("faculty").insertOne(fac);
    await audit(user, { entity: "staff", entityId: fac._id, action: "trainer_added", summary: `Added trainer ${fac.name}` });
    return ok(fac);
  });
}

export function updateFaculty(user: SessionUser, facultyId: string, patch: z.infer<typeof facultyPatch>): Promise<Result<Faculty>> {
  return asResult(async () => {
    need(user, "faculty.manage");
    const set: Record<string, unknown> = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (typeof set.phone === "string") {
      if (validateIndianPhone(set.phone)) throw new HttpError("invalid", "Enter a 10-digit mobile number.", "phone");
      set.phone = phoneDigits(set.phone);
    }
    const saved = await col("faculty").findOneAndUpdate({ _id: facultyId }, { $set: set }, { returnDocument: "after" });
    if (!saved) throw new HttpError("not_found", "This trainer doesn't exist.");
    await audit(user, { entity: "staff", entityId: facultyId, action: "trainer_updated", summary: `Updated trainer ${saved.name}` });
    return ok(saved);
  });
}

export const deleteFacultyInput = z.strictObject({ reassignToId: recordId.optional() });

/** The trainer's courses and batches pass to another trainer (if given); their login is switched off. */
export function deleteFaculty(user: SessionUser, facultyId: string, input: z.infer<typeof deleteFacultyInput>): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "faculty.manage");
    const fac = await col("faculty").findOne({ _id: facultyId }, { projection: { name: 1 } });
    if (!fac) throw new HttpError("not_found", "This trainer doesn't exist.");
    if (input.reassignToId === facultyId) throw new HttpError("invalid", "Pick another trainer to take over.", "reassignToId");
    const to = input.reassignToId;
    if (to && !(await col("faculty").findOne({ _id: to }, { projection: { _id: 1 } }))) throw new HttpError("invalid", "Pick a trainer from the list.", "reassignToId");
    await withTransaction(async (session) => {
      for (const name of ["courses", "batches"] as const) {
        if (to) await col(name).updateMany({ facultyIds: facultyId }, { $addToSet: { facultyIds: to } } as never, { session });
        await col(name).updateMany({ facultyIds: facultyId }, { $pull: { facultyIds: facultyId } } as never, { session });
      }
      const login = await col("users").findOne({ facultyId }, { projection: { _id: 1 }, session });
      if (login) {
        await bumpTokenVersion(login._id, { status: "disabled" }, session);
        await col("users").updateOne({ _id: login._id }, { $unset: { facultyId: "" } }, { session });
      }
      await col("faculty").deleteOne({ _id: facultyId }, { session });
      await audit(user, { entity: "staff", entityId: facultyId, action: "trainer_deleted", summary: `Removed trainer ${fac.name}` }, session);
    });
    return ok(true as const);
  });
}

export const assignmentsInput = z.strictObject({ courseIds: z.array(recordId).max(100), batchIds: z.array(recordId).max(100) });

export function setFacultyAssignments(user: SessionUser, facultyId: string, input: z.infer<typeof assignmentsInput>): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "faculty.manage");
    const fac = await col("faculty").findOne({ _id: facultyId }, { projection: { name: 1 } });
    if (!fac) throw new HttpError("not_found", "This trainer doesn't exist.");
    await withTransaction(async (session) => {
      await col("courses").updateMany({ _id: { $in: input.courseIds } }, { $addToSet: { facultyIds: facultyId } } as never, { session });
      await col("courses").updateMany({ _id: { $nin: input.courseIds }, facultyIds: facultyId }, { $pull: { facultyIds: facultyId } } as never, { session });
      await col("batches").updateMany({ _id: { $in: input.batchIds } }, { $addToSet: { facultyIds: facultyId } } as never, { session });
      await col("batches").updateMany({ _id: { $nin: input.batchIds }, facultyIds: facultyId }, { $pull: { facultyIds: facultyId } } as never, { session });
      await audit(user, { entity: "staff", entityId: facultyId, action: "trainer_assigned", summary: `Set ${fac.name}'s courses (${input.courseIds.length}) and batches (${input.batchIds.length})` }, session);
    });
    return ok(true as const);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Staff logins
// ---------------------------------------------------------------------------------------------------------

/** A login as the browser keeps it: never the password hash, Google id or token version. */
export function accountOut(u: Pick<UserDoc, "_id" | "role" | "name" | "email" | "phone" | "studentId" | "facultyId" | "status" | "lastSignInAt" | "createdAt">): UserAccount {
  return {
    _id: u._id,
    role: u.role,
    name: u.name,
    email: u.email ?? "",
    phone: u.phone ?? "",
    ...(u.studentId ? { studentId: u.studentId } : {}),
    ...(u.facultyId ? { facultyId: u.facultyId } : {}),
    status: u.status === "disabled" ? "disabled" : "active",
    ...(u.lastSignInAt ? { lastLoginAt: new Date(u.lastSignInAt).toISOString() } : {}),
    createdAt: new Date(u.createdAt).toISOString(),
  };
}

async function contactClash(emailAddr: string | undefined, phone: string | undefined, exceptId?: string) {
  const or = [...(emailAddr ? [{ email: emailAddr }] : []), ...(phone ? [{ phone }] : [])];
  if (!or.length) return null;
  return col("users").findOne({ $or: or, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { projection: { name: 1 } });
}

async function weakPassword(password: string) {
  const v = passwordSchema.safeParse(password);
  if (!v.success) return v.error.issues[0]?.message ?? "Choose a stronger password.";
  if (isCommonPassword(password) || (await isBreachedPassword(password))) {
    return "This password has appeared in a known breach or is too common. Choose another.";
  }
  return null;
}

export const staffInput = staffAccountSchema.strict();

export function addStaffAccount(user: SessionUser, input: z.infer<typeof staffInput>): Promise<Result<UserAccount>> {
  return asResult(async () => {
    need(user, "staff.manage");
    const emailAddr = input.email.toLowerCase();
    const phone = phoneDigits(input.phone);
    const clash = await contactClash(emailAddr, phone);
    if (clash) throw new HttpError("conflict", `${clash.name} already uses this email or phone number.`);
    const weak = await weakPassword(input.password);
    if (weak) throw new HttpError("invalid", weak, "password");
    if (input.role === "trainer") {
      if (!input.facultyId) throw new HttpError("invalid", "Pick the trainer profile this login belongs to.", "facultyId");
      if (!(await col("faculty").findOne({ _id: input.facultyId }, { projection: { _id: 1 } }))) throw new HttpError("invalid", "Pick a trainer from the list.", "facultyId");
      if (await col("users").findOne({ facultyId: input.facultyId }, { projection: { _id: 1 } })) throw new HttpError("conflict", "This trainer already has a login.", "facultyId");
    }
    const now = new Date();
    const doc: UserDoc = {
      _id: newId(),
      role: input.role,
      status: "active",
      name: input.name,
      email: emailAddr,
      emailVerified: false,
      phone,
      phoneVerified: false,
      passwordHash: await hashPassword(input.password),
      tokenVersion: 0,
      ...(input.role === "trainer" ? { facultyId: input.facultyId } : {}),
      createdAt: now,
      updatedAt: now,
    };
    await col("users").insertOne(doc);
    await audit(user, { entity: "staff", entityId: doc._id, action: "created", summary: `Created ${input.role.replace("_", " ")} login for ${doc.name}` });
    return ok(accountOut(doc));
  });
}

export const accountPatch = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().toLowerCase().regex(EMAIL, "Enter a valid email address.").optional(),
  phone: z.string().trim().max(20).optional(),
  role: z.enum(["admin", "front_desk", "trainer"]).optional(),
  facultyId: recordId.optional(),
});

export function updateAccount(user: SessionUser, accountId: string, patch: z.infer<typeof accountPatch>): Promise<Result<UserAccount>> {
  return asResult(async () => {
    need(user, "staff.manage");
    const current = await col("users").findOne({ _id: accountId });
    if (!current) throw new HttpError("not_found", "Account not found.");
    if (current.role === "student") throw new HttpError("forbidden", "Student logins are managed from the student's profile.");
    if (accountId === user.userId && patch.role && patch.role !== current.role) throw new HttpError("forbidden", "You can't change your own role.");
    if (current.role === "admin" && patch.role && patch.role !== "admin") await keepOneAdmin(accountId);
    const set: Partial<UserDoc> = {};
    if (patch.name) set.name = patch.name;
    if (patch.email) set.email = patch.email;
    if (patch.phone !== undefined) {
      if (validateIndianPhone(patch.phone)) throw new HttpError("invalid", "Enter a 10-digit mobile number.", "phone");
      set.phone = phoneDigits(patch.phone);
    }
    const clash = await contactClash(set.email, set.phone, accountId);
    if (clash) throw new HttpError("conflict", `${clash.name} already uses this email or phone number.`);
    const role = patch.role ?? current.role;
    if (patch.role) set.role = patch.role;
    if (role === "trainer") {
      const fid = patch.facultyId ?? current.facultyId;
      if (!fid) throw new HttpError("invalid", "Pick the trainer profile this login belongs to.", "facultyId");
      if (await col("users").findOne({ facultyId: fid, _id: { $ne: accountId } }, { projection: { _id: 1 } })) throw new HttpError("conflict", "This trainer already has a login.", "facultyId");
      set.facultyId = fid;
    }
    // A role change ends that person's sessions so the new permissions apply at once.
    const saved =
      patch.role && patch.role !== current.role
        ? (await bumpTokenVersion(accountId, set), await col("users").findOne({ _id: accountId }))
        : await col("users").findOneAndUpdate({ _id: accountId }, { $set: { ...set, updatedAt: new Date() } }, { returnDocument: "after" });
    if (role !== "trainer" && current.facultyId) await col("users").updateOne({ _id: accountId }, { $unset: { facultyId: "" } });
    await audit(user, { entity: "staff", entityId: accountId, action: "updated", summary: `Updated login of ${saved!.name}` });
    return ok(accountOut({ ...saved!, ...(role !== "trainer" ? { facultyId: undefined } : {}) }));
  });
}

/** Refuses a change that would leave no active admin login. */
async function keepOneAdmin(accountId: string) {
  const others = await col("users").countDocuments({ role: "admin", status: "active", _id: { $ne: accountId } });
  if (others === 0) throw new HttpError("forbidden", "Keep at least one active admin login.");
}

export const statusInput = z.strictObject({ status: z.enum(["active", "disabled"]) });

export function setAccountStatus(user: SessionUser, accountId: string, input: z.infer<typeof statusInput>): Promise<Result<UserAccount>> {
  return asResult(async () => {
    need(user, "staff.manage");
    const current = await col("users").findOne({ _id: accountId });
    if (!current) throw new HttpError("not_found", "Account not found.");
    if (current.role === "student") throw new HttpError("forbidden", "Student logins follow the student's status on their profile.");
    if (accountId === user.userId) throw new HttpError("forbidden", "You can't switch off your own login.");
    if (input.status === "disabled" && current.role === "admin") await keepOneAdmin(accountId);
    // Switching off ends every session of that person.
    if (input.status === "disabled") await bumpTokenVersion(accountId, { status: "disabled" });
    else await col("users").updateOne({ _id: accountId }, { $set: { status: "active", updatedAt: new Date() } });
    await audit(user, { entity: "staff", entityId: accountId, action: input.status === "active" ? "enabled" : "disabled", summary: `${input.status === "active" ? "Switched on" : "Switched off"} the login of ${current.name}` });
    return ok(accountOut({ ...current, status: input.status }));
  });
}

export const passwordInput = z.strictObject({ password: z.string().max(128) });

/** An admin sets a new password for someone; their other sessions end. */
export function setAccountPassword(user: SessionUser, accountId: string, input: z.infer<typeof passwordInput>): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "staff.manage");
    const weak = await weakPassword(input.password);
    if (weak) throw new HttpError("invalid", weak, "password");
    const current = await col("users").findOne({ _id: accountId }, { projection: { name: 1 } });
    if (!current) throw new HttpError("not_found", "Account not found.");
    await bumpTokenVersion(accountId, { passwordHash: await hashPassword(input.password) });
    await audit(user, { entity: "staff", entityId: accountId, action: "password_reset", summary: `Set a new password for ${current.name}` });
    return ok(true as const);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Enquiries
// ---------------------------------------------------------------------------------------------------------

export const enquiryInput = contactEnquirySchema.extend({ courseId: recordId.optional().or(z.literal("")) }).strict();
export const ENQUIRY_LIMIT = { name: "enquiry-submit", limit: 5, windowSec: 60 * 60 } as const;

/** The public Contact form. */
export function submitEnquiry(input: z.infer<typeof enquiryInput>): Promise<Result<{ received: true }>> {
  return asResult(async () => {
    const enquiry: Enquiry = {
      _id: newId(),
      name: input.name,
      phone: phoneDigits(input.phone),
      email: (input.email ?? "").toLowerCase(),
      message: input.message,
      status: "new",
      ...(input.courseId ? { courseId: input.courseId } : {}),
      createdAt: nowIso(),
    };
    if (enquiry.courseId && !(await col("courses").findOne({ _id: enquiry.courseId, status: { $ne: "draft" } }, { projection: { _id: 1 } }))) delete enquiry.courseId;
    await col("enquiries").insertOne(enquiry);
    // Nothing about the enquiry comes back to a visitor.
    return ok({ received: true as const });
  });
}

export const enquiryPatch = z.strictObject({
  status: z.enum(["new", "contacted", "converted", "closed"]).optional(),
  nextFollowUpOn: z.union([z.literal(""), isoDate]).optional(),
  courseId: z.union([z.literal(""), recordId]).optional(),
  studentId: z.union([z.literal(""), recordId]).optional(),
});

export function updateEnquiry(user: SessionUser, id: string, patch: z.infer<typeof enquiryPatch>): Promise<Result<Enquiry>> {
  return asResult(async () => {
    need(user, "enquiries.manage");
    const set: Record<string, unknown> = {};
    const unset: Record<string, ""> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      if (v === "" && k !== "status") unset[k] = "";
      else set[k] = v;
    }
    if (typeof set.studentId === "string" && !(await col("students").findOne({ _id: set.studentId as string }, { projection: { _id: 1 } }))) throw new HttpError("invalid", "Pick a student from the list.", "studentId");
    const saved = await col("enquiries").findOneAndUpdate({ _id: id }, { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { returnDocument: "after" });
    if (!saved) throw new HttpError("not_found", "This enquiry doesn't exist.");
    return ok(saved);
  });
}

export function addEnquiryNote(user: SessionUser, id: string, input: z.infer<typeof noteInput>): Promise<Result<Enquiry>> {
  return asResult(async () => {
    need(user, "enquiries.manage");
    const current = await col("enquiries").findOne({ _id: id }, { projection: { status: 1 } });
    if (!current) throw new HttpError("not_found", "This enquiry doesn't exist.");
    const note = { _id: newId(), text: input.text, by: await actorName(user), at: nowIso() };
    const saved = await col("enquiries").findOneAndUpdate(
      { _id: id },
      { $push: { notes: { $each: [note], $position: 0, $slice: 200 } }, ...(current.status === "new" ? { $set: { status: "contacted" } } : {}) } as never,
      { returnDocument: "after" }
    );
    return ok(saved as Enquiry);
  });
}

export function deleteEnquiry(user: SessionUser, id: string): Promise<Result<true>> {
  return asResult(async () => {
    need(user, "enquiries.manage");
    const res = await col("enquiries").deleteOne({ _id: id });
    if (!res.deletedCount) throw new HttpError("not_found", "This enquiry doesn't exist.");
    return ok(true as const);
  });
}
