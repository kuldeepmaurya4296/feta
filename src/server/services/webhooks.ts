import "server-only";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/result";
import { webhookSignatureValid } from "../integrations/razorpay";
import { log } from "../log";
import { handleWebhook } from "./payments";
import { countBadSignature } from "./security-alerts";

const MAX_BYTES = 256 * 1024;

/**
 * Razorpay webhook (07 §1): the signature is checked on the exact bytes received, before anything is parsed.
 * A bad signature gets 400 and nothing is stored. A good one is answered 2xx even for events we ignore, so
 * Razorpay doesn't keep retrying them.
 */
export async function razorpayWebhook(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BYTES) return fail("too_large", "Too large.");
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return fail("too_large", "Too large.");
  if (!webhookSignatureValid(raw, req.headers.get("x-razorpay-signature"))) {
    log.warn("webhook_signature_invalid", { bytes: raw.length });
    await countBadSignature("webhook");
    return fail("invalid", "Bad signature.");
  }
  let body: { event?: string; id?: string };
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("invalid", "Not JSON.");
  }
  const eventId = req.headers.get("x-razorpay-event-id") ?? (typeof body.id === "string" ? body.id : "");
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(eventId)) return fail("invalid", "No event id.");
  const res = await handleWebhook(eventId, body as Parameters<typeof handleWebhook>[1]);
  return ok({ received: true, duplicate: !res.handled });
}
