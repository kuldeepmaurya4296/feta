import { API_CATALOGUE } from "@/lib/demo";
import { api } from "@/services/http";

export type MediaKind = "image" | "video" | "pdf";

interface UploadedMediaResult {
  url: string;
  fileName: string;
  sizeBytes: number;
  provider: "local-preview" | "r2";
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Draws a picture at most 1280 px wide. Null for a GIF (keeps its animation) or a picture the browser can't read. */
async function shrunkCanvas(file: File): Promise<HTMLCanvasElement | null> {
  if (file.type === "image/gif") return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas;
  } catch {
    return null;
  }
}

/** Shrinks a picture so it fits in browser storage. */
async function shrinkImage(file: File): Promise<string> {
  const canvas = await shrunkCanvas(file);
  return canvas ? canvas.toDataURL("image/webp", 0.82) : "";
}

/** The same, as a WebP file for the server: smaller to store and quicker to load. */
async function shrinkImageFile(file: File): Promise<File> {
  const canvas = await shrunkCanvas(file);
  const blob = canvas && (await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82)));
  if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
}

/** What the server takes for each kind (src/server/services/uploads.ts PURPOSES). */
const SERVER_PURPOSE = { image: "thumbnail", video: "lesson-video", pdf: "lesson-pdf" } as const;

/** File types the file picker offers. The server takes fewer types than the browser preview can play. */
export const UPLOAD_ACCEPT: Record<MediaKind, string> = API_CATALOGUE
  ? { image: "image/png,image/jpeg,image/webp", video: "video/mp4", pdf: "application/pdf" }
  : { image: "image/png,image/jpeg,image/webp,image/gif", video: "video/mp4,video/webm,video/quicktime", pdf: "application/pdf" };

/**
 * Upload to Cloudflare R2: the server checks the type and size and signs a link, the browser sends the file
 * straight to R2 (it never passes through our functions), then the server checks the stored file's first
 * bytes. The saved link is /api/v1/files/<id>, which checks who may open it each time.
 */
async function uploadToServer(file: File, kind: MediaKind): Promise<UploadedMediaResult> {
  const body = kind === "image" ? await shrinkImageFile(file) : file;
  const pre = await api<{ uploadId: string; uploadUrl: string }>("/api/v1/uploads/presign", {
    body: { purpose: SERVER_PURPOSE[kind], fileName: body.name.slice(0, 200), contentType: body.type, size: body.size },
  });
  if (!pre.ok) throw new Error(pre.error.message);
  let sent: Response;
  try {
    // Exactly the signed headers: the type, and the length the browser sets from the file.
    sent = await fetch(pre.data.uploadUrl, { method: "PUT", body, headers: { "content-type": body.type } });
  } catch {
    throw new Error("The upload didn't go through. Check your internet connection and try again.");
  }
  if (!sent.ok) throw new Error("The upload didn't go through. Please try again.");
  const done = await api<{ uploadId: string; url: string }>("/api/v1/uploads/complete", { body: { uploadId: pre.data.uploadId } });
  if (!done.ok) throw new Error(done.error.message);
  return { url: done.data.url, fileName: file.name, sizeBytes: body.size, provider: "r2" };
}

/**
 * Centralized media upload adapter for course and website media.
 * With NEXT_PUBLIC_API_CATALOGUE on, files go to Cloudflare R2 (see uploadToServer).
 * Otherwise images are shrunk and saved as Data URLs, so they survive a reload, and videos and PDFs (too big
 * for browser storage) play from a temporary ObjectURL until the page is reloaded.
 */
export async function uploadMediaAsset(
  file: File,
  kind: MediaKind
): Promise<UploadedMediaResult> {
  if (API_CATALOGUE) return uploadToServer(file, kind);
  const info = { fileName: file.name, sizeBytes: file.size, provider: "local-preview" as const };
  if (kind === "image") {
    const small = await shrinkImage(file);
    if (small) return { ...info, url: small };
    if (file.size > 1_000_000) throw new Error("This image is too large. Use one under 1 MB or paste a link.");
    return { ...info, url: await readAsDataUrl(file) };
  }
  return { ...info, url: URL.createObjectURL(file) };
}

export function formatFileSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Largest PDF the browser demo keeps (as a Data URL). The server will store bigger files. */
export const MAX_DOCUMENT_PDF_BYTES = 700_000;

/**
 * Uploads a document such as an ID proof or a practical file: a photo (shrunk) or a small PDF.
 * Both are kept as Data URLs, which travel inside the record they belong to: with registration on the API
 * (M3) the server keeps them on the student (up to about 700 KB) and serves them back by link. They never go
 * through the course-media upload, which visitors and front desk may not use.
 */
export async function uploadDocument(file: File): Promise<UploadedMediaResult> {
  if (file.type.startsWith("image/")) {
    const info = { fileName: file.name, sizeBytes: file.size, provider: "local-preview" as const };
    const small = await shrinkImage(file);
    if (small) return { ...info, url: small };
    if (file.size > 1_000_000) throw new Error("This image is too large. Use one under 1 MB.");
    return { ...info, url: await readAsDataUrl(file) };
  }
  if (file.type !== "application/pdf") throw new Error("Upload a photo (JPG, PNG) or a PDF.");
  if (file.size > MAX_DOCUMENT_PDF_BYTES)
    throw new Error(`This PDF is ${formatFileSize(file.size)}. Use one under ${formatFileSize(MAX_DOCUMENT_PDF_BYTES)}, or upload a photo of it.`);
  return { url: await readAsDataUrl(file), fileName: file.name, sizeBytes: file.size, provider: "local-preview" };
}

/**
 * Opens an uploaded file in a new tab. Browsers block opening `data:` URLs directly,
 * so those are turned into a temporary blob URL first.
 */
export async function openUploadedFile(url: string) {
  if (!url.startsWith("data:")) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const tab = window.open("", "_blank");
  const blob = await (await fetch(url)).blob();
  const blobUrl = URL.createObjectURL(blob);
  if (tab) tab.location.href = blobUrl;
  else window.location.assign(blobUrl);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
