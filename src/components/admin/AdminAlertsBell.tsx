"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CreditCard, FileCheck2, Inbox, Layers, LifeBuoy, ShieldCheck, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { coursesWaitingForBatch, paymentStatus } from "@/data";
import { can } from "@/lib/permissions";
import { cn, formatDate } from "@/lib/utils";

interface Alert {
  id: string;
  icon: typeof Bell;
  title: string;
  body: string;
  href: string;
  at: string;
}

/**
 * Work waiting for staff, built from existing data. An alert stays in the list until the work is done;
 * opening it only clears the unread badge. Each role sees the alerts for what it is allowed to do.
 */
function useAdminAlerts(): Alert[] {
  const {
    currentUser,
    activeFaculty,
    students,
    courses,
    enrollments,
    enquiries,
    submissions,
    supportTickets,
    fees,
    privacyRequests,
    getStudentCourseIds,
    getStudentBatchIds,
    batches,
  } = useLMS();
  const role = currentUser?.role;
  const list: Alert[] = [];
  const name = (id: string) => students.find((s) => s._id === id)?.name ?? "A student";
  // Trainers only see work from their own batches.
  const myBatchIds = activeFaculty ? new Set(batches.filter((b) => b.facultyIds?.includes(activeFaculty._id)).map((b) => b._id)) : null;
  const mine = (studentId: string) => !myBatchIds || getStudentBatchIds(studentId).some((id) => myBatchIds.has(id));

  if (can(role, "enquiries.manage")) {
    enquiries
      .filter((e) => e.status === "new")
      .forEach((e) =>
        list.push({ id: `enq:${e._id}`, icon: Inbox, title: `New enquiry from ${e.name}`, body: e.message || e.phone, href: "/admin/enquiries", at: e.createdAt })
      );
  }
  if (can(role, "students.edit")) {
    students.forEach((s) => {
      const own = courses.filter((c) => getStudentCourseIds(s._id).includes(c._id));
      coursesWaitingForBatch(s, own, enrollments).forEach((c) =>
        list.push({
          id: `batch:${s._id}:${c._id}`,
          icon: Layers,
          title: `${s.name} needs a batch`,
          body: c.title,
          href: `/admin/students/${s._id}`,
          at: s.createdAt ?? "",
        })
      );
      (s.documents ?? [])
        .filter((d) => d.kind === "id_proof" && !d.verifiedAt)
        .forEach((d) =>
          list.push({ id: `doc:${d._id}`, icon: FileCheck2, title: `Check ${s.name}'s ID proof`, body: d.label, href: `/admin/students/${s._id}`, at: d.uploadedAt })
        );
    });
  }
  if (can(role, "practicals.review")) {
    submissions
      .filter((p) => p.status === "pending" && mine(p.studentId))
      .forEach((p) =>
        list.push({
          id: `prac:${p._id}:${p.attempt ?? 1}`,
          icon: Wrench,
          title: `Practical to review${p.late ? " (late)" : ""}`,
          body: name(p.studentId),
          href: "/admin/practicals",
          at: p.submittedAt,
        })
      );
  }
  if (can(role, "support.manage")) {
    supportTickets
      .filter((t) => t.status === "open" && mine(t.studentId))
      .forEach((t) =>
        list.push({ id: `sup:${t._id}`, icon: LifeBuoy, title: `${name(t.studentId)} asked for help`, body: t.topic, href: "/admin/guest-lectures", at: t.createdAt })
      );
  }
  if (can(role, "fees.view")) {
    fees
      .filter((f) => paymentStatus(f) === "pending")
      .forEach((f) =>
        list.push({ id: `fee:${f._id}`, icon: CreditCard, title: `Payment pending: ${f.receiptNo}`, body: name(f.studentId), href: "/admin/fees", at: f.paidAt })
      );
  }
  if (can(role, "privacy.manage")) {
    privacyRequests
      .filter((r) => r.status === "open")
      .forEach((r) =>
        list.push({
          id: `priv:${r._id}`,
          icon: ShieldCheck,
          title: `${name(r.studentId)} asked to ${r.type === "deletion" ? "delete" : "download"} their data`,
          body: "Privacy request",
          href: "/admin/settings?tab=privacy",
          at: r.createdAt,
        })
      );
  }
  return list.sort((a, b) => b.at.localeCompare(a.at));
}

export function AdminAlertsBell() {
  const { currentUser, notificationReads } = useLMS();
  const { learning } = useServices();
  const items = useAdminAlerts();
  const [open, setOpen] = useState(false);
  const read = new Set(notificationReads.filter((r) => r.userId === currentUser?._id).map((r) => r.notificationId));
  const unread = items.filter((n) => !read.has(n.id));

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Alerts${unread.length ? `, ${unread.length} new` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative"
      >
        <Bell className="h-4 w-4" />
        {unread.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-[18px] text-white">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </Button>

      {open && (
        <>
          <button type="button" aria-label="Close alerts" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100dvw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-80 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <p className="text-sm font-bold">To do ({items.length})</p>
              {unread.length > 0 && (
                <button
                  type="button"
                  onClick={() => void learning.markNotificationsRead(unread.map((n) => n.id))}
                  className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                >
                  Mark all seen
                </button>
              )}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {items.length === 0 && <li className="px-4 py-6 text-center text-xs text-slate-500">Nothing waiting. All caught up.</li>}
              {items.slice(0, 30).map((n) => {
                const Icon = n.icon;
                return (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      onClick={() => {
                        void learning.markNotificationsRead([n.id]);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex gap-3 px-4 py-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800",
                        !read.has(n.id) && "bg-teal-50/60 dark:bg-teal-950/30"
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-900 dark:text-white">{n.title}</span>
                        <span className="block truncate text-slate-500">{n.body}</span>
                        {n.at && <span className="block text-[10px] text-slate-400">{formatDate(n.at)}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
