"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock, MessageSquareText, Sparkles } from "lucide-react";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { useServices, type Services } from "@/services";
import type { OtpChannel, UserAccount } from "@/data/types";
import { DEMO_MODE } from "@/lib/demo";
import { DEMO_PASSWORD } from "@/lib/demoAuth";
import { homeAfterSignIn, ROLE_LABEL } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const CHANNEL_LABEL: Record<OtpChannel, string> = { email: "Email", whatsapp: "WhatsApp", sms: "SMS" };

/** Where to go after signing in: the page they asked for, if their role may open it. */
const homeFor = (account: UserAccount) => homeAfterSignIn(account.role, new URLSearchParams(window.location.search).get("next"));

const DEMO_LOGINS = [
  { label: "Student", id: "FETA-2026-001" },
  { label: "Admin", id: "admin@feta.academy" },
  { label: "Front desk", id: "frontdesk@feta.academy" },
];

export default function LoginPage() {
  const router = useRouter();
  const { hydrated, currentUser, secondStepPending } = useLMS();
  const { auth } = useServices();
  const channels = auth.otpChannels();
  const [busy, setBusy] = useState(false);

  const [method, setMethod] = useState<"password" | "otp">("password");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [channel, setChannel] = useState<OtpChannel | "">("");
  const [code, setCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
  const [error, setError] = useState("");
  const [resetOpen, setResetOpen] = useState(false);

  const activeChannel: OtpChannel | undefined = channel && channels.includes(channel) ? channel : channels[0];

  const finish = (account: UserAccount) => {
    // Admins enter a code sent to their email before the admin panel opens (keeps ?next=).
    if (account.role === "admin") return router.push(`/login/verify${window.location.search}`);
    toast.success(`Welcome, ${account.name}!`);
    router.push(homeFor(account));
  };

  const sendCode = async (): Promise<boolean> => {
    if (!identifier.trim()) {
      setError("Enter your email, phone number or roll number.");
      return false;
    }
    if (!activeChannel) return false;
    const res = await auth.requestOtp({ identifier, channel: activeChannel });
    if (!res.ok) {
      setError(res.error.message);
      return false;
    }
    setError("");
    setCodeSentTo(res.data.sentTo);
    toast.success(`Code sent to ${res.data.sentTo}`, {
      description: res.data.demoCode ? `Demo: your code is ${res.data.demoCode}` : undefined,
      duration: 10000,
    });
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Students who registered in this browser are only known once saved data has loaded.
    if (!hydrated || busy) return;
    setBusy(true);
    try {
      if (method === "otp") {
        if (!codeSentTo) {
          await sendCode();
          return;
        }
        const res = await auth.verifyOtp({ identifier, code });
        if (!res.ok) return setError(res.error.message);
        return finish(res.data);
      }
      if (!identifier.trim()) return setError("Enter your email, phone number or roll number.");
      if (!password) return setError("Enter your password.");
      const res = await auth.signInWithPassword({ identifier, password });
      if (!res.ok) return setError(res.error.message);
      finish(res.data);
    } finally {
      setBusy(false);
    }
  };

  const switchMethod = (next: "password" | "otp") => {
    setMethod(next);
    setError("");
    setCode("");
    setCodeSentTo("");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2">
        <div className="hidden lg:flex flex-col items-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <FetaLogo size="lg" />
          <p className="mt-3 text-xs text-slate-500 max-w-xs">
            Students, trainers and FETA staff sign in here. Use your email, phone number or roll number.
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <Sparkles className="h-3.5 w-3.5" /> FETA Portal Access
          </div>
          <h1 className="mt-3 text-2xl font-extrabold">Sign In to FETA LMS</h1>

          {hydrated && currentUser ? (
            <div className="mt-5 space-y-3 rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-800">
              <p>
                You&apos;re signed in as <span className="font-bold">{currentUser.name}</span> ({ROLE_LABEL[currentUser.role]}).
              </p>
              <div className="flex flex-wrap gap-2">
                {secondStepPending ? (
                  <Button onClick={() => router.push("/login/verify")}>Enter your sign-in code</Button>
                ) : (
                  <Button onClick={() => router.push(currentUser.role === "student" ? "/student" : "/admin")}>
                    Go to {currentUser.role === "student" ? "Student Portal" : "Admin Panel"}
                  </Button>
                )}
                <Button variant="outline" onClick={() => auth.signOut()}>
                  Sign out
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist" aria-label="Sign-in method">
                {(
                  [
                    { key: "password", label: "Password", Icon: Lock },
                    { key: "otp", label: "One-time code", Icon: MessageSquareText },
                  ] as const
                ).map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={method === key}
                    disabled={key === "otp" && channels.length === 0}
                    onClick={() => switchMethod(key)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
                      method === key ? "bg-teal-600 text-white shadow-sm" : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="login-id" className="text-xs font-semibold">
                    Email, phone number or roll number
                  </label>
                  <Input
                    id="login-id"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setCodeSentTo("");
                      setError("");
                    }}
                    placeholder="FETA-2026-001 or 98260 11234"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "login-error" : undefined}
                  />
                </div>

                {method === "password" ? (
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="login-password" className="text-xs font-semibold">Password</label>
                      {channels.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setResetOpen(true)}
                          className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        id="login-password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError("");
                        }}
                        className="pl-9"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {channels.length > 1 && (
                      <fieldset>
                        <legend className="text-xs font-semibold">Send the code by</legend>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {channels.map((c) => (
                            <button
                              key={c}
                              type="button"
                              aria-pressed={activeChannel === c}
                              onClick={() => {
                                setChannel(c);
                                setCodeSentTo("");
                              }}
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer",
                                activeChannel === c
                                  ? "border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                                  : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                              )}
                            >
                              {CHANNEL_LABEL[c]}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    )}
                    {codeSentTo && (
                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="login-code" className="text-xs font-semibold">
                            Code sent to {codeSentTo}
                          </label>
                          <button type="button" onClick={sendCode} className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer">
                            Send again
                          </button>
                        </div>
                        <div className="relative">
                          <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                          <Input
                            id="login-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="6-digit code"
                            value={code}
                            onChange={(e) => {
                              setCode(e.target.value.replace(/\D/g, ""));
                              if (error) setError("");
                            }}
                            className="pl-9 tracking-widest"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {error && (
                  <p id="login-error" role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={!hydrated || busy} className="w-full">
                  {method === "otp" && !codeSentTo
                    ? `Send code by ${activeChannel ? CHANNEL_LABEL[activeChannel] : "message"}`
                    : "Sign in"}
                </Button>
              </form>

              {DEMO_MODE && (
                <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-slate-700">
                  <p>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Demo:</span> every sample account uses the
                    password <code className="text-teal-700 dark:text-teal-300">{DEMO_PASSWORD}</code>. One-time codes show in a
                    message on screen.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DEMO_LOGINS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          switchMethod("password");
                          setIdentifier(d.id);
                          setPassword(DEMO_PASSWORD);
                        }}
                        className="rounded-full border border-slate-200 px-2.5 py-1 font-semibold hover:border-teal-500 cursor-pointer dark:border-slate-700"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <ResetPasswordDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        initialIdentifier={identifier}
        channels={channels}
        auth={auth}
        onDone={finish}
      />
    </div>
  );
}

function ResetPasswordDialog({
  open,
  onOpenChange,
  initialIdentifier,
  channels,
  auth,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialIdentifier: string;
  channels: OtpChannel[];
  auth: Services["auth"];
  onDone: (account: UserAccount) => void;
}) {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [channel, setChannel] = useState<OtpChannel | undefined>(channels[0]);
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  // Start fresh each time the dialog opens, with what was typed on the sign-in form.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setIdentifier(initialIdentifier);
      setSentTo("");
      setCode("");
      setPassword("");
      setError("");
    }
  }

  const send = async () => {
    if (!identifier.trim()) return setError("Enter your email, phone number or roll number.");
    if (!channel) return;
    const res = await auth.requestOtp({ identifier, channel, purpose: "reset" });
    if (!res.ok) return setError(res.error.message);
    setError("");
    setSentTo(res.data.sentTo);
    toast.success(`Code sent to ${res.data.sentTo}`, {
      description: res.data.demoCode ? `Demo: your code is ${res.data.demoCode}` : undefined,
      duration: 10000,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Reset your password</DialogTitle>
          <DialogDescription>We&apos;ll send a one-time code to your registered email or phone.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!sentTo) return send();
            const res = await auth.resetPassword({ identifier, code, password });
            if (!res.ok) return setError(res.error.message);
            onOpenChange(false);
            toast.success("Password changed.");
            onDone(res.data);
          }}
        >
          <div>
            <label htmlFor="reset-id" className="text-xs font-semibold">Email, phone number or roll number</label>
            <Input
              id="reset-id"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setSentTo("");
                setError("");
              }}
            />
          </div>
          {channels.length > 1 && !sentTo && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Send the code by">
              {channels.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={channel === c}
                  onClick={() => setChannel(c)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer",
                    channel === c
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
            <>
              <div>
                <label htmlFor="reset-code" className="text-xs font-semibold">Code sent to {sentTo}</label>
                <Input
                  id="reset-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              <div>
                <label htmlFor="reset-password" className="text-xs font-semibold">New password</label>
                <Input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby="reset-password-hint"
                />
                <p id="reset-password-hint" className="mt-1 text-[11px] text-slate-500">
                  At least 8 characters, with letters and a number.
                </p>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full">
            {sentTo ? "Change password and sign in" : "Send code"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
