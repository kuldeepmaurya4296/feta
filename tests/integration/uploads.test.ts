import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { SessionUser } from "@/server/auth/session";
import { col } from "@/server/db/collections";
import { seedDatabase } from "@/server/db/seed";
import { setR2ForTests, type R2Like } from "@/server/integrations/r2";
import { completeUpload, fileRedirect, looksLike, presignUpload } from "@/server/services/uploads";
import { setupTestDatabase } from "./db";

const testDb = setupTestDatabase("uploads");

/** In-memory stand-in for R2: "uploading" puts bytes under the key. */
const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
const fakeR2: R2Like = {
  presignPut: async (key) => `https://r2.test/${key}?signed=put`,
  presignGet: async (key, opts) => `https://r2.test/${key}?signed=get${opts.attachmentName ? "&download=1" : ""}`,
  head: async (key) => {
    const o = objects.get(key);
    return o ? { size: o.bytes.length, contentType: o.contentType } : null;
  },
  firstBytes: async (key, n) => objects.get(key)?.bytes.slice(0, n) ?? null,
  remove: async (key) => void objects.delete(key),
  put: async () => {},
};

const admin: SessionUser = { userId: "acc_admin", role: "admin", status: "active" };
const desk: SessionUser = { userId: "acc_front_desk", role: "front_desk", status: "active" };
const zoya: SessionUser = { userId: "acc_stu_01", role: "student", status: "active", studentId: "stu_01" };
const other: SessionUser = { userId: "acc_stu_03", role: "student", status: "active", studentId: "stu_03" };

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const PDF = new TextEncoder().encode("%PDF-1.7\n%....");
const HTML = new TextEncoder().encode("<html><script>alert(1)</script></html>");

beforeAll(async () => {
  await seedDatabase(testDb());
  setR2ForTests(fakeR2);
}, 120_000);
afterAll(() => setR2ForTests(undefined));

/** presign → put the bytes where the URL points → complete. */
async function upload(user: SessionUser, purpose: string, contentType: string, bytes: Uint8Array, ownerId?: string) {
  const pre = await presignUpload(user, { purpose: purpose as never, fileName: "f", contentType, size: bytes.length, ...(ownerId ? { ownerId } : {}) });
  if (!pre.ok) return pre;
  const key = new URL(pre.data.uploadUrl).pathname.slice(1);
  objects.set(key, { bytes, contentType });
  return completeUpload(user, pre.data.uploadId);
}

