import type {
  MessageChannel,
  MessageEvent,
  NotificationSettings,
  OtpChannel,
  OutboxMessage,
} from "@/data/types";
import { timeId } from "./ids";

export interface Recipient {
  name: string;
  email?: string;
  phone?: string;
  studentId?: string;
}

export interface MessageContent {
  subject: string;
  body: string;
}

export const CHANNEL_LABEL: Record<MessageChannel, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  sms: "SMS",
};

export const EVENT_LABEL: Record<MessageEvent, string> = {
  otp: "Sign-in code (OTP)",
  registration: "Registration done",
  fee_receipt: "Fee receipt",
  batch_assigned: "Batch assigned",
  live_reminder: "Live class reminder",
  password_reset: "Password reset code",
  fee_reminder: "Fee reminder",
  practical_due: "Practical due reminder",
  security_alert: "Security alerts to admins",
};

const CHANNELS: MessageChannel[] = ["email", "whatsapp", "sms"];

/** Channels with a provider set up. */
export function configuredChannels(settings: NotificationSettings): MessageChannel[] {
  return CHANNELS.filter((c) => settings[c].configured);
}

/** OTP options on the login page: every configured channel, when OTP messages are on. */
export function otpChannels(settings: NotificationSettings): OtpChannel[] {
  return settings.events.otp ? configuredChannels(settings) : [];
}

const addressFor = (channel: MessageChannel, to: Recipient) => (channel === "email" ? to.email : to.phone)?.trim();

/**
 * The messages to send for one event: one per configured channel the person can be reached on.
 * With `only`, just that channel (an OTP goes where the user asked for it).
 * The server's message queue follows the same rule.
 */
export function buildMessages(
  settings: NotificationSettings,
  event: MessageEvent,
  to: Recipient,
  content: MessageContent,
  only?: MessageChannel
): OutboxMessage[] {
  if (!settings.events[event]) return [];
  const channels = only ? [only].filter((c) => settings[c].configured) : configuredChannels(settings);
  const now = new Date().toISOString();
  return channels
    .map((channel) => ({ channel, address: addressFor(channel, to) }))
    .filter((c): c is { channel: MessageChannel; address: string } => Boolean(c.address))
    .map(({ channel, address }) => ({
      _id: timeId("msg"),
      event,
      channel,
      to: address,
      recipientName: to.name,
      studentId: to.studentId,
      subject: channel === "email" ? content.subject : undefined,
      body: content.body,
      status: "sent" as const,
      createdAt: now,
    }));
}

/** "a•••@gmail.com" or "•••• 1234": where a code was sent, without showing all of it. */
export function maskAddress(address: string): string {
  if (address.includes("@")) {
    const [name, domain] = address.split("@");
    return `${name.slice(0, 1)}•••@${domain}`;
  }
  const digits = address.replace(/\D/g, "");
  return `•••• ${digits.slice(-4)}`;
}
