"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { couponProblem } from "@/data";
import type { Coupon } from "@/data/types";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

type FormState = { code: string; percent: number; active: boolean; expiresOn: string; usageLimit: string; courseIds: string[] };
const EMPTY: FormState = { code: "", percent: 10, active: true, expiresOn: "", usageLimit: "", courseIds: [] };

/** Discount codes students type at checkout (Admin → Settings → Coupons). */
export function CouponsPanel() {
  const { coupons, courses, couponUses } = useLMS();
  const { payments } = useServices();
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<Coupon | null>(null);
  const paidCourses = courses.filter((c) => c.offerPrice > 0);

  const open = (coupon: Coupon | "new") => {
    setEditing(coupon);
    setError("");
    setForm(
      coupon === "new"
        ? EMPTY
        : {
            code: coupon.code,
            percent: coupon.percent,
            active: coupon.active,
            expiresOn: coupon.expiresOn ?? "",
            usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : "",
            courseIds: coupon.courseIds ?? [],
          }
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(form.usageLimit);
    if (form.usageLimit && !(Number.isInteger(limit) && limit > 0)) return setError("Usage limit must be a whole number above 0.");
    const input = {
      code: form.code,
      percent: Number(form.percent),
      active: form.active,
      expiresOn: form.expiresOn || undefined,
      usageLimit: form.usageLimit ? limit : undefined,
      courseIds: form.courseIds.length ? form.courseIds : undefined,
    };
    const res = editing === "new" ? await payments.addCoupon(input) : editing ? await payments.updateCoupon(editing._id, input) : null;
    if (!res) return;
    if (!res.ok) return setError(res.error.message);
    toast.success(editing === "new" ? "Coupon created" : "Coupon saved");
    setEditing(null);
  };

  const statusOf = (c: Coupon) => {
    const problem = couponProblem(c, c.courseIds?.[0] ?? "", couponUses(c.code));
    if (!c.active) return { label: "Off", variant: "secondary" as const };
    return problem ? { label: "Not usable", variant: "warning" as const, why: problem } : { label: "Active", variant: "success" as const };
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Coupons ({coupons.length})</CardTitle>
          <p className="text-xs text-slate-500">Students type these at checkout to get a discount on online courses.</p>
        </div>
        <Button size="sm" onClick={() => open("new")}>
          <Plus className="h-3.5 w-3.5" /> New coupon
        </Button>
      </CardHeader>
      <CardContent>
        {coupons.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No coupons yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Discount</th>
                  <th className="py-2 pr-3">Used</th>
                  <th className="py-2 pr-3">Works until</th>
                  <th className="py-2 pr-3">Courses</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c) => {
                  const st = statusOf(c);
                  return (
                    <tr key={c._id}>
                      <td className="py-2.5 pr-3 font-mono font-bold">{c.code}</td>
                      <td className="py-2.5 pr-3">{c.percent}%</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {couponUses(c.code)}
                        {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{c.expiresOn ? formatDate(c.expiresOn) : "No end date"}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {c.courseIds?.length
                          ? c.courseIds.map((id) => courses.find((x) => x._id === id)?.title ?? "Removed course").join(", ")
                          : "All courses"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={st.variant} title={st.why}>
                          {st.label}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" aria-label={`Edit ${c.code}`} onClick={() => open(c)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" aria-label={`Delete ${c.code}`} onClick={() => setToDelete(c)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "New coupon" : `Edit ${form.code}`}</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cpn-code" className="text-xs font-semibold">Code</label>
                <Input
                  id="cpn-code"
                  value={form.code}
                  maxLength={20}
                  placeholder="DIWALI25"
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                />
              </div>
              <div>
                <label htmlFor="cpn-percent" className="text-xs font-semibold">Discount (%)</label>
                <Input
                  id="cpn-percent"
                  type="number"
                  min={1}
                  max={100}
                  value={form.percent}
                  onChange={(e) => setForm({ ...form, percent: Number(e.target.value) })}
                />
              </div>
              <div>
                <label htmlFor="cpn-expires" className="text-xs font-semibold">Last day (optional)</label>
                <Input id="cpn-expires" type="date" value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} />
              </div>
              <div>
                <label htmlFor="cpn-limit" className="text-xs font-semibold">Most uses (optional)</label>
                <Input
                  id="cpn-limit"
                  type="number"
                  min={1}
                  value={form.usageLimit}
                  onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                />
              </div>
            </div>
            <fieldset>
              <legend className="text-xs font-semibold">Courses (none ticked = every course)</legend>
              <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                {paidCourses.map((c) => (
                  <label key={c._id} htmlFor={`cpn-course-${c._id}`} className="flex items-center gap-2 text-xs">
                    <input
                      id={`cpn-course-${c._id}`}
                      type="checkbox"
                      checked={form.courseIds.includes(c._id)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          courseIds: e.target.checked ? [...form.courseIds, c._id] : form.courseIds.filter((id) => id !== c._id),
                        })
                      }
                      className="h-4 w-4 accent-teal-600"
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </fieldset>
            <label htmlFor="cpn-active" className="flex items-center gap-2 text-sm">
              <input
                id="cpn-active"
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="h-4 w-4 accent-teal-600"
              />
              Coupon is on
            </label>
            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full">
              {editing === "new" ? "Create coupon" : "Save coupon"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(v) => !v && setToDelete(null)}
        title={`Delete coupon ${toDelete?.code}?`}
        description="Students can no longer use it. Past payments that used it are not changed."
        confirmLabel="Delete coupon"
        destructive
        onConfirm={async () => {
          const res = toDelete ? await payments.deleteCoupon(toDelete._id) : null;
          setToDelete(null);
          if (res && !res.ok) return toast.error(res.error.message);
          toast.success("Coupon deleted");
        }}
      />
    </Card>
  );
}
