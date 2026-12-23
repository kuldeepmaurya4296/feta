"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServices } from "@/services";
import type { OtpChannel } from "@/data/types";
import { CHANNEL_LABEL } from "@/lib/messaging";
import { cn } from "@/lib/utils";

/**
 * Last step of a website registration: confirm the summary, get a code on the email (or phone)
 * the visitor typed, and enter it. The account is created only with the right code.
 * `onConfirm` returns an error to show here (a wrong code), or null when the registration went through.
 */
export function RegistrationCodeDialog({
  open,
  onOpenChange,
  title,
  description,
  email,
  phone,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  email: string;
  phone: string;
  confirmLabel: string;
  onConfirm: (code: string) => Promise<string | null>;
}) {
  const { auth } = useServices();
  const reachable = auth.otpChannels().filter((c) => (c === "email" ? email.trim() : phone.trim()));
  const [channel, setChannel] = useState<OtpChannel | undefined>(reachable[0]);
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = channel && reachable.includes(channel) ? channel : reachable[0];

  // Start fresh each time the dialog opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChannel(reachable[0]);
      setSentTo("");
      setCode("");
      setError("");
    }
  }

  const send = async () => {
    if (!active || busy) return;
    setBusy(true);
    const res = await auth.requestOtp({
      identifier: active === "email" ? email.trim() : phone.trim(),
      channel: active,
      purpose: "registration",
    });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setError("");
    setSentTo(res.data.sentTo);
    toast.success(`Code sent to ${res.data.sentTo}`, {
      description: res.data.demoCode ? `Demo: your code is ${res.data.demoCode}` : undefined,
      duration: 10000,
    });
  };

  const confirm = async () => {
    if (busy) return;
    if (code.length !== 6) return setError("Enter the 6-digit code we sent you.");
    setBusy(true);
    const problem = await onConfirm(code);
    setBusy(false);
    if (problem) setError(problem);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-teal-100 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {reachable.length === 0 ? (
          <p role="alert" className="text-sm text-red-600">
            We can&apos;t send a registration code right now. Please call or visit the FETA centre to register.
          </p>
        ) : (
          <form
            noValidate
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (sentTo) confirm();
              else send();
            }}
          >
            <p className="text-xs text-slate-600 dark:text-slate-400">
              To make sure the contact details are yours, we send a 6-digit code before creating your account.
            </p>
            {reachable.length > 1 && !sentTo && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Send the code by">
                {reachable.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active === c}
                    onClick={() => setChannel(c)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer",
                      active === c
                        ? "border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                        : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    )}
                  >
                    {CHANNEL_LABEL[c]}
                  </button>
                ))}
              </div>
            )}
            {sentTo && (
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="reg-code" className="text-xs font-semibold">
                    Code sent to {sentTo}
                  </label>
                  <button type="button" onClick={send} className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer">
                    Send again
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="reg-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D/g, ""));
                      if (error) setError("");
                    }}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "reg-code-error" : undefined}
                    className="pl-9 tracking-widest"
                  />
                </div>
              </div>
            )}
            {error && (
              <p id="reg-code-error" role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {sentTo ? confirmLabel : `Send code by ${active ? CHANNEL_LABEL[active] : "message"}`}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
