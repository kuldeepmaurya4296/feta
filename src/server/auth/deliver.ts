import "server-only";
import type { OtpChannel } from "@/data/types";
import { demoCodesAllowed, env } from "../env";
import { mailAvailable, sendEmail } from "../integrations/mail";
import { log, maskEmail, maskPhone } from "../log";

/** Channels that can carry a code right now: email when SMTP is set (or in the demo), WhatsApp and SMS from M3. */
export function codeChannels(): OtpChannel[] {
  return mailAvailable() || demoCodesAllowed() ? ["email"] : [];
}

const WHAT: Record<string, string> = {
  login: "sign-in",
  reset: "password reset",
  registration: "registration",
  second_step: "admin sign-in",
};

/**
 * Sends a code. Never logs the code or the full address. In the demo (never on Production) the code also
 * comes back so the page can show it, as the browser demo does today.
 */
export async function deliverCode(opts: { channel: OtpChannel; to: string; code: string; purpose: string }) {
  const what = WHAT[opts.purpose] ?? "sign-in";
  const minutes = env().OTP_EXPIRY_MINUTES;
  const text = `${opts.code} is your FETA ${what} code. It works for ${minutes} minutes. Never share it with anyone.`;
  let delivered = false;
  if (opts.channel === "email") {
    const res = await sendEmail({ to: opts.to, subject: `Your FETA ${what} code`, text, priority: 1 });
    delivered = res.sent;
    if (!res.sent && res.reason !== "not_configured") log.warn("otp_not_delivered", { channel: "email", to: maskEmail(opts.to), reason: res.reason });
  } else {
    log.warn("otp_channel_not_built", { channel: opts.channel, to: maskPhone(opts.to) });
  }
  return { delivered, demoCode: demoCodesAllowed() ? opts.code : undefined };
}
