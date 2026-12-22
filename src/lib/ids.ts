/**
 * Ids and document numbers made in the browser. With the backend, the server makes every one of these
 * (MongoDB ObjectIds and counters for roll, receipt, refund and certificate numbers); only this file changes.
 */
let idSeq = 0;

/** Unique within a session even when several are made in the same millisecond. */
export const timeId = (prefix: string) => `${prefix}_${Date.now()}${idSeq++ ? `_${idSeq.toString(36)}` : ""}`;

/** Six-digit reference from the clock, for payment references. */
export const shortRef = () => Date.now().toString().slice(-6);

/** Short public code printed on certificates, e.g. "7KQ-29D". */
export const makeVerifyCode = () =>
  `${Math.random().toString(36).slice(2, 5)}-${Math.random().toString(36).slice(2, 5)}`.toUpperCase();

/** Next free number for a prefix like "FETA-2027-" (max existing + 1, so deletions never cause repeats). */
export function nextSequence(existing: string[], prefix: string, start: number, pad = 0) {
  const max = existing
    .filter((v) => v.startsWith(prefix))
    .map((v) => Number(v.slice(prefix.length)))
    .filter((n) => Number.isFinite(n))
    .reduce((m, n) => Math.max(m, n), start);
  return `${prefix}${String(max + 1).padStart(pad, "0")}`;
}

/** Payment reference like "UPI-482913". The gateway (Razorpay) gives the real one. */
export const paymentReference = (mode: string) =>
  `${mode.toUpperCase().replace(/\s+/g, "")}-${Math.floor(100000 + Math.random() * 900000)}`;
