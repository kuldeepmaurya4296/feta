"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { toast } from "sonner";

/** Academy details and rules (Admin → Settings → Academy). Used on receipts, certificates and messages. */
export function AcademySettingsForm() {
  const { academy } = useLMS();
  const { settings } = useServices();
  const [academyForm, setAcademyForm] = useState(academy);

  const handleSaveAcademy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academyForm.name.trim()) return toast.error("Academy name is required.");
    const pct = (n: number, fallback: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback);
    const res = await settings.updateAcademy({
      ...academyForm,
      name: academyForm.name.trim(),
      shortName: academyForm.shortName.trim() || academyForm.name.trim(),
      certificateAttendancePercent: pct(Number(academyForm.certificateAttendancePercent), 75),
      livePresentPercent: pct(Number(academyForm.livePresentPercent), 50),
    });
    if (!res.ok) return toast.error(res.error.message);
    toast.success("Academy details saved");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Academy Details &amp; Rules</CardTitle>
        <p className="text-xs text-slate-500">
          Used on fee receipts, certificates, the landing page and WhatsApp reminders. The rules apply to every course.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSaveAcademy} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Academy name *</label>
              <Input aria-label="Academy name" value={academyForm.name} onChange={(e) => setAcademyForm({ ...academyForm, name: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold">Short name</label>
              <Input aria-label="Short name"
                value={academyForm.shortName}
                onChange={(e) => setAcademyForm({ ...academyForm, shortName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">City</label>
              <Input aria-label="City" value={academyForm.city} onChange={(e) => setAcademyForm({ ...academyForm, city: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Address</label>
              <Input aria-label="Address"
                value={academyForm.address}
                onChange={(e) => setAcademyForm({ ...academyForm, address: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Helpline</label>
              <Input aria-label="Helpline"
                value={academyForm.helpline}
                onChange={(e) => setAcademyForm({ ...academyForm, helpline: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Email</label>
              <Input aria-label="Email"
                type="email"
                value={academyForm.email}
                onChange={(e) => setAcademyForm({ ...academyForm, email: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold">Certificate signed by</label>
              <Input aria-label="Certificate signed by"
                value={academyForm.signatoryName}
                onChange={(e) => setAcademyForm({ ...academyForm, signatoryName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Signatory title</label>
              <Input aria-label="Signatory title"
                value={academyForm.signatoryTitle}
                onChange={(e) => setAcademyForm({ ...academyForm, signatoryTitle: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold">Attendance needed for a certificate (%)</label>
              <Input aria-label="Attendance needed for a certificate (%)"
                type="number"
                min={0}
                max={100}
                value={academyForm.certificateAttendancePercent}
                onChange={(e) =>
                  setAcademyForm({ ...academyForm, certificateAttendancePercent: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Live class: watch at least (%) to be present</label>
              <Input aria-label="Live class: watch at least (%) to be present"
                type="number"
                min={0}
                max={100}
                value={academyForm.livePresentPercent}
                onChange={(e) => setAcademyForm({ ...academyForm, livePresentPercent: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold">WhatsApp fee reminder</label>
            <Textarea aria-label="WhatsApp fee reminder"
              rows={3}
              value={academyForm.feeReminderTemplate}
              onChange={(e) => setAcademyForm({ ...academyForm, feeReminderTemplate: e.target.value })}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Placeholders: {"{name}"} {"{amount}"} {"{course}"} {"{academy}"}
            </p>
          </div>
          <Button type="submit" size="lg">
            Save Academy Details
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
