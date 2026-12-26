import "server-only";
import type { ClientSession } from "mongodb";
import { z } from "zod";
import type { Course, StudentDocument } from "@/data/types";
import { requiresAttendance } from "@/data/lookup";
import { fail, ok, type Result } from "@/lib/result";
import { registrationSchema } from "@/lib/schemas/people";
import { id, rupees } from "@/lib/schemas/common";
import { phoneDigits } from "@/lib/validation";
import type { SessionUser } from "../auth/session";
import { checkCode, issueCode } from "../auth/otp";
import { accountCodeKey, POST_REGISTRATION_TTL_SECONDS } from "../auth/sign-in";
import { withTransaction } from "../db/client";
import { col, type BatchDoc, type EnrollmentDoc, type FeeDoc, type StudentDoc } from "../db/collections";
import { nextNumber, shortFinancialYear } from "../db/counters";
import type { UserDoc } from "../db/types";
import { HttpError, isDuplicateKey } from "../http/errors";
import { newId, randomToken } from "../ids";
import { registrationCodeKey } from "./auth";
import { asResult, audit, indiaDate, paymentRef, publicStudent } from "./common";
import { queueBatchMessage, queueReceiptMessage, queueRegistrationMessage } from "./messages";
import { sendQueuedSoon } from "./outbox";

/**
 * Admission (04-rest-api.md "Registration, enrolment, payments"). The rules are the browser's
 * (src/services/enrollment.ts), made safe for many people at once:
 * - a seat is taken with one conditional `$inc` on the batch (`seatsTaken < capacity`), so the last seat goes
 *   to one person only;
 * - roll and receipt numbers come from counters inside the same transaction, so a failed registration leaves
 *   no gap;
 * - money on the website goes through Razorpay (./payments.ts), never through this form: a website
 *   registration only reserves the place, and the page then opens checkout for the first payment.
 */

export const registrationInput = registrationSchema;
export type RegistrationData = z.output<typeof registrationSchema>;

export const enrollInput = z.object({ studentId: id, courseId: id, netFee: rupees("Fee").min(0) });
export const assignBatchInput = z.object({ batchId: z.string().max(40) });

const COLORS = ["bg-teal-600", "bg-emerald-600", "bg-cyan-600", "bg-slate-700"];
const MAX_DOC_DATA_URL = 1_000_000;
const DOC_DATA_URL = /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;
const FILE_LINK = /^\/api\/v1\/files\/[a-f0-9]{24}$/;

/** An ID proof is an uploaded file or a small photo or PDF sent with the form (shrunk in the browser). */
function documentFrom(idProof: RegistrationData["idProof"], uploadedAt: string): StudentDocument[] | undefined {
  if (!idProof) return undefined;
  const okUrl = FILE_LINK.test(idProof.url) || (idProof.url.length <= MAX_DOC_DATA_URL && DOC_DATA_URL.test(idProof.url));
  if (!okUrl) throw new HttpError("invalid", "Upload the ID proof again: use a photo or a PDF under 700 KB.", "idProof");
  return [{ ...idProof, _id: newId(), uploadedAt }];
}

/** Profile photos: an uploaded file, a web link or a small picture. */
function photoFrom(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (FILE_LINK.test(url) || /^https:\/\/\S{1,500}$/.test(url)) return url;
  if (url.length <= 300_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) return url;
  throw new HttpError("invalid", "Choose the photo again: use a JPG, PNG or WebP picture.", "photoUrl");
}

interface Prepared {
  data: RegistrationData;
  course: Course;
  batch: BatchDoc | null;
  email?: string;
  phone: string;
}

