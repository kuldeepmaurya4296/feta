export type MediaKind = "image" | "video" | "pdf";

export interface UploadedMediaResult {
  url: string;
  fileName: string;
  sizeBytes: number;
  provider: "local-preview" | "vercel-blob";
}

/**
 * Centralized media upload adapter.
 * Currently generates lightweight browser ObjectURLs for frontend preview.
 * Future Vercel Blob integration: replace the body with a POST to `/api/upload`
 * using `@vercel/blob/client` (`upload(...)`) without changing any UI components.
 */
export async function uploadMediaAsset(
  file: File,
  _kind: MediaKind
): Promise<UploadedMediaResult> {
  void _kind;
  const objectUrl = URL.createObjectURL(file);
  return {
    url: objectUrl,
    fileName: file.name,
    sizeBytes: file.size,
    provider: "local-preview",
  };
}

export function formatFileSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
