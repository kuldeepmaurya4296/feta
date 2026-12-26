import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { col } from "../db/collections";
import { env, smtpConfigured } from "../env";
import { errorFields, log, maskEmail } from "../log";

/**
 * Email over SMTP (Gmail for now, decision F). Sending is counted per India day: OTP and receipts
 * (priority 1) always go; other mail stops at EMAIL_DAILY_LIMIT and waits for the outbox (M3).
 */
export interface Email {
  to: string;
  subject: string;
  text: string;
  /** 1 = sign-in codes and receipts; 2 = everything else. */
  priority: 1 | 2;
}

export type SendResult = { sent: true } | { sent: false; reason: "not_configured" | "daily_limit" | "failed" };

type Sender = (mail: Email) => Promise<void>;

let transport: Transporter | undefined;
let testSender: Sender | undefined;

/** Tests capture mail instead of sending it. */
export function setMailSenderForTests(sender: Sender | undefined) {
  testSender = sender;
}

function smtpSender(): Sender {
  const e = env();
  transport ??= nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_SECURE,
    auth: { user: e.SMTP_USER, pass: e.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return async (mail) => {
    await transport!.sendMail({ from: e.SMTP_FROM ?? e.SMTP_USER, to: mail.to, subject: mail.subject, text: mail.text });
  };
}

/** Email can be sent: SMTP is set up (or a test sender is in place). */
export const mailAvailable = () => Boolean(testSender) || smtpConfigured();

const indiaDay = (at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: env().APP_TIMEZONE }).format(at);

export async function sendEmail(mail: Email): Promise<SendResult> {
  const sender = testSender ?? (smtpConfigured() ? smtpSender() : undefined);
  if (!sender) return { sent: false, reason: "not_configured" };

  const limit = env().EMAIL_DAILY_LIMIT;
  const day = await col("counters").findOneAndUpdate(
    { _id: `email:${indiaDay()}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  const count = day?.seq ?? 1;
  if (count > limit && mail.priority !== 1) {
    await col("counters").updateOne({ _id: `email:${indiaDay()}` }, { $inc: { seq: -1 } });
    return { sent: false, reason: "daily_limit" };
  }
  if (count === Math.floor(limit * 0.9)) log.warn("email_daily_limit_near", { count, limit });

  try {
    await sender(mail);
    return { sent: true };
  } catch (e) {
    log.error("email_send_failed", { to: maskEmail(mail.to), ...errorFields(e) });
    return { sent: false, reason: "failed" };
  }
}
