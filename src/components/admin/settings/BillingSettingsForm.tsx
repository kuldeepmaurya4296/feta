"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { gstBreakup } from "@/data";
import { formatPaise } from "@/lib/utils";
import { toast } from "sonner";

/**
 * GST on receipts (Admin → Settings → Billing). Off: plain fee receipts. On: receipts become tax invoices
 * that split the amount paid into taxable value and CGST + SGST (or IGST). Course prices include GST.
 */
export function BillingSettingsForm() {
  const { billing, academy } = useLMS();
  const { settings } = useServices();
  const [form, setForm] = useState(billing);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const example = gstBreakup(10000, { ...form, pricesIncludeGst: true });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await settings.updateBilling({ ...form, ratePercent: Number(form.ratePercent), pricesIncludeGst: true });
    if (!res.ok) {
      setError({ field: res.error.field, message: res.error.message });
      return;
    }
    setError(null);
    toast.success(form.gstEnabled ? "GST receipts are on" : "Billing saved. Receipts have no GST.");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Billing &amp; GST</CardTitle>
        <p className="text-xs text-slate-500">
          Course prices on the website already include GST. With GST on, every receipt shows the tax split.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4" noValidate>
          <label htmlFor="gst-enabled" className="flex items-center gap-2 text-sm font-semibold">
            <input
              id="gst-enabled"
              type="checkbox"
              checked={form.gstEnabled}
              onChange={(e) => setForm({ ...form, gstEnabled: e.target.checked })}
              className="h-4 w-4 accent-teal-600"
            />
            Show GST on receipts
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="gst-legal" className="text-xs font-semibold">Legal name on invoices</label>
              <Input
                id="gst-legal"
                placeholder={academy.name}
                value={form.legalName}
                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="gst-gstin" className="text-xs font-semibold">GSTIN {form.gstEnabled && "*"}</label>
              <Input
                id="gst-gstin"
                placeholder="23ABCDE1234F1Z5"
                maxLength={15}
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                aria-invalid={error?.field === "gstin" ? true : undefined}
              />
            </div>
            <div>
              <label htmlFor="gst-sac" className="text-xs font-semibold">HSN / SAC code</label>
              <Input id="gst-sac" value={form.hsnSac} onChange={(e) => setForm({ ...form, hsnSac: e.target.value })} />
              <p className="mt-1 text-[11px] text-slate-500">999293 is commercial training and coaching.</p>
            </div>
            <div>
              <label htmlFor="gst-rate" className="text-xs font-semibold">GST rate (%)</label>
              <Input
                id="gst-rate"
                type="number"
                min={0}
                max={28}
                value={form.ratePercent}
                onChange={(e) => setForm({ ...form, ratePercent: Number(e.target.value) })}
                aria-invalid={error?.field === "ratePercent" ? true : undefined}
              />
            </div>
            <div>
              <label htmlFor="gst-split" className="text-xs font-semibold">Tax split</label>
              <Select
                id="gst-split"
                value={form.splitType}
                onChange={(e) => setForm({ ...form, splitType: e.target.value as typeof form.splitType })}
              >
                <option value="cgst_sgst">CGST + SGST (students in the same state)</option>
                <option value="igst">IGST (students in another state)</option>
              </Select>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950">
            <p className="font-semibold">Example: a ₹10,000 payment</p>
            <p className="mt-1 text-slate-500">
              Taxable {formatPaise(example.taxable)}
              {example.igst > 0
                ? ` + IGST ${formatPaise(example.igst)}`
                : ` + CGST ${formatPaise(example.cgst)} + SGST ${formatPaise(example.sgst)}`}{" "}
              = {formatPaise(example.total)}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error.message}
            </p>
          )}
          <Button type="submit">Save billing</Button>
        </form>
      </CardContent>
    </Card>
  );
}
