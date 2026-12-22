"use client";

import { ChangePasswordCard } from "@/components/shared/ChangePasswordCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { ROLE_LABEL } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";

/** The signed-in staff member's own login. Admin edits other people's logins in Settings → Staff. */
export default function AdminAccountPage() {
  const { currentUser } = useLMS();
  if (!currentUser) return null;
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">My account</h1>
        <p className="text-sm text-slate-500">Your login details and password.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{currentUser.name}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <p>
            <span className="block text-xs text-slate-500">Role</span>
            {ROLE_LABEL[currentUser.role]}
          </p>
          <p>
            <span className="block text-xs text-slate-500">Last sign-in</span>
            {currentUser.lastLoginAt ? formatDate(currentUser.lastLoginAt) : "—"}
          </p>
          <p>
            <span className="block text-xs text-slate-500">Email</span>
            {currentUser.email}
          </p>
          <p>
            <span className="block text-xs text-slate-500">Phone</span>
            {currentUser.phone}
          </p>
          <p className="text-xs text-slate-500 sm:col-span-2">To change your email, phone or role, ask FETA Admin.</p>
        </CardContent>
      </Card>
      <ChangePasswordCard />
    </div>
  );
}
