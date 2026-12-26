import "server-only";
import { z } from "zod";
import { can, type Permission } from "@/lib/permissions";
import { fail, ok, type Result } from "@/lib/result";
import { recordId } from "@/lib/schemas/catalogue";
import { col } from "../db/collections";
import type { UploadDoc } from "../db/types";
import type { SessionUser } from "../auth/session";
import { newId } from "../ids";
import { r2, storageAvailable } from "../integrations/r2";
import { audit } from "./common";

/**
 * Uploads (04-rest-api.md "Uploads"): presign → the browser PUTs straight to R2 → complete. Each purpose fixes
 * who may upload, which types, and how big. SVG, HTML and scripts are never accepted. Files are read through
 * `/api/v1/files/:id`, which checks access each time and redirects to a 10-minute link; R2 keys never leave
 * the server.
 */

type Kind = "pdf" | "jpeg" | "png" | "webp" | "mp4" | "zip";

const TYPES: Record<string, Kind> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "application/zip": "zip",
};
const EXT: Record<Kind, string> = { pdf: "pdf", jpeg: "jpg", png: "png", webp: "webp", mp4: "mp4", zip: "zip" };
const MB = 1024 * 1024;

interface PurposeRule {
  types: Kind[];
  maxBytes: number;
  ownerType: UploadDoc["ownerType"];
  /** Who may upload; for students, `ownerId` is checked by the service. */
  staff?: Permission[];
  student?: boolean;
}

export const PURPOSES = {
  "lesson-video": { types: ["mp4"], maxBytes: 2048 * MB, ownerType: "lesson", staff: ["courses.manage"] },
  "lesson-pdf": { types: ["pdf"], maxBytes: 50 * MB, ownerType: "lesson", staff: ["courses.manage"] },
  thumbnail: { types: ["jpeg", "png", "webp"], maxBytes: 2 * MB, ownerType: "course", staff: ["courses.manage", "website.manage"] },
  practical: { types: ["pdf", "jpeg", "png", "zip"], maxBytes: 20 * MB, ownerType: "submission", student: true },
  "id-proof": { types: ["jpeg", "png", "pdf"], maxBytes: 5 * MB, ownerType: "student", staff: ["students.edit"], student: true },
  photo: { types: ["jpeg", "png", "webp"], maxBytes: 2 * MB, ownerType: "student", staff: ["students.edit"], student: true },
} satisfies Record<string, PurposeRule>;

export type UploadPurpose = keyof typeof PURPOSES;

export const presignInput = z.object({
  purpose: z.enum(Object.keys(PURPOSES) as [UploadPurpose, ...UploadPurpose[]]),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().trim().max(100),
  size: z.number().int().min(1),
  /** Course for lesson files and thumbnails, lesson for a practical, student for id proof and photo. */
  ownerId: recordId.optional(),
});
export const completeInput = z.object({ uploadId: recordId });

export const PRESIGN_LIMIT = { name: "upload-presign", limit: 30, windowSec: 60 * 60 };
const PUT_SECONDS = 5 * 60;
const GET_SECONDS = 10 * 60;

const fileUrl = (uploadId: string) => `/api/v1/files/${uploadId}`;

/** A student uploads for themselves: their own record, or a practical for a lesson of a course they take. */
async function studentMayUpload(user: SessionUser, purpose: UploadPurpose, ownerId?: string): Promise<boolean> {
  if (!user.studentId) return false;
  if (purpose === "id-proof" || purpose === "photo") return ownerId === undefined || ownerId === user.studentId;
  if (purpose !== "practical" || !ownerId) return false;
  const lesson = await col("lessons").findOne({ _id: ownerId }, { projection: { courseId: 1 } });
  if (!lesson) return false;
  return Boolean(await col("enrollments").findOne({ studentId: user.studentId, courseId: lesson.courseId }, { projection: { _id: 1 } }));
}

export async function presignUpload(user: SessionUser, input: z.infer<typeof presignInput>): Promise<Result<{ uploadId: string; uploadUrl: string; expiresIn: number; url: string }>> {
  const rule: PurposeRule = PURPOSES[input.purpose];
  const staffOk = user.role !== "student" && (rule.staff ?? []).some((p) => can(user.role, p));
  const studentOk = user.role === "student" && rule.student === true && (await studentMayUpload(user, input.purpose, input.ownerId));
  if (!staffOk && !studentOk) return fail("forbidden", "You can't upload this kind of file here.");

  const kind = TYPES[input.contentType.toLowerCase()];
  if (!kind || !rule.types.includes(kind)) {
    return fail("invalid", `Upload a ${rule.types.map((t) => EXT[t].toUpperCase()).join(", ")} file.`, "contentType");
  }
  if (input.size > rule.maxBytes) return fail("too_large", `This file is too big. The limit is ${Math.round(rule.maxBytes / MB)} MB.`, "size");
  if (!storageAvailable()) return fail("unavailable", "File uploads aren't set up yet. Paste a link instead.");

  const uploadId = newId();
  const ownerId = rule.ownerType === "student" && user.role === "student" ? user.studentId : input.ownerId;
  const key = `${input.purpose}/${new Date().getUTCFullYear()}/${uploadId}.${EXT[kind]}`;
  await col("uploads").insertOne({
    _id: uploadId,
    key,
    purpose: input.purpose,
    ownerType: rule.ownerType,
    ...(ownerId ? { ownerId } : {}),
    contentType: input.contentType.toLowerCase(),
    size: input.size,
    status: "pending",
    uploadedBy: user.userId,
    createdAt: new Date(),
  });
  const uploadUrl = await r2().presignPut(key, input.contentType.toLowerCase(), input.size, PUT_SECONDS);
  return ok({ uploadId, uploadUrl, expiresIn: PUT_SECONDS, url: fileUrl(uploadId) });
}

