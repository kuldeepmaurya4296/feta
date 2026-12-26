"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, Bell, CreditCard, Megaphone, MessageCircleReply, Radio, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { liveSessionState } from "@/data";
import { cn, formatINR } from "@/lib/utils";

interface StudentNotification {
  id: string;
  icon: typeof Bell;
  title: string;
  body: string;
  href: string;
  at: string;
}

/** Builds the student's notification feed from existing data (no separate inbox to keep in sync). */
function useStudentNotifications(): StudentNotification[] {
  const {
    activeStudent,
    announcements,
    courses,
    lessons,
    submissions,
    supportTickets,
    liveSessions,
    getStudentCourseIds,
    getCourseFeeSummary,
    getCertificateStatus,
    getStudentBatchIds,
  } = useLMS();
  const myCourseIds = getStudentCourseIds(activeStudent._id);
  const title = (id: string) => courses.find((c) => c._id === id)?.title ?? "your course";
  const now = new Date();
  const list: StudentNotification[] = [];

  announcements
    .filter((a) => a.batchId === "all" || getStudentBatchIds(activeStudent._id).includes(a.batchId))
    .forEach((a) =>
      list.push({ id: `ann:${a._id}`, icon: Megaphone, title: a.title, body: a.message, href: "/student", at: a.createdAt })
    );

  myCourseIds.forEach((cid) => {
    const fee = getCourseFeeSummary(activeStudent._id, cid);
    if (fee.due > 0) {
      list.push({
        id: `fee:${cid}:${fee.due}`,
        icon: CreditCard,
        title: `${formatINR(fee.due)} fee due`,
        body: title(cid),
        href: `/student/fees?course=${cid}`,
        at: activeStudent.joinedAt,
      });
    }
    const cert = getCertificateStatus(activeStudent._id, cid);
    if (cert.certificate) {
      list.push({
        id: `cert:${cert.certificate._id}`,
        icon: Award,
        title: "Certificate issued",
        body: `${title(cid)} · ${cert.certificate.certificateNo}`,
        href: "/student/certificates",
        at: cert.certificate.createdAt,
      });
    } else if (cert.eligible) {
      list.push({
        id: `certready:${cid}`,
        icon: Award,
        title: "Certificate ready",
        body: title(cid),
        href: `/student/courses/${cid}?tab=certificate`,
        at: now.toISOString(),
      });
    }
  });

  liveSessions
    .filter((s) => myCourseIds.includes(s.courseId) && getStudentBatchIds(activeStudent._id).includes(s.batchId))
    .filter((s) => {
      const st = liveSessionState(s, now);
      return st === "live" || st === "joinable" || (st === "upcoming" && new Date(s.startAt).getTime() - now.getTime() < 24 * 3600_000);
    })
    .forEach((s) =>
      list.push({
        id: `live:${s._id}`,
        icon: Radio,
        title: liveSessionState(s, now) === "live" ? "Live class is on now" : "Live class soon",
        body: s.title,
        href: `/student/courses/${s.courseId}`,
        at: s.startAt,
      })
    );

  submissions
    .filter((s) => s.studentId === activeStudent._id && s.status !== "pending" && s.reviewedAt)
    .forEach((s) => {
      const lesson = lessons.find((l) => l._id === s.lessonId);
      list.push({
        id: `sub:${s._id}:${s.status}`,
        icon: Wrench,
        title: s.status === "approved" ? "Practical approved" : "Practical needs changes",
        body: lesson ? `Day ${lesson.dayNumber} · ${lesson.title}` : "Practical task",
        href: lesson ? `/student/learn/${lesson.courseId}?lesson=${lesson._id}` : "/student/courses",
        at: s.reviewedAt!,
      });
    });

  supportTickets
    .filter((t) => t.studentId === activeStudent._id && t.adminReply)
    .forEach((t) =>
      list.push({
        id: `ticket:${t._id}:${t.status}`,
        icon: MessageCircleReply,
        title: "Mentor replied to your doubt",
        body: t.topic,
        href: "/student/support",
        at: t.createdAt,
      })
    );

  return list.sort((a, b) => b.at.localeCompare(a.at));
}

export function NotificationBell() {
  const { activeProgress } = useLMS();
  const { learning } = useServices();
  const items = useStudentNotifications();
  const [open, setOpen] = useState(false);
  const read = new Set(activeProgress.readNotificationIds ?? []);
  const unread = items.filter((n) => !read.has(n.id));

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ""}`}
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
          <button type="button" aria-label="Close notifications" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100dvw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-80 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <p className="text-sm font-bold">Notifications</p>
              {unread.length > 0 && (
                <button
                  type="button"
                  onClick={() => void learning.markNotificationsRead(unread.map((n) => n.id))}
                  className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-300"
                >
                  Mark all read
                </button>
              )}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {items.length === 0 && <li className="px-4 py-6 text-center text-xs text-slate-500">You&apos;re all caught up.</li>}
              {items.map((n) => {
                const Icon = n.icon;
                const isUnread = !read.has(n.id);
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
                        isUnread && "bg-teal-50/60 dark:bg-teal-950/30"
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900 dark:text-white">{n.title}</span>
                        <span className="line-clamp-2 text-slate-500">{n.body}</span>
                      </span>
                      {isUnread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-500" aria-label="Unread" />}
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
