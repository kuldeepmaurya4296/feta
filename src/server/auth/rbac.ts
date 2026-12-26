import "server-only";
import { can, type Permission } from "@/lib/permissions";
import { col } from "../db/collections";
import { HttpError } from "../http/errors";
import type { SessionUser } from "./session";

/**
 * Who may act on which batch (06-auth-security.md §2). Admins and front desk see every batch their
 * permissions allow; a trainer only the batches they run (`batch.facultyIds`). A batch outside a trainer's
 * list is "not found" to them, so its existence isn't revealed.
 */

/** The trainer's own batch ids, or null for staff who see every batch. */
export async function batchScope(user: SessionUser): Promise<string[] | null> {
  if (user.role !== "trainer") return null;
  if (!user.facultyId) return [];
  const rows = await col("batches").find({ facultyIds: user.facultyId }, { projection: { _id: 1 } }).toArray();
  return rows.map((b) => b._id);
}

/** Mongo filter on a `batchId` field for this user: everything, or the trainer's own batches. */
export async function batchFilter(user: SessionUser, field = "batchId"): Promise<Record<string, unknown>> {
  const scope = await batchScope(user);
  return scope ? { [field]: { $in: scope } } : {};
}

/** The batch, if this user may work on it; otherwise not found. */
export async function batchFor(user: SessionUser, batchId: string) {
  const batch = await col("batches").findOne({ _id: batchId });
  if (!batch) throw new HttpError("not_found", "This batch doesn't exist.");
  const scope = await batchScope(user);
  if (scope && !scope.includes(batchId)) throw new HttpError("not_found", "This batch doesn't exist.");
  return batch;
}

/** Students a trainer may see: those enrolled in their batches. Null for staff who see everyone. */
export async function studentScope(user: SessionUser): Promise<Set<string> | null> {
  const scope = await batchScope(user);
  if (!scope) return null;
  const rows = await col("enrollments").find({ batchId: { $in: scope } }, { projection: { studentId: 1 } }).toArray();
  return new Set(rows.map((e) => e.studentId));
}

/** Throws not found when a trainer asks about a student outside their batches. */
export async function assertStudentInScope(user: SessionUser, studentId: string) {
  const scope = await studentScope(user);
  if (scope && !scope.has(studentId)) throw new HttpError("not_found", "This student doesn't exist.");
}

export function need(user: SessionUser | null, permission: Permission): SessionUser {
  if (!user) throw new HttpError("unauthenticated", "Please sign in to continue.");
  if (!can(user.role, permission)) throw new HttpError("forbidden", "Your role can't do this.");
  return user;
}
