import "server-only";
import { recordId } from "@/lib/schemas/catalogue";
import { HttpError } from "./errors";

/** A record id from the URL. A malformed id is simply "not found", like an unknown one. */
export function idParam(params: Record<string, string | string[]>, name: string): string {
  const raw = params[name];
  const parsed = recordId.safeParse(typeof raw === "string" ? raw : "");
  if (!parsed.success) throw new HttpError("not_found", "Not found.");
  return parsed.data;
}

/** A positive whole number from the URL (day numbers). */
export function intParam(params: Record<string, string | string[]>, name: string, max = 10_000): number {
  const raw = params[name];
  const n = typeof raw === "string" && /^\d{1,6}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > max) throw new HttpError("not_found", "Not found.");
  return n;
}

/** A slug or an id from the URL. */
export function slugParam(params: Record<string, string | string[]>, name: string): string {
  const raw = params[name];
  if (typeof raw !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(raw)) throw new HttpError("not_found", "Not found.");
  return raw;
}

/** A YYYY-MM-DD date from the URL. */
export function dateParam(params: Record<string, string | string[]>, name: string): string {
  const raw = params[name];
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) throw new HttpError("not_found", "Not found.");
  return raw;
}

/** `?date=YYYY-MM-DD` from the query string (today in the academy's time zone if absent is up to the caller). */
export function dateQuery(req: Request): string {
  const raw = new URL(req.url).searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) throw new HttpError("invalid", "Add ?date=YYYY-MM-DD.", "date");
  return raw;
}
