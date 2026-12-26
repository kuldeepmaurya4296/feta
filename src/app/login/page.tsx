"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Award, BookOpen, KeyRound, Lock, MessageSquareText, ShieldCheck, Sparkles, UserRound } from "lucide-react";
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
  { label: "Admin", id: "admin@learnatfeta.com" },
  { label: "Front desk", id: "frontdesk@learnatfeta.com" },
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
  const [google, setGoogle] = useState(false);

  // API sign-in only: offer Google when the server has it, and explain a failed Google round trip.
  useEffect(() => {
    void auth.googleAvailable().then((available) => {
      setGoogle(available);
      const why = auth.signInErrorMessage(new URLSearchParams(window.location.search).get("error"));
      if (why) setError(why);
    });
    // Once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-teal-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-teal-950/20">
      <PublicNavbar />
      <main className="mx-auto grid max-w-5xl items-stretch gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-14">
        <div className="relative hidden overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 p-8 text-white shadow-2xl lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-teal-500/20 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" aria-hidden="true" />

          <div className="relative space-y-5">
            <div className="inline-flex rounded-2xl bg-white/95 px-3.5 py-2 shadow-sm">
              <FetaLogo size="md" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight leading-snug">
                Your FETA learning &amp; training workspace
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Students, trainers and FETA staff sign in here using their email, phone number or roll number.
              </p>
            </div>
          </div>

          <ul className="relative my-8 space-y-3.5 text-xs text-slate-200">
            <li className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              <div>
                <p className="font-bold text-white">Structured Curriculum &amp; Quizzes</p>
                <p className="mt-0.5 text-[11px] text-slate-300">Track lessons, practicals, live classes and module unlocks.</p>
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
              <Award className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              <div>
                <p className="font-bold text-white">Attendance, Fees &amp; Certificates</p>
                <p className="mt-0.5 text-[11px] text-slate-300">Download official receipts and verifiable FETA credentials.</p>
              </div>
            </li>
            <li className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              <div>
                <p className="font-bold text-white">Secure Role-Based Access</p>
                <p className="mt-0.5 text-[11px] text-slate-300">Password, one-time code and Google sign-in support.</p>
              </div>
            </li>
          </ul>

          <div className="relative flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-300">
            <span>New student?</span>
            <Link href="/register" className="inline-flex items-center gap-1 font-bold text-teal-300 hover:text-teal-200">
              Register now <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/70 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-300">
            <Sparkles className="h-3.5 w-3.5" /> FETA Portal Access
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Sign In to FETA LMS
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Enter your registered email, mobile number or roll number to continue.
          </p>

          {hydrated && currentUser ? (
            <div className="mt-6 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/40">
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
                      "flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
                      method === key
                        ? "bg-teal-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="login-id" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Email, phone number or roll number
                  </label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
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
                      className="pl-9"
                    />
                  </div>
                </div>

                {method === "password" ? (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label htmlFor="login-password" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Password
                      </label>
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
                      <Lock className="pointer-events-none absolute left-3 top-3 z-10 h-4 w-4 text-slate-400" />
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
                        <legend className="text-xs font-semibold text-slate-700 dark:text-slate-200">Send the code by</legend>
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
                                "rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors",
                                activeChannel === c
                                  ? "border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                                  : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300"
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
                        <div className="mb-1.5 flex items-center justify-between">
                          <label htmlFor="login-code" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Code sent to {codeSentTo}
                          </label>
                          <button type="button" onClick={sendCode} className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer">
                            Send again
                          </button>
                        </div>
                        <div className="relative">
                          <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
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
                  <p
                    id="login-error"
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={!hydrated || busy} className="w-full">
                  {method === "otp" && !codeSentTo
                    ? `Send code by ${activeChannel ? CHANNEL_LABEL[activeChannel] : "message"}`
                    : "Sign in"}
                </Button>
              </form>

              {google && (
                <>
                  <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    <span>or</span>
                    <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full"
                    disabled={busy}
                    onClick={() => auth.signInWithGoogle(homeAfterSignIn("student", new URLSearchParams(window.location.search).get("next")))}
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    Continue with Google
                  </Button>
                </>
              )}

              {DEMO_MODE && (
                <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950/40">
                  <p>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Demo:</span> every sample account uses the
                    password <code className="font-semibold text-teal-700 dark:text-teal-300">{DEMO_PASSWORD}</code>. One-time codes show in a
                    message on screen.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {DEMO_LOGINS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          switchMethod("password");
                          setIdentifier(d.id);
                          setPassword(DEMO_PASSWORD);
                        }}
                        className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Don&apos;t have an account yet?{" "}
                <Link href="/register" className="font-bold text-teal-600 hover:underline dark:text-teal-400">
                  Register for a FETA program
                </Link>
              </p>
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
                  At least 8 characters. Avoid common passwords.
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
