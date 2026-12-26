import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import { BSON, type Db } from "mongodb";
import { db } from "../db/client";
import { r2, storageAvailable } from "../integrations/r2";

/**
 * Daily backup while on Atlas Free (03-database.md §5): every collection as gzipped canonical EJSON lines
 * (dates and numbers keep their types) under `backups/<date>/` in the private R2 bucket, plus a manifest.
 * Kept 30 days by an R2 lifecycle rule. Restore reads the same files (`npm run db:restore`).
 */

/** Short-lived records that mean nothing after a restore (codes, grants, limits, retry keys). */
export const SKIPPED_IN_BACKUP = new Set(["otpCodes", "sessionGrants", "rateLimits", "idempotencyKeys"]);

export interface BackupManifest {
  date: string;
  startedAt: string;
  finishedAt: string;
  collections: { name: string; documents: number; bytes: number }[];
}

/** Lines of canonical EJSON, gzipped. */
export function encodeCollection(docs: object[]): Uint8Array {
  const text = docs.map((d) => BSON.EJSON.stringify(d, { relaxed: false })).join("\n");
  return new Uint8Array(gzipSync(Buffer.from(text, "utf8")));
}

export function decodeCollection(bytes: Uint8Array): Record<string, unknown>[] {
  const text = gunzipSync(bytes).toString("utf8");
  return text ? text.split("\n").filter(Boolean).map((line) => BSON.EJSON.parse(line, { relaxed: false }) as Record<string, unknown>) : [];
}

export async function exportBackup(date: string, database: Db = db()): Promise<BackupManifest | { skipped: "storage_not_set_up" }> {
  if (!storageAvailable()) return { skipped: "storage_not_set_up" };
  const startedAt = new Date().toISOString();
  const names = (await database.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((n) => !n.startsWith("system.") && !SKIPPED_IN_BACKUP.has(n))
    .sort();
  const collections: BackupManifest["collections"] = [];
  // One collection at a time keeps memory small; the whole database is under 0.5 GB on Atlas Free.
  for (const name of names) {
    const docs = await database.collection(name).find({}).toArray();
    const body = encodeCollection(docs);
    await r2().put(`backups/${date}/${name}.ejson.gz`, body, "application/gzip");
    collections.push({ name, documents: docs.length, bytes: body.byteLength });
  }
  const manifest: BackupManifest = { date, startedAt, finishedAt: new Date().toISOString(), collections };
  await r2().put(`backups/${date}/manifest.json`, new TextEncoder().encode(JSON.stringify(manifest, null, 2)), "application/json");
  return manifest;
}

/** Puts backed-up collections into an empty database (the restore drill or a real restore). */
export async function restoreCollections(database: Db, files: { name: string; bytes: Uint8Array }[]) {
  const existing = new Set((await database.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const clash = files.map((f) => f.name).filter((n) => existing.has(n));
  if (clash.length) throw new Error(`The target database already has ${clash.slice(0, 3).join(", ")}${clash.length > 3 ? "…" : ""}. Restore into an empty database.`);
  const out: { name: string; documents: number }[] = [];
  for (const f of files) {
    const docs = decodeCollection(f.bytes);
    for (let i = 0; i < docs.length; i += 1000) await database.collection(f.name).insertMany(docs.slice(i, i + 1000), { ordered: false });
    out.push({ name: f.name, documents: docs.length });
  }
  return out;
}
