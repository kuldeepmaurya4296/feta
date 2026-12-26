import "server-only";
import type { ClientSession, Db } from "mongodb";
import { col } from "./collections";
import { isDuplicateKey } from "../http/errors";

/**
 * Human numbers (roll, receipt, refund, certificate) from one atomic `$inc` each, taken inside the same
 * transaction as the record, so an aborted payment leaves no gap and two requests never get the same number.
 */
export async function nextSeq(id: string, opts: { session?: ClientSession; db?: Db } = {}): Promise<number> {
  const counters = col("counters", opts.db);
  for (let attempt = 0; ; attempt++) {
    try {
      const doc = await counters.findOneAndUpdate(
        { _id: id },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: "after", session: opts.session }
      );
      if (!doc) throw new Error(`Counter ${id} was not returned`);
      return doc.seq;
    } catch (e) {
      // Two first-ever upserts of the same counter can race on _id; the retry finds the document.
      if (isDuplicateKey(e) && attempt === 0) continue;
      throw e;
    }
  }
}

/** Raises a counter to at least `value` (never lowers it). Used after seeding existing numbers. */
export async function raiseCounter(id: string, value: number, database?: Db) {
  await col("counters", database).updateOne({ _id: id }, { $max: { seq: value } }, { upsert: true });
}

/** Indian financial year (April to March) of a moment, in Asia/Kolkata: "2026-27". */
export function financialYear(at: Date, timeZone = "Asia/Kolkata"): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "numeric" }).formatToParts(at);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** "2026-27" → "26-27", the year part of receipt and refund numbers. */
export const shortFinancialYear = (at: Date = new Date()) => financialYear(at).slice(2);

/**
 * Number formats. Roll and certificate numbers are the same as the browser makes them
 * (src/context/LMSContext.tsx). Receipts and refunds restart every financial year, as GST invoices must, and
 * stay within GST's 16 characters: "FETA/26-27/0001", "FRF/26-27/0001". Pass the short financial year.
 */
export const NUMBER_FORMATS = {
  roll: { counter: (year: string) => `roll-${year}`, format: (year: string, n: number) => `FETA-${year}-${String(n).padStart(3, "0")}`, pattern: /^FETA-(\d{4})-(\d+)$/ },
  certificate: { counter: (year: string) => `certificate-${year}`, format: (year: string, n: number) => `FETA-CERT-${year}-${String(n).padStart(3, "0")}`, pattern: /^FETA-CERT-(\d{4})-(\d+)$/ },
  receipt: { counter: (fy: string) => `receipt-${fy}`, format: (fy: string, n: number) => `FETA/${fy}/${String(n).padStart(4, "0")}`, pattern: /^FETA\/(\d{2}-\d{2})\/(\d+)$/ },
  transaction: { counter: () => "transaction", format: (_: string, n: number) => `FETA-TXN-${n}`, pattern: /^FETA-TXN-()(\d+)$/, start: 5000 },
  refund: { counter: (fy: string) => `refund-${fy}`, format: (fy: string, n: number) => `FRF/${fy}/${String(n).padStart(4, "0")}`, pattern: /^FRF\/(\d{2}-\d{2})\/(\d+)$/ },
} as const;

export type NumberKind = keyof typeof NUMBER_FORMATS;

/** Next number of a kind, e.g. `await nextNumber("roll", "2026", { session })` → "FETA-2026-014". */
export async function nextNumber(kind: NumberKind, year: string, opts: { session?: ClientSession; db?: Db } = {}) {
  const f = NUMBER_FORMATS[kind];
  const start = "start" in f ? f.start : 0;
  const n = await nextSeq(f.counter(year), opts);
  return f.format(year, n + start);
}

/** Highest number already used per counter, from existing values (seed data or an import). */
export function countersFromExisting(kind: NumberKind, values: (string | undefined)[]): Map<string, number> {
  const f = NUMBER_FORMATS[kind];
  const start = "start" in f ? f.start : 0;
  const out = new Map<string, number>();
  for (const v of values) {
    const m = v ? f.pattern.exec(v) : null;
    if (!m) continue;
    const id = f.counter(m[1]);
    out.set(id, Math.max(out.get(id) ?? 0, Number(m[2]) - start));
  }
  return out;
}
