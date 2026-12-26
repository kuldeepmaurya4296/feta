"use client";

import { useState } from "react";
import { Mail, MessageCircle, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { JobsCard } from "./JobsCard";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { toast } from "sonner";
import type { MessageChannel, MessageEvent } from "@/data/types";
import { DEMO_MODE } from "@/lib/demo";
import { CHANNEL_LABEL, EVENT_LABEL } from "@/lib/messaging";
import { formatDate } from "@/lib/utils";

const CHANNEL_ICON = { email: Mail, whatsapp: MessageCircle, sms: Smartphone };
const CHANNEL_PROVIDER: Record<MessageChannel, string> = {
  email: "SMTP server",
  whatsapp: "WhatsApp Business API",
  sms: "SMS gateway",
};
const PAGE_SIZE = 10;

/**
 * Message channels, which events send a message, and the log of sent messages.
 * A channel works once its provider is set up on the server (.env); messages go out on every working channel.
 */
export function NotificationSettingsPanel() {
  const { notificationSettings: settings, outbox } = useLMS();
  const { settings: settingsService } = useServices();
  const updateNotificationSettings = (patch: Parameters<typeof settingsService.updateNotificationSettings>[0]) =>
    settingsService.updateNotificationSettings(patch).then((r) => !r.ok && toast.error(r.error.message));
  const [channelFilter, setChannelFilter] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const q = query.trim().toLowerCase();
  const log = outbox
    .filter((m) => !channelFilter || m.channel === channelFilter)
    .filter((m) => !q || `${m.recipientName} ${m.to} ${m.subject ?? ""} ${m.body}`.toLowerCase().includes(q))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const current = Math.min(page, Math.max(1, Math.ceil(log.length / PAGE_SIZE)));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Message channels</CardTitle>
          <p className="text-xs text-slate-500">
            Messages go out on every channel that is set up. With only email set up, students get email only.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {(["email", "whatsapp", "sms"] as const).map((c) => {
            const Icon = CHANNEL_ICON[c];
            const cfg = settings[c];
            return (
              <div key={c} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <Icon className="h-4 w-4 text-teal-600" /> {CHANNEL_LABEL[c]}
                  </p>
                  <Badge variant={cfg.configured ? "success" : "secondary"}>{cfg.configured ? "Working" : "Not set up"}</Badge>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Needs: {CHANNEL_PROVIDER[c]}</p>
                <label htmlFor={`sender-${c}`} className="mt-3 block text-xs font-semibold">
                  {c === "email" ? "From address" : c === "whatsapp" ? "WhatsApp number" : "Sender ID"}
                </label>
                <Input
                  id={`sender-${c}`}
                  value={cfg.sender}
                  onChange={(e) => updateNotificationSettings({ [c]: { ...cfg, sender: e.target.value } })}
                />
                {DEMO_MODE && (
                  <label htmlFor={`configured-${c}`} className="mt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input
                      id={`configured-${c}`}
                      type="checkbox"
                      checked={cfg.configured}
                      onChange={(e) => updateNotificationSettings({ [c]: { ...cfg, configured: e.target.checked } })}
                      className="h-4 w-4 accent-teal-600"
                    />
                    Provider set up (demo)
                  </label>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>When to send a message</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(EVENT_LABEL) as MessageEvent[]).map((ev) => (
            <label key={ev} htmlFor={`event-${ev}`} className="flex items-center gap-2 text-sm">
              <input
                id={`event-${ev}`}
                type="checkbox"
                checked={settings.events[ev]}
                onChange={(e) => updateNotificationSettings({ events: { ...settings.events, [ev]: e.target.checked } })}
                className="h-4 w-4 accent-teal-600"
              />
              {EVENT_LABEL[ev]}
              {ev === "otp" && !settings.events.otp && (
                <span className="text-[11px] text-amber-600">Students can only sign in with a password</span>
              )}
            </label>
          ))}
        </CardContent>
      </Card>

      <JobsCard />

      <Card>
        <CardHeader>
          <CardTitle>Message log ({outbox.length})</CardTitle>
          <p className="text-xs text-slate-500">Every message the LMS sent. Sign-in codes are hidden.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="Search messages"
              placeholder="Search name, number or text…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            />
            <Select
              aria-label="Channel"
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value);
                setPage(1);
              }}
              className="w-40"
            >
              <option value="">All channels</option>
              {(["email", "whatsapp", "sms"] as const).map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </option>
              ))}
            </Select>
          </div>
          {log.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No messages yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">To</th>
                    <th className="py-2 pr-3">Message</th>
                    <th className="py-2 pr-3">Channel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {log.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((m) => (
                    <tr key={m._id} className="align-top">
                      <td className="whitespace-nowrap py-2 pr-3 text-slate-500">{formatDate(m.createdAt)}</td>
                      <td className="py-2 pr-3">
                        <span className="font-semibold">{m.recipientName}</span>
                        <span className="block text-slate-500">{m.to}</span>
                      </td>
                      <td className="max-w-md py-2 pr-3">
                        <span className="font-semibold">{EVENT_LABEL[m.event]}</span>
                        <span className="block text-slate-500">
                          {m.event === "otp" || m.event === "password_reset" ? "Code hidden" : m.body}
                        </span>
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant={m.status === "failed" ? "destructive" : "secondary"}>{CHANNEL_LABEL[m.channel]}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationBar page={current} totalItems={log.length} pageSize={PAGE_SIZE} itemLabel="messages" onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  );
}
