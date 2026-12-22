"use client";

import { useState } from "react";
import { KeyRound, Pencil, Plus, Power } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import type { StaffRole, UserAccount } from "@/data/types";
import { ROLE_LABEL } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

const ROLE_HELP: Record<StaffRole, string> = {
  admin: "Everything, including settings, staff, courses and the website.",
  front_desk: "Registers students, handles enquiries and collects fees. No courses, website, staff or settings.",
  trainer: "Their own batches: attendance, practicals, assessments and doubts.",
};

type FormState = { name: string; email: string; phone: string; role: StaffRole; facultyId: string; password: string };
const EMPTY: FormState = { name: "", email: "", phone: "", role: "front_desk", facultyId: "", password: "" };

/** Staff sign-ins (Admin → Settings → Staff). Student sign-ins are made with the student record. */
export function StaffAccountsPanel() {
  const { accounts, faculty, currentUser } = useLMS();
  const { people } = useServices();
  const staff = accounts.filter((a) => a.role !== "student");
  const [editing, setEditing] = useState<UserAccount | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState("");
  const [passwordFor, setPasswordFor] = useState<UserAccount | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const open = (account: UserAccount | "new") => {
    setEditing(account);
    setError("");
    setForm(
      account === "new"
        ? EMPTY
        : {
            name: account.name,
            email: account.email,
            phone: account.phone,
            role: account.role as StaffRole,
            facultyId: account.facultyId ?? "",
            password: "",
          }
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res =
      editing === "new"
        ? await people.addStaffAccount({ ...form, facultyId: form.facultyId || undefined })
        : editing
          ? await people.updateAccount(editing._id, {
              name: form.name,
              email: form.email,
              phone: form.phone,
              role: form.role,
              facultyId: form.role === "trainer" ? form.facultyId || undefined : undefined,
            })
          : null;
    if (!res) return;
    if (!res.ok) return setError(res.error.message);
    toast.success(editing === "new" ? `Login created for ${form.name}` : "Login updated");
    setEditing(null);
  };

  const trainerName = (id?: string) => faculty.find((f) => f._id === id)?.name;
  const freeTrainers = faculty.filter(
    (f) => !accounts.some((a) => a.facultyId === f._id && a._id !== (editing !== "new" ? editing?._id : undefined))
  );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Staff logins ({staff.length})</CardTitle>
          <p className="text-xs text-slate-500">Who can sign in to the admin panel, and what each role can do.</p>
        </div>
        <Button size="sm" onClick={() => open("new")}>
          <Plus className="h-3.5 w-3.5" /> Add staff login
        </Button>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Contact</th>
                <th className="py-2 pr-3">Last sign-in</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((a) => (
                <tr key={a._id} className={a.status === "disabled" ? "opacity-60" : undefined}>
                  <td className="py-2.5 pr-3 font-semibold">
                    {a.name}
                    {a._id === currentUser?._id && <span className="ml-1 text-xs font-normal text-slate-500">(you)</span>}
                    {a.status === "disabled" && <Badge variant="secondary" className="ml-2">Off</Badge>}
                  </td>
                  <td className="py-2.5 pr-3 text-xs">
                    {ROLE_LABEL[a.role]}
                    {a.role === "trainer" && trainerName(a.facultyId) && (
                      <span className="block text-slate-500">{trainerName(a.facultyId)}</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-xs">
                    {a.email}
                    <span className="block text-slate-500">{a.phone}</span>
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-slate-500">{a.lastLoginAt ? formatDate(a.lastLoginAt) : "Never"}</td>
                  <td className="py-2.5 text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" aria-label={`Edit ${a.name}`} onClick={() => open(a)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Set a new password for ${a.name}`}
                        onClick={() => {
                          setPasswordFor(a);
                          setNewPassword("");
                          setError("");
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`${a.status === "active" ? "Switch off" : "Switch on"} ${a.name}`}
                        onClick={async () => {
                          const res = await people.setAccountStatus(a._id, a.status === "active" ? "disabled" : "active");
                          if (!res.ok) toast.error(res.error.message);
                          else toast.success(a.status === "active" ? `${a.name} can no longer sign in` : `${a.name} can sign in again`);
                        }}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add staff login" : "Edit staff login"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3" noValidate>
            <div>
              <label htmlFor="staff-role" className="text-xs font-semibold">Role</label>
              <Select
                id="staff-role"
                value={form.role}
                disabled={editing !== "new" && editing?._id === currentUser?._id}
                onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}
              >
                {(["front_desk", "trainer", "admin"] as const).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-[11px] text-slate-500">{ROLE_HELP[form.role]}</p>
            </div>
            {form.role === "trainer" && (
              <div>
                <label htmlFor="staff-faculty" className="text-xs font-semibold">Trainer profile</label>
                <Select id="staff-faculty" value={form.facultyId} onChange={(e) => setForm({ ...form, facultyId: e.target.value })}>
                  <option value="">Choose a trainer…</option>
                  {freeTrainers.map((f) => (
                    <option key={f._id} value={f._id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div>
              <label htmlFor="staff-name" className="text-xs font-semibold">Name</label>
              <Input id="staff-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="staff-email" className="text-xs font-semibold">Email</label>
                <Input id="staff-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label htmlFor="staff-phone" className="text-xs font-semibold">Phone</label>
                <Input id="staff-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
            </div>
            {editing === "new" && (
              <div>
                <label htmlFor="staff-password" className="text-xs font-semibold">First password</label>
                <Input
                  id="staff-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <p className="mt-1 text-[11px] text-slate-500">At least 8 characters with letters and a number. They can change it later.</p>
              </div>
            )}
            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full">
              {editing === "new" ? "Create login" : "Save changes"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!passwordFor} onOpenChange={(v) => !v && setPasswordFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New password for {passwordFor?.name}</DialogTitle>
            <DialogDescription>Tell them the new password. They can change it after signing in.</DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!passwordFor) return;
              const res = await people.setAccountPassword(passwordFor._id, newPassword);
              if (!res.ok) return setError(res.error.message);
              toast.success("Password changed");
              setPasswordFor(null);
            }}
          >
            <div>
              <label htmlFor="staff-new-password" className="text-xs font-semibold">New password</label>
              <Input
                id="staff-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full">
              Set password
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
