import "server-only";
import type { ClientSession } from "mongodb";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import type { Result } from "@/lib/result";
import { col } from "../db/collections";
import { HttpError } from "../http/errors";
import type { SessionUser } from "../auth/session";
import { env } from "../env";
import { newId } from "../ids";
import { log } from "../log";

/** Cache tags for public reads (04-rest-api.md "Cache"). */
export const TAGS = {
  catalogue: "catalogue",
  website: "website",
  course: (id: string) => `course:${id}`,
} as const;

/**
 * Inside a `"use cache"` function: tag the entry and keep it an hour at most. Edits revalidate the tag at once;
 * the hour only bounds how stale a missed revalidation can get (for example after a seed).
 * Outside Next (tests, scripts) there is no cache to tag, so this does nothing.
 */
export function cacheFor(...tags: string[]) {
  try {
    cacheTag(...tags);
    cacheLife("hours");
  } catch {
    // Not inside a "use cache" scope.
  }
}

/** After an edit: public pages refresh on their next request (stale-while-revalidate, "max" profile). */
export function invalidate(...tags: string[]) {
  for (const tag of tags) {
    try {
      revalidateTag(tag, "max");
    } catch {
      // Outside a request (tests, scripts) there is nothing to revalidate.
      log.debug("revalidate_skipped", { tag });
    }
  }
}

/** One line in the activity log (Admin → Activity), written in the same transaction as the change. */
export async function audit(
  user: SessionUser,
  entry: { entity: string; entityId?: string; action: string; summary: string },
  session?: ClientSession
) {
  await col("activityLog").insertOne(
    { _id: newId(), at: new Date(), actorId: user.userId, actorRole: user.role, ...entry, summary: entry.summary.slice(0, 300) },
    { session }
  );
}

export const nowIso = () => new Date().toISOString();

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);

/** "canva", "canva-2", … like the browser store. `taken` is every slug in use except the item's own. */
export function uniqueSlug(text: string, taken: Iterable<string>, fallback: string) {
  const used = new Set(taken);
  const base = slugify(text) || fallback;
  let slug = base;
  for (let n = 2; used.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

/** Escapes text for a MongoDB regex, capped so a search can't be made slow (02-architecture.md §8). */
export const escapeRegex = (text: string) => text.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Today (or `at`) as YYYY-MM-DD in the academy's time zone (Asia/Kolkata), as dates on receipts read. */
export const indiaDate = (at: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: env().APP_TIMEZONE }).format(at);

/** A short reference for a centre payment when staff didn't type one, e.g. "CASH-7K2M9Q". */
export const paymentRef = (mode: string) => `${mode.toUpperCase().replace(/\s+/g, "")}-${newId().slice(-6).toUpperCase()}`;

/** Fields a browser never needs from a student document. */
export function publicStudent<T extends { nameLower?: string }>(doc: T): Omit<T, "nameLower"> {
  const { nameLower, ...rest } = doc;
  void nameLower;
  return rest;
}

/**
 * Services stop a transaction by throwing HttpError (that rolls it back); callers get the usual Result.
 * Anything else still throws, so the handler logs it as a real failure.
 */
export async function asResult<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return { ok: false, error: e.toAppError() };
    throw e;
  }
}
