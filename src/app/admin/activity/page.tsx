"use client";

import { Suspense, useState } from "react";
import { Download } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { LoadState } from "@/components/shared/LoadState";
import { useLMS } from "@/context/LMSContext";
import { useServiceData } from "@/hooks/useServiceData";
import { useServices } from "@/services";
import type { ActivityQuery } from "@/services/settings";
import { toast } from "sonner";
import type { ActivityEntity } from "@/data/types";
import { useQueryState } from "@/hooks/useQueryState";
import { ROLE_LABEL } from "@/lib/permissions";
import { downloadCsv } from "@/lib/utils";

const ENTITY_LABEL: Record<ActivityEntity, string> = {
  fee: "Fees",
  refund: "Refunds",
  attendance: "Attendance",
  certificate: "Certificates",
  student: "Students",
  enrollment: "Enrolments",
  staff: "Staff logins",
  settings: "Settings",
  coupon: "Coupons",
  course: "Courses",
  batch: "Batches",
  privacy: "Privacy",
};
const KEYS = ["q", "entity", "who", "from", "to"] as const;
const PAGE_SIZE = 20;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/** Who changed what and when. Entries can't be edited or deleted (the server keeps them for audits). */
function ActivityContent() {
  const { activityLog } = useLMS();
  const { values, setValues, clear } = useQueryState(KEYS);
  const [page, setPage] = useState(1);
  const people = [...new Map(activityLog.map((a) => [a.actorId, a.actorName])).entries()];

  const { settings } = useServices();
  const query: ActivityQuery = {
    search: values.q,
    entity: (values.entity || undefined) as ActivityEntity | undefined,
    actorId: values.who || undefined,
    from: values.from || undefined,
    to: values.to || undefined,
  };
  // Load again when the filters, the page or the log itself change.
  const result = useServiceData(
    () => settings.listActivity({ ...query, page, pageSize: PAGE_SIZE }),
    JSON.stringify([query, page, activityLog.length])
  );
  const list = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const current = result.data?.page ?? 1;
  const downloadAll = async () => {
    const all = await settings.listActivity({ ...query, page: 1, pageSize: Math.max(1, total) });
    if (!all.ok) return toast.error(all.error.message);
    downloadCsv(
      "feta-activity-log.csv",
      ["When", "Who", "Role", "Area", "What happened"],
      all.data.items.map((a) => [a.at, a.actorName, a.actorRole === "system" ? "System" : ROLE_LABEL[a.actorRole], ENTITY_LABEL[a.entity], a.summary])
    );
  };
  const update = (patch: Partial<Record<(typeof KEYS)[number], string>>) => {
    setPage(1);
    setValues(patch);
  };
  const filtered = KEYS.some((k) => values[k]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Activity Log</h1>
          <p className="text-sm text-slate-500">Who changed fees, attendance, certificates, students and settings, and when.</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={total === 0}
          onClick={downloadAll}
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Input
          aria-label="Search activity"
          placeholder="Search…"
          value={values.q}
          onChange={(e) => update({ q: e.target.value })}
          className="max-w-xs"
        />
        <Select aria-label="Area" value={values.entity} onChange={(e) => update({ entity: e.target.value })} className="w-44">
          <option value="">All areas</option>
          {(Object.keys(ENTITY_LABEL) as ActivityEntity[]).map((k) => (
            <option key={k} value={k}>
              {ENTITY_LABEL[k]}
            </option>
          ))}
        </Select>
        <Select aria-label="Person" value={values.who} onChange={(e) => update({ who: e.target.value })} className="w-44">
          <option value="">Everyone</option>
          {people.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Input aria-label="From date" type="date" value={values.from} onChange={(e) => update({ from: e.target.value })} className="w-40" />
        <Input aria-label="To date" type="date" value={values.to} onChange={(e) => update({ to: e.target.value })} className="w-40" />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={clear}>
            Clear
          </Button>
        )}
      </div>

      {!result.data ? (
        <LoadState loading={result.loading} error={result.error} onRetry={result.reload} label="Loading activity…" />
      ) : list.length === 0 ? (
        <EmptyState
          title={activityLog.length === 0 ? "No activity yet" : "No matching activity"}
          description={activityLog.length === 0 ? "Changes to fees, attendance, students and settings show here." : "Try other filters."}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map((a) => (
                <li key={a._id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="break-words">{a.summary}</p>
                    <p className="text-xs text-slate-500">
                      {a.actorName}
                      {a.actorRole !== "system" && ` · ${ROLE_LABEL[a.actorRole]}`} · {when(a.at)}
                    </p>
                  </div>
                  <Badge variant="secondary">{ENTITY_LABEL[a.entity]}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <PaginationBar page={current} totalItems={total} pageSize={PAGE_SIZE} itemLabel="entries" onPageChange={setPage} />
    </div>
  );
}

export default function AdminActivityPage() {
  return (
    <Suspense fallback={null}>
      <ActivityContent />
    </Suspense>
  );
}
