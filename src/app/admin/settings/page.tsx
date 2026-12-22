"use client";

import { Suspense } from "react";
import { Building2, KeyRound, MessageSquare, Receipt, ShieldCheck, TicketPercent } from "lucide-react";
import { TabBar } from "@/components/shared/TabBar";
import { AcademySettingsForm } from "@/components/admin/settings/AcademySettingsForm";
import { BillingSettingsForm } from "@/components/admin/settings/BillingSettingsForm";
import { CouponsPanel } from "@/components/admin/settings/CouponsPanel";
import { NotificationSettingsPanel } from "@/components/admin/settings/NotificationSettingsPanel";
import { PrivacyRequestsPanel } from "@/components/admin/settings/PrivacyRequestsPanel";
import { StaffAccountsPanel } from "@/components/admin/settings/StaffAccountsPanel";
import { useQueryState } from "@/hooks/useQueryState";

const TABS = [
  { id: "academy", label: "Academy & Rules", icon: Building2 },
  { id: "billing", label: "Billing & GST", icon: Receipt },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "staff", label: "Staff logins", icon: KeyRound },
  { id: "coupons", label: "Coupons", icon: TicketPercent },
  { id: "privacy", label: "Privacy requests", icon: ShieldCheck },
] as const;
type SettingsTab = (typeof TABS)[number]["id"];
const KEYS = ["tab"] as const;

function SettingsContent() {
  const { values, setValues } = useQueryState(KEYS);
  const tab: SettingsTab = TABS.some((t) => t.id === values.tab) ? (values.tab as SettingsTab) : "academy";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Settings</h1>
        <p className="text-sm text-slate-500">Academy rules, billing, messages, staff logins, coupons and privacy requests.</p>
      </div>
      <TabBar label="Settings sections" tabs={[...TABS]} value={tab} onChange={(id) => setValues({ tab: id === "academy" ? "" : id })} />
      {tab === "academy" && <AcademySettingsForm />}
      {tab === "billing" && <BillingSettingsForm />}
      {tab === "messages" && <NotificationSettingsPanel />}
      {tab === "staff" && <StaffAccountsPanel />}
      {tab === "coupons" && <CouponsPanel />}
      {tab === "privacy" && <PrivacyRequestsPanel />}
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsContent />
    </Suspense>
  );
}
