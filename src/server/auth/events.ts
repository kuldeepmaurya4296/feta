import "server-only";
import { col } from "../db/collections";
import type { AuthEventDoc, AuthEventType } from "../db/types";
import { runAfter } from "../http/after";
import { newId } from "../ids";
import { maskEmail, maskIp, maskPhone } from "../log";

/** Masks an identifier for the security log: emails and phones partly hidden, roll numbers kept. */
export function maskIdentifier(raw: string): string {
  const v = raw.trim();
  if (v.includes("@")) return maskEmail(v.toLowerCase());
  if (/^[\d\s+()-]{10,}$/.test(v)) return maskPhone(v);
  return v.toUpperCase().slice(0, 40);
}

/** Security log entry (`authEvents`, kept 180 days). Written after the response; never blocks or fails it. */
export function recordAuthEvent(
  type: AuthEventType,
  fields: Omit<AuthEventDoc, "_id" | "at" | "type" | "ip"> & { ip?: string }
) {
  const { ip, ...rest } = fields;
  runAfter(() => col("authEvents").insertOne({ _id: newId(), at: new Date(), type, ...rest, ...(ip ? { ip: maskIp(ip) } : {}) }));
}