describe("who may upload what", () => {
  test("SVG, HTML and other types are refused for every purpose", async () => {
    for (const type of ["image/svg+xml", "text/html", "application/javascript", "application/x-msdownload"]) {
      expect(await presignUpload(admin, { purpose: "thumbnail", fileName: "x", contentType: type, size: 10 }), type).toMatchObject({ ok: false, error: { field: "contentType" } });
    }
  });

  test("size limits are checked before any link is made", async () => {
    expect(await presignUpload(admin, { purpose: "thumbnail", fileName: "x", contentType: "image/png", size: 3 * 1024 * 1024 })).toMatchObject({ ok: false, error: { code: "too_large" } });
  });

  test("students can't upload course files; front desk can't upload lesson videos", async () => {
    expect(await presignUpload(zoya, { purpose: "thumbnail", fileName: "x", contentType: "image/png", size: 10 })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await presignUpload(desk, { purpose: "lesson-video", fileName: "x", contentType: "video/mp4", size: 10, ownerId: "course_01_launchpad" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  test("a practical only for a lesson of a course the student takes", async () => {
    const enrolled = (await col("enrollments").findOne({ studentId: "stu_01" }))!;
    const lesson = (await col("lessons").findOne({ courseId: enrolled.courseId }))!;
    const notMine = (await col("lessons").findOne({ courseId: { $nin: await col("enrollments").distinct("courseId", { studentId: "stu_01" }) } }))!;
    expect(await presignUpload(zoya, { purpose: "practical", fileName: "x", contentType: "application/pdf", size: 10, ownerId: lesson._id })).toMatchObject({ ok: true });
    expect(await presignUpload(zoya, { purpose: "practical", fileName: "x", contentType: "application/pdf", size: 10, ownerId: notMine._id })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  test("a student's id proof is always filed under their own record, whatever id they send", async () => {
    const pre = await presignUpload(zoya, { purpose: "id-proof", fileName: "x", contentType: "application/pdf", size: 10, ownerId: "stu_03" });
    expect(pre).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const mine = await presignUpload(zoya, { purpose: "id-proof", fileName: "x", contentType: "application/pdf", size: 10 });
    if (!mine.ok) throw new Error("expected presign");
    expect((await col("uploads").findOne({ _id: mine.data.uploadId }))?.ownerId).toBe("stu_01");
  });

  test("the R2 key is made by the server; the file name can't steer it", async () => {
    const pre = await presignUpload(admin, { purpose: "thumbnail", fileName: "../../etc/passwd.png", contentType: "image/png", size: 10 });
    if (!pre.ok) throw new Error("expected presign");
    expect(pre.data.uploadUrl).not.toContain("passwd");
    expect(pre.data.uploadUrl).toMatch(/\/thumbnail\/\d{4}\/[a-f0-9]{24}\.png/);
  });
});

describe("complete: the file must be what it claims", () => {
  test("a real PNG is kept and gets a file link", async () => {
    expect(await upload(admin, "thumbnail", "image/png", PNG)).toMatchObject({ ok: true, data: { url: expect.stringMatching(/^\/api\/v1\/files\/[a-f0-9]{24}$/) } });
  });

  test("an HTML page uploaded as a PDF is deleted, record and object", async () => {
    const res = await upload(admin, "lesson-pdf", "application/pdf", HTML, "course_01_launchpad");
    expect(res).toMatchObject({ ok: false, error: { code: "invalid" } });
    expect([...objects.values()].some((o) => o.bytes === HTML)).toBe(false);
  });

  test("a file of another size than presigned is refused", async () => {
    const pre = await presignUpload(admin, { purpose: "thumbnail", fileName: "x", contentType: "image/png", size: 5 });
    if (!pre.ok) throw new Error("expected presign");
    objects.set(new URL(pre.data.uploadUrl).pathname.slice(1), { bytes: PNG, contentType: "image/png" });
    expect(await completeUpload(admin, pre.data.uploadId)).toMatchObject({ ok: false });
  });

  test("only the uploader can complete; a missing file is reported", async () => {
    const pre = await presignUpload(admin, { purpose: "thumbnail", fileName: "x", contentType: "image/png", size: PNG.length });
    if (!pre.ok) throw new Error("expected presign");
    expect(await completeUpload(desk, pre.data.uploadId)).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await completeUpload(admin, pre.data.uploadId)).toMatchObject({ ok: false, error: { message: expect.stringContaining("didn't arrive") } });
  });

  test("first-byte checks for every allowed type", () => {
    expect(looksLike("pdf", PDF)).toBe(true);
    expect(looksLike("pdf", HTML)).toBe(false);
    expect(looksLike("png", PNG)).toBe(true);
    expect(looksLike("jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(looksLike("webp", new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe(true);
    expect(looksLike("mp4", new TextEncoder().encode("\0\0\0\x18ftypmp42"))).toBe(true);
    expect(looksLike("zip", new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(looksLike("zip", PNG)).toBe(false);
  });
});

describe("reading files", () => {
  test("another student's id proof is 404, the same as a missing file; staff with students.view can open it", async () => {
    const res = await upload(zoya, "id-proof", "application/pdf", PDF);
    if (!res.ok) throw new Error("expected upload");
    expect(await fileRedirect(other, res.data.uploadId)).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await fileRedirect(null, res.data.uploadId)).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await fileRedirect(other, "000000000000000000000000")).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(await fileRedirect(zoya, res.data.uploadId)).toMatchObject({ ok: true });
    expect(await fileRedirect(desk, res.data.uploadId)).toMatchObject({ ok: true, data: { public: false } });
  });

  test("thumbnails are public; lesson files need the course (or a free preview)", async () => {
    const thumb = await upload(admin, "thumbnail", "image/png", PNG);
    if (!thumb.ok) throw new Error("expected upload");
    expect(await fileRedirect(null, thumb.data.uploadId)).toMatchObject({ ok: true, data: { public: true } });

    const enrolled = (await col("enrollments").findOne({ studentId: "stu_01" }))!;
    const pdf = await upload(admin, "lesson-pdf", "application/pdf", PDF, enrolled.courseId);
    if (!pdf.ok) throw new Error("expected upload");
    expect(await fileRedirect(zoya, pdf.data.uploadId)).toMatchObject({ ok: true });
    expect(await fileRedirect(null, pdf.data.uploadId)).toMatchObject({ ok: false });
    const notEnrolled = await col("enrollments").distinct("studentId", { courseId: enrolled.courseId });
    const outsider = (await col("students").findOne({ _id: { $nin: notEnrolled } }))!;
    expect(await fileRedirect({ ...zoya, userId: "acc_x", studentId: outsider._id }, pdf.data.uploadId)).toMatchObject({ ok: false });

    // Used as a free preview of a published course: anyone may open it.
    const preview = (await col("lessons").findOne({ isFreePreview: true }))!;
    await col("lessons").updateOne({ _id: preview._id }, { $set: { pdfUrl: pdf.data.url } });
    expect(await fileRedirect(null, pdf.data.uploadId)).toMatchObject({ ok: true });
  });

  test("a pending (never completed) upload can't be opened", async () => {
    const pre = await presignUpload(admin, { purpose: "thumbnail", fileName: "x", contentType: "image/png", size: 10 });
    if (!pre.ok) throw new Error("expected presign");
    expect(await fileRedirect(admin, pre.data.uploadId)).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  test("ZIP files download instead of opening", async () => {
    const enrolled = (await col("enrollments").findOne({ studentId: "stu_01" }))!;
    const lesson = (await col("lessons").findOne({ courseId: enrolled.courseId }))!;
    const zip = await upload(zoya, "practical", "application/zip", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]), lesson._id);
    if (!zip.ok) throw new Error("expected upload");
    const res = await fileRedirect(zoya, zip.data.uploadId);
    expect(res.ok && res.data.location).toContain("download=1");
  });
});
