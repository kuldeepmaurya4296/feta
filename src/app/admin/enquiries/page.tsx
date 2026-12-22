"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { CalendarClock, MessageSquarePlus, Phone, Trash2, UserPlus } from "lucide-react";
import { AddStudentForm } from "@/components/admin/AddStudentForm";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { TabBar } from "@/components/shared/TabBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { toISODate, type Enquiry } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

const STATUS_LABEL: Record<Enquiry["status"], string> = {
  new: "New",
  contacted: "Contacted",
  converted: "Became a student",
  closed: "Closed",
};
const STATUS_VARIANT: Record<Enquiry["status"], "warning" | "default" | "success" | "secondary"> = {
  new: "warning",
  contacted: "default",
  converted: "success",
  closed: "secondary",
};
type View = "open" | "followup" | "converted" | "closed" | "all";
const KEYS = ["view", "q"] as const;
const PAGE_SIZE = 10;

function EnquiriesContent() {
  const {
    enquiries,
    courses,
    students,
    currentUser,
  } = useLMS();
  const { people } = useServices();
  const updateEnquiryDetails = (id: string, patch: Parameters<typeof people.updateEnquiry>[1]) =>
    people.updateEnquiry(id, patch).then((r) => !r.ok && toast.error(r.error.message));
  const { values, setValues } = useQueryState(KEYS);
  const [page, setPage] = useState(1);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [converting, setConverting] = useState<Enquiry | null>(null);
  const [toDelete, setToDelete] = useState<Enquiry | null>(null);
  const today = toISODate(new Date());
  const canAdmit = can(currentUser?.role, "students.register");

  const view: View = (["open", "followup", "converted", "closed", "all"] as const).includes(values.view as View)
    ? (values.view as View)
    : "open";
  const isOpen = (e: Enquiry) => e.status === "new" || e.status === "contacted";
  const followUpDue = (e: Enquiry) => isOpen(e) && Boolean(e.nextFollowUpOn) && (e.nextFollowUpOn as string) <= today;
  const q = values.q.trim().toLowerCase();
  const list = enquiries
    .filter((e) =>
      view === "open" ? isOpen(e) : view === "followup" ? followUpDue(e) : view === "all" ? true : e.status === view
    )
    .filter((e) => !q || `${e.name} ${e.phone} ${e.email} ${e.message}`.toLowerCase().includes(q))
    .sort((a, b) => {
      // Follow-ups due first, then newest.
      const due = Number(followUpDue(b)) - Number(followUpDue(a));
      return due || b.createdAt.localeCompare(a.createdAt);
    });
  const current = Math.min(page, Math.max(1, Math.ceil(list.length / PAGE_SIZE)));
  const counts = {
    open: enquiries.filter(isOpen).length,
    followup: enquiries.filter(followUpDue).length,
  };

  const saveNote = async (e: Enquiry) => {
    const text = noteDrafts[e._id]?.trim();
    if (!text) return toast.error("Write what was discussed first.");
    const res = await people.addEnquiryNote(e._id, text);
    if (!res.ok) return toast.error(res.error.message);
    setNoteDrafts((d) => ({ ...d, [e._id]: "" }));
    toast.success("Note saved");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Enquiries</h1>
        <p className="text-sm text-slate-500">
          Messages from the website. Call back, keep notes, plan the next follow-up and admit them when they join.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <TabBar<View>
          label="Enquiry views"
          tabs={[
            { id: "open", label: `Open (${counts.open})` },
            { id: "followup", label: `Follow-up due (${counts.followup})` },
            { id: "converted", label: "Became students" },
            { id: "closed", label: "Closed" },
            { id: "all", label: "All" },
          ]}
          value={view}
          onChange={(v) => {
            setPage(1);
            setValues({ view: v === "open" ? "" : v });
          }}
        />
        <Input
          aria-label="Search enquiries"
          placeholder="Search name, phone or message…"
          value={values.q}
          onChange={(e) => {
            setPage(1);
            setValues({ q: e.target.value });
          }}
          className="max-w-xs"
        />
      </div>

      {list.length === 0 ? (
        <EmptyState
          title={enquiries.length === 0 ? "No enquiries yet" : "Nothing here"}
          description={enquiries.length === 0 ? "Messages from the Contact page appear here." : "Try another view or search."}
        />
      ) : (
        <div className="space-y-3">
          {list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((e) => {
            const student = e.studentId ? students.find((s) => s._id === e.studentId) : undefined;
            return (
              <Card key={e._id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold">
                        {e.name} <span className="text-xs font-normal text-slate-500">· {formatDate(e.createdAt)}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        <a href={`tel:${e.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-teal-600 hover:underline">
                          <Phone className="h-3 w-3" /> {e.phone}
                        </a>
                        {e.email && ` · ${e.email}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={STATUS_VARIANT[e.status]}>{STATUS_LABEL[e.status]}</Badge>
                      {followUpDue(e) && (
                        <Badge variant="destructive">
                          <CalendarClock className="h-3 w-3" /> Follow up {e.nextFollowUpOn === today ? "today" : "overdue"}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <p className="break-words text-sm text-slate-700 dark:text-slate-200">{e.message}</p>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`enq-course-${e._id}`} className="text-xs font-semibold">Course of interest</label>
                      <Select
                        id={`enq-course-${e._id}`}
                        value={e.courseId ?? ""}
                        onChange={(ev) => updateEnquiryDetails(e._id, { courseId: ev.target.value || undefined })}
                      >
                        <option value="">Not sure yet</option>
                        {courses
                          .filter((c) => c.published)
                          .map((c) => (
                            <option key={c._id} value={c._id}>
                              {c.title}
                            </option>
                          ))}
                      </Select>
                    </div>
                    <div>
                      <label htmlFor={`enq-follow-${e._id}`} className="text-xs font-semibold">Next follow-up</label>
                      <Input
                        id={`enq-follow-${e._id}`}
                        type="date"
                        min={today}
                        value={e.nextFollowUpOn ?? ""}
                        disabled={!isOpen(e)}
                        onChange={(ev) => updateEnquiryDetails(e._id, { nextFollowUpOn: ev.target.value || undefined })}
                      />
                    </div>
                    <div>
                      <label htmlFor={`enq-status-${e._id}`} className="text-xs font-semibold">Status</label>
                      <Select
                        id={`enq-status-${e._id}`}
                        value={e.status}
                        disabled={e.status === "converted"}
                        onChange={(ev) => updateEnquiryDetails(e._id, { status: ev.target.value as Enquiry["status"] })}
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed (not joining)</option>
                        {e.status === "converted" && <option value="converted">Became a student</option>}
                      </Select>
                    </div>
                  </div>

                  {(e.notes?.length ?? 0) > 0 && (
                    <ul className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950">
                      {e.notes?.map((n) => (
                        <li key={n._id}>
                          <span className="font-semibold">{n.by}</span>{" "}
                          <span className="text-slate-500">{formatDate(n.at)}:</span> {n.text}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap items-end gap-2">
                    {isOpen(e) && (
                      <div className="min-w-[220px] flex-1">
                        <label htmlFor={`enq-note-${e._id}`} className="sr-only">
                          Call note for {e.name}
                        </label>
                        <Textarea
                          id={`enq-note-${e._id}`}
                          rows={2}
                          placeholder="What was discussed on the call?"
                          value={noteDrafts[e._id] ?? ""}
                          onChange={(ev) => setNoteDrafts((d) => ({ ...d, [e._id]: ev.target.value }))}
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {isOpen(e) && (
                        <Button size="sm" variant="outline" onClick={() => saveNote(e)}>
                          <MessageSquarePlus className="h-3.5 w-3.5" /> Save note
                        </Button>
                      )}
                      {isOpen(e) && canAdmit && (
                        <Button size="sm" onClick={() => setConverting(e)}>
                          <UserPlus className="h-3.5 w-3.5" /> Admit as student
                        </Button>
                      )}
                      {student && (
                        <Link href={`/admin/students/${student._id}`} className="text-xs font-semibold text-teal-600 hover:underline">
                          Open {student.name} ({student.rollNo})
                        </Link>
                      )}
                      {e.status === "closed" && (
                        <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setToDelete(e)}>
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <PaginationBar page={current} totalItems={list.length} pageSize={PAGE_SIZE} itemLabel="enquiries" onPageChange={setPage} />
        </div>
      )}

      <AddStudentForm
        open={!!converting}
        onOpenChange={(v) => !v && setConverting(null)}
        prefill={converting ? { name: converting.name, phone: converting.phone, email: converting.email, courseId: converting.courseId } : undefined}
        onAdmitted={(student) => {
          if (!converting) return;
          updateEnquiryDetails(converting._id, { status: "converted", studentId: student._id, nextFollowUpOn: undefined });
          people.addEnquiryNote(converting._id, `Admitted as ${student.rollNo}.`);
        }}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(v) => !v && setToDelete(null)}
        title={`Delete the enquiry from ${toDelete?.name}?`}
        description="The message and its call notes are removed."
        confirmLabel="Delete enquiry"
        destructive
        onConfirm={async () => {
          const res = toDelete ? await people.deleteEnquiry(toDelete._id) : null;
          setToDelete(null);
          if (res && !res.ok) return toast.error(res.error.message);
          toast.success("Enquiry deleted");
        }}
      />
    </div>
  );
}

export default function AdminEnquiriesPage() {
  return (
    <Suspense fallback={null}>
      <EnquiriesContent />
    </Suspense>
  );
}
