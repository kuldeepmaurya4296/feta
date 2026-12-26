import { handler } from "@/server/http/handler";
import { razorpayWebhook } from "@/server/services/webhooks";

export const maxDuration = 20;

/** Razorpay's server calls this: no session, no Origin; the HMAC signature on the raw body is the check. */
export const POST = handler({
  access: "public",
  origin: "skip",
  maxBodyBytes: 256 * 1024,
  run: ({ req }) => razorpayWebhook(req),
});
