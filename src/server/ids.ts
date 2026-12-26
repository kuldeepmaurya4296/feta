import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { ObjectId } from "mongodb";

/** New document id: an ObjectId as a hex string, so every _id is a string (02-architecture.md §8). */
export const newId = (): string => new ObjectId().toHexString();

/** Letters and digits that can't be misread (no 0/O, 1/I/L). */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Random public code, e.g. a certificate verify code. 10 characters ≈ 49 bits: can't be guessed or walked. */
export function randomCode(length = 10): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** Six-digit one-time code. */
export const otpCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Opaque random token (URL-safe), e.g. a post-registration sign-in token. */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");
