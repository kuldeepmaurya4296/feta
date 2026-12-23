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

/** Shrinks a picture to at most 1280 px wide so it fits in browser storage. GIFs keep their animation. */
async function shrinkImage(file: File): Promise<string> {
  if (file.type === "image/gif") return "";
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/webp", 0.82);
  } catch {
    return "";
  }
}

/**
 * Centralized media upload adapter.
 * Images are shrunk and saved as Data URLs, so they survive a reload.
 * Videos and PDFs are too big for browser storage: they play from a temporary ObjectURL until the
 * page is reloaded, until this is wired to `/api/upload` (Cloudflare R2 presigned URLs).
 */
export async function uploadMediaAsset(
  file: File,
  kind: MediaKind
): Promise<UploadedMediaResult> {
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
 * Both are kept as Data URLs so they survive a reload, until `/api/upload` stores them on the server.
 */
export async function uploadDocument(file: File): Promise<UploadedMediaResult> {
  if (file.type.startsWith("image/")) return uploadMediaAsset(file, "image");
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
