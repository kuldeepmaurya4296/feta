import "server-only";
import { createHash } from "node:crypto";
import { col } from "../db/collections";
import { isDuplicateKey } from "./errors";

/**
 * Idempotency-Key for money and registration POSTs (04-rest-api.md "Conventions"). The first request with a
 * key runs; a retry with the same key and the same body gets the first answer back without running again;
 * the same key with a different body is refused. Keys are kept a day (TTL index on `createdAt`).
 *
 * The record is claimed before the work starts, so two copies sent at the same moment can't both run:
 * the second is told to wait and try again.
 */

const KEY = /^[A-Za-z0-9_-]{8,100}$/;

export type IdempotencyClaim =
  | { kind: "run"; id: string }
  | { kind: "replay"; status: number; body: unknown }
  | { kind: "busy" }
  | { kind: "mismatch" }
  | { kind: "bad_key" };

const sha = (text: string) => createHash("sha256").update(text).digest("base64url");

/** Stable JSON (sorted keys), so the same body always hashes the same. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/** `scope` keeps keys apart per caller and route, so one person's key can't replay another's answer. */
export async function claimIdempotencyKey(key: string, scope: string, body: unknown): Promise<IdempotencyClaim> {
  if (!KEY.test(key)) return { kind: "bad_key" };
  const id = sha(`${scope}\n${key}`);
  const bodyHash = sha(stable(body));
  const keys = col("idempotencyKeys");
  try {
    await keys.insertOne({ _id: id, bodyHash, status: 0, response: null, createdAt: new Date() });
    return { kind: "run", id };
  } catch (e) {
    if (!isDuplicateKey(e)) throw e;
  }
  const seen = await keys.findOne({ _id: id });
  if (!seen) return { kind: "busy" };
  if (seen.bodyHash !== bodyHash) return { kind: "mismatch" };
  if (seen.status === 0) return { kind: "busy" };
  return { kind: "replay", status: seen.status, body: seen.response };
}

/** Saves the answer for retries. Server errors aren't saved: the key is released so a retry runs again. */
export async function settleIdempotencyKey(id: string, status: number, body: unknown) {
  const keys = col("idempotencyKeys");
  if (status >= 500 || status === 429 || status === 0) {
    await keys.deleteOne({ _id: id });
    return;
  }
  await keys.updateOne({ _id: id }, { $set: { status, response: body } });
}
