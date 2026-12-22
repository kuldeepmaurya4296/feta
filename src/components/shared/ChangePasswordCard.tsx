"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { toast } from "sonner";

/** Change (or first set) the signed-in user's password. Students made at the centre start with none. */
export function ChangePasswordCard() {
  const { currentUser } = useLMS();
  const { auth } = useServices();
  const hasPassword = Boolean(currentUser?.passwordHash);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== repeat) return setError("The two new passwords don't match.");
    const res = await auth.changePassword({ current, password: next });
    if (!res.ok) return setError(res.error.message);
    setError("");
    setCurrent("");
    setNext("");
    setRepeat("");
    toast.success(hasPassword ? "Password changed" : "Password set. You can now sign in with it.");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="h-4 w-4 text-teal-600" /> {hasPassword ? "Change password" : "Set a password"}
        </CardTitle>
        {!hasPassword && (
          <p className="text-xs text-slate-500">You sign in with a one-time code now. Set a password to sign in without one.</p>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3" noValidate>
          {hasPassword && (
            <div>
              <label htmlFor="pw-current" className="text-xs font-semibold">Current password</label>
              <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </div>
          )}
          <div>
            <label htmlFor="pw-new" className="text-xs font-semibold">New password</label>
            <Input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              aria-describedby="pw-hint"
            />
          </div>
          <div>
            <label htmlFor="pw-repeat" className="text-xs font-semibold">New password again</label>
            <Input id="pw-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </div>
          <p id="pw-hint" className="text-[11px] text-slate-500 sm:col-span-3">
            At least 8 characters, with letters and a number.
          </p>
          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 sm:col-span-3">
              {error}
            </p>
          )}
          <div className="sm:col-span-3">
            <Button type="submit" size="sm">
              {hasPassword ? "Change password" : "Set password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