/** Every check that doesn't need the transaction: course, fee, batch, duplicates. */
async function prepare(data: RegistrationData, channel: "online" | "centre"): Promise<Result<Prepared>> {
  if (!data.courseId) return fail("invalid", "Choose a course.", "courseId");
  const course = await col("courses").findOne({ _id: data.courseId });
  if (!course || (!course.published && channel !== "centre")) return fail("not_found", "This course is not open for admission.", "courseId");
  // The fee is the course's offer price, never what the form says.
  if (data.totalFee !== course.offerPrice) return fail("invalid", "The course fee changed. Please reload the page.");
  if (data.initialPayment > data.totalFee) return fail("invalid", "Payment can't be more than the course fee.");
  if (channel === "online") {
    // Website money goes through checkout: the fee is all or nothing now (part payments at the centre only).
    if (data.initialPayment !== 0 && data.initialPayment !== data.totalFee) return fail("invalid", "Pay the full fee online, or choose to pay later.");
    if (!requiresAttendance(course) && data.initialPayment < course.offerPrice) return fail("invalid", "Online courses need the full fee at registration.");
  }

  let batch: BatchDoc | null = null;
  if (data.batchId && requiresAttendance(course)) {
    batch = await col("batches").findOne({ _id: data.batchId });
    if (!batch || batch.status === "completed") return fail("not_found", "This batch no longer exists.", "batchId");
    if (!batch.assignedCourseIds.includes(course._id)) return fail("invalid", "This batch doesn't teach that course.", "batchId");
    if (batch.seatsTaken >= batch.capacity) return fail("conflict", `${batch.name} is full. Choose another batch.`, "batchId");
  }

  const email = data.email ? data.email.trim().toLowerCase() : undefined;
  const phone = phoneDigits(data.phone);
  const or: Record<string, string>[] = [{ phone }];
  if (email) or.push({ email });
  const dupStudent = await col("students").findOne({ $or: or }, { projection: { rollNo: 1 } });
  if (dupStudent) {
    // Staff may see the roll number; a visitor is told only that the details are taken.
    const message = channel === "centre" ? `Already registered with roll no ${dupStudent.rollNo}.` : "This phone number or email is already registered. Please sign in instead.";
    return fail("conflict", message, "phone");
  }
  const dupUser = await col("users").findOne({ $or: or }, { projection: { role: 1 } });
  if (dupUser) {
    const message = channel === "centre" ? "This email or phone belongs to another login. Use another one." : "This phone number or email is already registered. Please sign in instead.";
    return fail("conflict", message, "email");
  }
  return ok({ data, course, batch, email, phone });
}

/** Takes one seat if one is left. Throws a conflict (and so rolls back the transaction) when the batch is full. */
export async function takeSeat(batch: Pick<BatchDoc, "_id" | "name">, session: ClientSession) {
  const res = await col("batches").updateOne(
    { _id: batch._id, status: { $ne: "completed" }, $expr: { $lt: ["$seatsTaken", "$capacity"] } },
    { $inc: { seatsTaken: 1 } },
    { session }
  );
  if (res.modifiedCount !== 1) throw new HttpError("conflict", `${batch.name} is full. Choose another batch.`, "batchId");
}

export async function releaseSeat(batchId: string, session: ClientSession) {
  await col("batches").updateOne({ _id: batchId, seatsTaken: { $gt: 0 } }, { $inc: { seatsTaken: -1 } }, { session });
}

export interface RegistrationResult {
  student: Omit<StudentDoc, "nameLower">;
  enrollment?: EnrollmentDoc;
  payment?: FeeDoc;
  receiptNo?: string;
  /** Website only: signs the new student in once, for two minutes (the `registration` sign-in). */
  signInToken?: string;
  /** Website only: the first payment still has to be made through checkout. */
  paymentPending?: boolean;
}

