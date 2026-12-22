import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Rupees with paise (two decimals), for tax lines on invoices. */
export function formatPaise(amount: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface ParsedVideo {
  provider: "youtube" | "vimeo" | "loom" | "gdrive" | "mp4" | "external";
  embedUrl: string;
  originalUrl: string;
}

/**
 * Validates that a URL uses an allowlisted protocol (https, http, optional blob, or relative path).
 * Returns "" for unsafe schemes like javascript: or data: or protocol-relative //.
 * allowImageData also accepts uploaded pictures (data:image/png, jpeg, webp, gif) — for <img> only.
 */
export function safeUrl(
  url: string,
  opts: { allowRelative?: boolean; allowBlob?: boolean; allowImageData?: boolean } = {}
): string {
  const clean = (url || "").trim();
  if (!clean) return "";
  if (opts.allowRelative && clean.startsWith("/") && !clean.startsWith("//")) {
    return clean;
  }
  if (opts.allowBlob && clean.startsWith("blob:")) {
    return clean;
  }
  if (opts.allowImageData && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(clean)) {
    return clean;
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return clean;
    }
    return "";
  } catch {
    return "";
  }
}

export function parseVideoUrl(url: string): ParsedVideo {
  const clean = safeUrl(url, { allowBlob: true, allowRelative: true });
  if (!clean) {
    return { provider: "external", embedUrl: "", originalUrl: "" };
  }

  // YouTube watch / share / embed
  const ytMatch = clean.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch) {
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0`,
      originalUrl: clean,
    };
  }

  // Vimeo
  const vimeoMatch = clean.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) {
    return {
      provider: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      originalUrl: clean,
    };
  }

  // Loom
  const loomMatch = clean.match(/loom\.com\/(?:share|embed)\/([A-Za-z0-9]+)/);
  if (loomMatch) {
    return {
      provider: "loom",
      embedUrl: `https://www.loom.com/embed/${loomMatch[1]}`,
      originalUrl: clean,
    };
  }

  // Google Drive
  const gdriveMatch = clean.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gdriveMatch) {
    return {
      provider: "gdrive",
      embedUrl: `https://drive.google.com/file/d/${gdriveMatch[1]}/preview`,
      originalUrl: clean,
    };
  }

  // Direct MP4 / WebM or local uploaded blob video
  if (clean.startsWith("blob:") || /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(clean)) {
    return { provider: "mp4", embedUrl: clean, originalUrl: clean };
  }

  return { provider: "external", embedUrl: clean, originalUrl: clean };
}

export interface DynamicLessonStep {
  key: string;
  type: "prequiz" | "video" | "pdf" | "notes" | "practical";
  label: string;
}

export function getLessonSteps(lesson: {
  _id: string;
  videoUrl?: string;
  pdfUrl?: string;
  pdfTitle?: string;
  content?: string;
  resources?: { label: string }[];
  practicalPrompt?: string;
  preQuiz?: { question: string };
  stepOrder?: ("prequiz" | "video" | "pdf" | "notes" | "practical")[];
}): DynamicLessonStep[] {
  const defaultOrder: ("prequiz" | "video" | "pdf" | "notes" | "practical")[] = [
    "prequiz",
    "video",
    "pdf",
    "notes",
    "practical",
  ];
  const order = lesson.stepOrder?.length ? lesson.stepOrder : defaultOrder;
  const steps: DynamicLessonStep[] = [];

  for (const type of order) {
    if (type === "prequiz" && lesson.preQuiz?.question) {
      steps.push({ key: `${lesson._id}:prequiz`, type: "prequiz", label: "Pre-Quiz Check" });
    } else if (type === "video" && lesson.videoUrl?.trim()) {
      steps.push({ key: `${lesson._id}:video`, type: "video", label: "Video Lesson" });
    } else if (type === "pdf" && lesson.pdfUrl?.trim()) {
      steps.push({
        key: `${lesson._id}:pdf`,
        type: "pdf",
        label: lesson.pdfTitle ? `PDF: ${lesson.pdfTitle}` : "PDF Workbook",
      });
    } else if (
      type === "notes" &&
      (lesson.content?.trim() || (lesson.resources && lesson.resources.length > 0))
    ) {
      steps.push({ key: `${lesson._id}:notes`, type: "notes", label: "Reading & Resources" });
    } else if (type === "practical" && lesson.practicalPrompt?.trim()) {
      steps.push({ key: `${lesson._id}:practical`, type: "practical", label: "Practical Task" });
    }
  }

  // A lesson with no material yet still needs one step, or it could never be completed.
  if (steps.length === 0) {
    steps.push({ key: `${lesson._id}:notes`, type: "notes", label: "Reading & Resources" });
  }
  return steps;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
) {
  // Text starting with = + - @ would run as a formula in Excel, so it gets a leading apostrophe.
  const escape = (val: string | number) => {
    const text = String(val ?? "");
    const safe = typeof val === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Saves data as a pretty-printed JSON file. */
export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** "1 lesson", "3 lessons". Pass the plural when it isn't just word + "s". */
export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`;
}
