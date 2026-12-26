import "server-only";
import { phoneDigits } from "@/lib/validation";

/**
 * What a person typed to sign in: an email, an Indian mobile number or a roll number. Normalised the same
 * way everywhere (02-architecture.md §8): emails lowercased, phones as 10 digits, roll numbers uppercased.
 */
export type Identifier =
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string }
  | { kind: "roll"; value: string };

export function parseIdentifier(raw: string): Identifier | null {
  const v = raw.trim();
  if (!v || v.length > 120) return null;
  if (v.includes("@")) {
    const email = v.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { kind: "email", value: email } : null;
  }
  const digits = phoneDigits(v);
  if (/^[6-9]\d{9}$/.test(digits) && /^[\d\s+()-]+$/.test(v)) return { kind: "phone", value: digits };
  if (/^[A-Za-z0-9-]{4,40}$/.test(v)) return { kind: "roll", value: v.toUpperCase() };
  return null;
}