async function create(p: Prepared, channel: "online" | "centre", actor: SessionUser | null): Promise<RegistrationResult> {
  const { data, course, batch, email, phone } = p;
  const now = new Date();
  const nowIso = now.toISOString();
  const today = indiaDate(now);
  const studentId = newId();
  const userId = newId();
  // A recorded course bought on the website is enrolled when its payment succeeds (./payments.ts).
  const enrolNow = channel === "centre" || requiresAttendance(course);
  const centrePaid = channel === "centre" ? data.initialPayment : 0;
  const photoUrl = photoFrom(data.photoUrl);
  const documents = documentFrom(data.idProof, nowIso);
  const count = await col("students").estimatedDocumentCount();

  const run = async (session: ClientSession): Promise<RegistrationResult> => {
    if (batch && enrolNow) await takeSeat(batch, session);
    const rollNo = await nextNumber("roll", (batch?.startDate || today).slice(0, 4), { session });
    const student: StudentDoc = {
      _id: studentId,
      rollNo,
      name: data.name,
      email: email ?? "",
      phone,
      city: data.city,
      education: data.education,
      ...(data.dob ? { dob: data.dob } : {}),
      ...(data.gender ? { gender: data.gender } : {}),
      ...(data.address ? { address: data.address } : {}),
      ...(data.currentRole ? { currentRole: data.currentRole } : {}),
      ...(data.guardianName ? { guardianName: data.guardianName } : {}),
      ...(data.guardianPhone ? { guardianPhone: phoneDigits(data.guardianPhone) } : {}),
      ...(data.careerGoal ? { careerGoal: data.careerGoal } : {}),
      status: "active",
      joinedAt: today,
      avatarColor: COLORS[(count + 1) % COLORS.length],
      ...(photoUrl ? { photoUrl } : {}),
      // The server records who gave consent and when, not what the page claimed.
      consent: { ...data.consent, acceptedAt: nowIso, recordedBy: channel === "centre" ? "staff" : "self" },
      ...(documents ? { documents } : {}),
      createdAt: nowIso,
      nameLower: data.name.trim().toLowerCase(),
    };
    const user: UserDoc = {
      _id: userId,
      role: "student",
      status: "active",
      name: data.name,
      ...(email ? { email } : {}),
      // A website registration proved the email with the code; a centre one didn't.
      emailVerified: channel === "online" && Boolean(email),
      phone,
      phoneVerified: false,
      tokenVersion: 0,
      studentId,
      createdAt: now,
      updatedAt: now,
    };
    await col("students").insertOne(student, { session });
    await col("users").insertOne(user, { session });

    let enrollment: EnrollmentDoc | undefined;
    let payment: FeeDoc | undefined;
    if (enrolNow) {
      const receiptNo = centrePaid > 0 ? await nextNumber("receipt", shortFinancialYear(now), { session }) : "";
      enrollment = {
        _id: newId(),
        studentId,
        courseId: course._id,
        ...(batch ? { batchId: batch._id } : {}),
        enrolledAt: nowIso,
        amountPaid: centrePaid,
        paymentMode: centrePaid > 0 ? data.paymentMode : "Pay Later",
        receiptNo,
        courseFee: course.offerPrice,
        discount: 0,
        netFee: course.offerPrice,
        feeVersion: 0,
      };
      await col("enrollments").insertOne(enrollment, { session });
      if (centrePaid > 0) {
        const full = centrePaid >= course.offerPrice;
        payment = {
          _id: newId(),
          receiptNo,
          studentId,
          courseId: course._id,
          enrollmentId: enrollment._id,
          category: full ? "full_payment" : "registration",
          channel: "centre",
          status: "success",
          amount: centrePaid,
          mode: data.paymentMode,
          referenceId: paymentRef(data.paymentMode),
          note: full ? "Full Course Fee (at registration)" : "Admission Registration Fee",
          paidAt: today,
          createdAt: nowIso,
          refundedAmount: 0,
        };
        await col("fees").insertOne(payment, { session });
        await queueReceiptMessage(student, payment, course.title, session);
      }
    }
    await queueRegistrationMessage(student, course.title, session);
    if (batch && enrolNow) await queueBatchMessage(student, batch, course.title, `${enrollment!._id}:${batch._id}`, session);
    if (actor) {
      await audit(actor, { entity: "student", entityId: studentId, action: "registered", summary: `Registered ${student.name} (${rollNo}) for ${course.title}` }, session);
    }
    return { student: publicStudent(student), enrollment, payment, receiptNo: payment?.receiptNo };
  };

  try {
    return await withTransaction(run, { inLine: "numbers" });
  } catch (e) {
    // Two registrations with the same phone or email at the same moment: the unique index stops the second.
    if (isDuplicateKey(e)) throw new HttpError("conflict", "This phone number or email is already registered. Please sign in instead.", "phone");
    throw e;
  }
}

/** POST /registrations: anyone on the website, with the code sent to their email (decision G). */
export function registerOnline(input: RegistrationData): Promise<Result<RegistrationResult>> {
  return asResult(() => registerOnlineUnsafe(input));
}

async function registerOnlineUnsafe(input: RegistrationData): Promise<Result<RegistrationResult>> {
  const data = { ...input, channel: "online" as const };
  if (!data.email) return fail("invalid", "Enter your email address. We send your registration code to it.", "email");
  const prepared = await prepare(data, "online");
  if (!prepared.ok) return prepared;
  // Checked last, so a mistake elsewhere on the form doesn't use the code up.
  const code = await checkCode({ identifier: registrationCodeKey("email", prepared.data.email!), purpose: "registration", code: data.contactCode ?? "" });
  if (!code.ok) return fail(code.code, code.message.replace("Ask for a new one", "Ask for a new code"), "code");

  const result = await create(prepared.data, "online", null);
  const secret = randomToken(32);
  const userDoc = await col("users").findOne({ studentId: result.student._id }, { projection: { _id: 1 } });
  await issueCode({ identifier: accountCodeKey(userDoc!._id), purpose: "post_registration", userId: userDoc!._id, code: secret, ttlSeconds: POST_REGISTRATION_TTL_SECONDS });
  sendQueuedSoon();
  return ok({ ...result, signInToken: `${userDoc!._id}.${secret}`, paymentPending: data.initialPayment > 0 });
}

/** POST /students: staff at the centre, who may record the first payment (cash, UPI at the desk) at once. */
export function registerAtCentre(user: SessionUser, input: RegistrationData): Promise<Result<RegistrationResult>> {
  return asResult(() => registerAtCentreUnsafe(user, input));
}

async function registerAtCentreUnsafe(user: SessionUser, input: RegistrationData): Promise<Result<RegistrationResult>> {
  const data = { ...input, channel: "centre" as const };
  const prepared = await prepare(data, "centre");
  if (!prepared.ok) return prepared;
  const result = await create(prepared.data, "centre", user);
  sendQueuedSoon();
  return ok(result);
}