/** The first bytes every allowed type starts with. A renamed .exe or an HTML page posing as a PDF fails here. */
export function looksLike(kind: Kind, b: Uint8Array): boolean {
  const at = (offset: number, ...bytes: number[]) => bytes.every((x, i) => b[offset + i] === x);
  const ascii = (offset: number, text: string) => at(offset, ...[...text].map((c) => c.charCodeAt(0)));
  switch (kind) {
    case "pdf":
      return ascii(0, "%PDF-");
    case "png":
      return at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "jpeg":
      return at(0, 0xff, 0xd8, 0xff);
    case "webp":
      return ascii(0, "RIFF") && ascii(8, "WEBP");
    case "mp4":
      return ascii(4, "ftyp");
    case "zip":
      return at(0, 0x50, 0x4b, 0x03, 0x04);
  }
}

export async function completeUpload(user: SessionUser, uploadId: string): Promise<Result<{ uploadId: string; url: string }>> {
  const upload = await col("uploads").findOne({ _id: uploadId, uploadedBy: user.userId });
  if (!upload) return fail("not_found", "This upload wasn't found. Please upload the file again.");
  if (upload.status === "complete") return ok({ uploadId, url: fileUrl(uploadId) });

  const store = r2();
  const head = await store.head(upload.key);
  const kind = TYPES[upload.contentType];
  const bytes = head ? await store.firstBytes(upload.key, 16) : null;
  const good = head && head.size === upload.size && head.contentType.toLowerCase() === upload.contentType && bytes && kind && looksLike(kind, bytes);
  if (!good) {
    await store.remove(upload.key);
    await col("uploads").deleteOne({ _id: uploadId });
    return fail("invalid", head ? "This file isn't what its name says. Upload a real file of an allowed type." : "The file didn't arrive. Please upload it again.");
  }
  await col("uploads").updateOne({ _id: uploadId, status: "pending" }, { $set: { status: "complete" } });
  await audit(user, { entity: "upload", entityId: uploadId, action: "uploaded", summary: `Uploaded a ${upload.purpose} file` });
  return ok({ uploadId, url: fileUrl(uploadId) });
}

/** Lesson files open for staff, students of the course, and anyone when the lesson is a published free preview. */
async function lessonFileOpen(upload: UploadDoc, user: SessionUser | null): Promise<boolean> {
  const url = fileUrl(upload._id);
  const preview = await col("lessons").findOne(
    { $or: [{ videoUrl: url }, { pdfUrl: url }], isFreePreview: true, status: { $ne: "draft" } },
    { projection: { courseId: 1 } }
  );
  if (preview && (await col("courses").findOne({ _id: preview.courseId, published: true }, { projection: { _id: 1 } }))) return true;
  if (!user) return false;
  if (user.role !== "student") return true;
  if (!user.studentId || !upload.ownerId) return false;
  return Boolean(await col("enrollments").findOne({ studentId: user.studentId, courseId: upload.ownerId }, { projection: { _id: 1 } }));
}

async function mayRead(upload: UploadDoc, user: SessionUser | null): Promise<boolean> {
  if (user && upload.uploadedBy === user.userId) return true;
  switch (upload.purpose as UploadPurpose) {
    case "thumbnail":
      return true;
    case "lesson-video":
    case "lesson-pdf":
      return lessonFileOpen(upload, user);
    case "practical":
      return Boolean(user && user.role !== "student" && can(user.role, "practicals.review"));
    case "id-proof":
    case "photo":
      if (!user) return false;
      if (user.role === "student") return Boolean(user.studentId && upload.ownerId === user.studentId);
      return can(user.role, "students.view");
    default:
      return false;
  }
}

/**
 * The file, or 404 for both unknown and forbidden ids (so ids can't be probed). The link points at R2's own
 * domain, never ours, so no file can run as a page on our site. Images, PDFs and videos open in place (the
 * PDF viewer and video player need that); ZIP files download.
 */
export async function fileRedirect(user: SessionUser | null, uploadId: string): Promise<Result<{ location: string; public: boolean }>> {
  const notFound = fail("not_found", "File not found.");
  if (!recordId.safeParse(uploadId).success) return notFound;
  const upload = await col("uploads").findOne({ _id: uploadId, status: "complete" });
  if (!upload || !(await mayRead(upload, user))) return notFound;
  const download = upload.contentType === "application/zip";
  const location = await r2().presignGet(upload.key, {
    contentType: upload.contentType,
    ...(download ? { attachmentName: upload.key.split("/").pop() } : {}),
    expiresSec: GET_SECONDS,
  });
  return ok({ location, public: upload.purpose === "thumbnail" });
}
