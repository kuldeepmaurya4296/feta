"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { homeAfterSignIn } from "@/lib/permissions";

/**
 * Admin second step: after signing in with a password (or Google, later), an admin types the code
 * sent to their email before the admin panel opens. Other roles never see this page.
 */
export default function AdminVerifyPage() {
  const router = useRouter();
  const { hydrated, currentUser, secondStepPending } = useLMS();
  const { auth } = useServices();
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const nextPage = () =>
    currentUser ? homeAfterSignIn(currentUser.role, new URLSearchParams(window.location.search).get("next")) : "/login";

  // Clear the sign-in code toast, so it isn't mistaken for this code.
  useEffect(() => {
    toast.dismiss();
  }, []);

  // Nothing to do here when signed out, or when this session doesn't need a code.
  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) router.replace("/login");
    else if (!secondStepPending)
      router.replace(homeAfterSignIn(currentUser.role, new URLSearchParams(window.location.search).get("next")));
  }, [hydrated, currentUser, secondStepPending, router]);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    const res = await auth.requestSecondStep();
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setError("");
    setSentTo(res.data.sentTo);
    toast.success(`Code sent to ${res.data.sentTo}`, {
      description: res.data.demoCode ? `Demo: your code is ${res.data.demoCode}` : undefined,
      duration: 10000,
    });
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!sentTo) return send();
    setBusy(true);
    const res = await auth.verifySecondStep({ code });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    toast.success(`Welcome, ${res.data.name}!`);
    router.push(nextPage());
  };

  const ready = hydrated && currentUser && secondStepPending;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Admin sign-in
          </div>
          <h1 className="mt-3 text-2xl font-extrabold">One more step</h1>

          {!ready ? (
            <p className="mt-4 text-sm text-slate-500" aria-busy="true">
              Checking your sign-in...
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Admin accounts can change fees and see every student&apos;s details, so we also send a one-time code to your email.
                Signed in as <span className="font-semibold text-slate-900 dark:text-white">{currentUser.name}</span>.
              </p>

              <form onSubmit={verify} className="mt-5 space-y-4" noValidate>
                {sentTo && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="verify-code" className="text-xs font-semibold">
                        Code sent to {sentTo}
                      </label>
                      <button
                        type="button"
                        onClick={send}
                        className="text-[11px] font-semibold text-teal-600 hover:underline cursor-pointer"
                      >
                        Send again
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        id="verify-code"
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
                        aria-describedby={error ? "verify-error" : undefined}
                        className="pl-9 tracking-widest"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <p id="verify-error" role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={busy} className="w-full">
                  {sentTo ? "Verify and continue" : "Send code to my email"}
                </Button>
              </form>

              <button
                type="button"
                onClick={async () => {
                  await auth.signOut();
                  router.replace("/login");
                }}
                className="mt-4 text-xs font-semibold text-slate-500 hover:text-teal-600 hover:underline cursor-pointer"
              >
                Not you? Sign out
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