/** POST /enrollments: staff add a course to an existing student, with the fee they agreed (scholarship). */
export async function enrollStudent(user: SessionUser, input: z.infer<typeof enrollInput>): Promise<Result<EnrollmentDoc>> {
  const [student, course] = await Promise.all([
    col("students").findOne({ _id: input.studentId }, { projection: { _id: 1, name: 1, status: 1 } }),
    col("courses").findOne({ _id: input.courseId }, { projection: { _id: 1, title: 1, offerPrice: 1 } }),
  ]);
  if (!student) return fail("not_found", "Student not found.");
  if (!course) return fail("not_found", "Course not found.", "courseId");
  if (student.status === "dropped") return fail("conflict", "This student's enrolment is closed. Re-open it first.");
  if (input.netFee > course.offerPrice) return fail("invalid", `The fee can't be more than the course price (₹${course.offerPrice.toLocaleString("en-IN")}).`, "netFee");
  const enrollment: EnrollmentDoc = {
    _id: newId(),
    studentId: student._id,
    courseId: course._id,
    enrolledAt: new Date().toISOString(),
    amountPaid: 0,
    paymentMode: "Pay Later",
    receiptNo: "",
    courseFee: course.offerPrice,
    discount: Math.max(0, course.offerPrice - input.netFee),
    netFee: input.netFee,
    feeVersion: 0,
  };
  try {
    await withTransaction(async (session) => {
      await col("enrollments").insertOne(enrollment, { session });
      await audit(user, { entity: "enrollment", entityId: enrollment._id, action: "created", summary: `Enrolled ${student.name} in ${course.title}` }, session);
    });
  } catch (e) {
    if (isDuplicateKey(e)) return fail("conflict", "The student is already in this course.");
    throw e;
  }
  return ok(enrollment);
}

/**
 * PATCH /enrollments/:id/batch: puts the student in a batch for this course, or takes them out (""). Only
 * active students hold a seat, so moving a dropped student changes no counts.
 */
export function assignBatch(user: SessionUser, enrollmentId: string, batchId: string, requestId: string): Promise<Result<EnrollmentDoc>> {
  return asResult(() => assignBatchUnsafe(user, enrollmentId, batchId, requestId));
}

async function assignBatchUnsafe(user: SessionUser, enrollmentId: string, batchId: string, requestId: string): Promise<Result<EnrollmentDoc>> {
  const enrolment = await col("enrollments").findOne({ _id: enrollmentId });
  if (!enrolment) return fail("not_found", "Enrolment not found.");
  if ((enrolment.batchId ?? "") === batchId) return ok(enrolment);
  const [student, course, batch] = await Promise.all([
    col("students").findOne({ _id: enrolment.studentId }),
    col("courses").findOne({ _id: enrolment.courseId }, { projection: { title: 1, format: 1 } }),
    batchId ? col("batches").findOne({ _id: batchId }) : Promise.resolve(null),
  ]);
  if (!student) return fail("not_found", "Student not found.");
  if (batchId && !batch) return fail("not_found", "This batch no longer exists.", "batchId");
  if (batch && !batch.assignedCourseIds.includes(enrolment.courseId)) return fail("invalid", "This batch doesn't teach that course.", "batchId");
  if (batch && batch.status === "completed") return fail("invalid", "This batch has finished. Choose a current one.", "batchId");

  const holdsSeat = student.status === "active";
  const updated = await withTransaction(async (session) => {
    // Re-read inside the transaction: another change to this enrolment makes one of the two retry.
    const current = await col("enrollments").findOne({ _id: enrollmentId }, { session });
    if (!current) throw new HttpError("not_found", "Enrolment not found.");
    if (holdsSeat && batch) await takeSeat(batch, session);
    if (holdsSeat && current.batchId) await releaseSeat(current.batchId, session);
    const next = await col("enrollments").findOneAndUpdate(
      { _id: enrollmentId },
      batchId ? { $set: { batchId } } : { $unset: { batchId: "" } },
      { session, returnDocument: "after" }
    );
    const title = course?.title ?? "your course";
    if (batch) await queueBatchMessage(student, batch, title, `${enrollmentId}:${batch._id}:${requestId}`, session);
    await audit(
      user,
      {
        entity: "enrollment",
        entityId: enrollmentId,
        action: batchId ? "batch_assigned" : "batch_removed",
        summary: batch ? `Put ${student.name} in batch ${batch.code} for ${title}` : `Took ${student.name} out of their batch for ${title}`,
      },
      session
    );
    return next!;
  });
  sendQueuedSoon();
  return ok(updated);
}


/** Website registrations per IP (04-rest-api.md): 5 an hour. */
export const REGISTRATION_LIMIT = { name: "registration-ip", limit: 5, windowSec: 60 * 60 } as const;
