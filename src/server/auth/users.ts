import "server-only";
import type { ClientSession } from "mongodb";
import { col } from "../db/collections";
import type { UserDoc } from "../db/types";
import type { Identifier } from "./identifiers";

/** Fields sign-in needs. The hash is read only here and never leaves the server. */
const SIGN_IN_FIELDS = {
  _id: 1,
  role: 1,
  status: 1,
  name: 1,
  email: 1,
  emailVerified: 1,
  phone: 1,
  phoneVerified: 1,
  passwordHash: 1,
  googleSub: 1,
  tokenVersion: 1,
  studentId: 1,
  facultyId: 1,
} as const;

export type SignInUser = Pick<UserDoc, keyof typeof SIGN_IN_FIELDS>;

/** One indexed read: email, phone, or roll number through the students collection. */
export async function findUserByIdentifier(id: Identifier): Promise<SignInUser | null> {
  const users = col("users");
  if (id.kind === "email") return users.findOne({ email: id.value }, { projection: SIGN_IN_FIELDS });
  if (id.kind === "phone") return users.findOne({ phone: id.value }, { projection: SIGN_IN_FIELDS });
  const student = await col("students").findOne({ rollNo: id.value }, { projection: { _id: 1 } });
  return student ? users.findOne({ studentId: student._id }, { projection: SIGN_IN_FIELDS }) : null;
}

export const findUserById = (userId: string) => col("users").findOne({ _id: userId }, { projection: SIGN_IN_FIELDS });

/** A student whose enrolment was closed can't sign in, like the browser rule today. */
export async function signInBlockedReason(user: SignInUser): Promise<string | null> {
  if (user.status === "disabled") return "This account is switched off. Please contact the FETA front desk.";
  if (user.studentId) {
    const student = await col("students").findOne({ _id: user.studentId }, { projection: { status: 1 } });
    if (student?.status === "dropped") return "This enrollment is closed. Please contact the FETA front desk.";
  }
  return null;
}

/** Raises `tokenVersion`, which ends every other session of this user within 5 minutes (at once on admin routes). */
export async function bumpTokenVersion(userId: string, set: Partial<UserDoc> = {}, session?: ClientSession) {
  const doc = await col("users").findOneAndUpdate(
    { _id: userId },
    { $inc: { tokenVersion: 1 }, $set: { ...set, updatedAt: new Date() } },
    { returnDocument: "after", projection: { tokenVersion: 1 }, session }
  );
  return doc?.tokenVersion ?? null;
}
