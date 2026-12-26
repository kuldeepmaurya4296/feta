import "server-only";
import { z } from "zod";
import { can, type Permission } from "@/lib/permissions";
import { ok, type Result } from "@/lib/result";
import { isoDate } from "@/lib/schemas/common";
import type { SessionUser } from "../auth/session";
import { batchScope, need, studentScope } from "../auth/rbac";
import { col } from "../db/collections";
import { HttpError } from "../http/errors";
import { asResult, indiaDate } from "./common";

/**
 * Reports (M7): the tables on the Reports page, worked out in the database instead of the browser, so they
 * cover every record and not only the copy a screen holds. A trainer's reports cover their own batches and
 * the students in them; money reports need `reports.finance`, the enquiry report `enquiries.manage`.
 */

export const REPORT_NAMES = ["admissions", "collection", "payment-modes", "courses", "batches", "enquiries"] as const;
export type ReportName = (typeof REPORT_NAMES)[number];

const NEEDS: Partial<Record<ReportName, Permission>> = {
  collection: "reports.finance",
  "payment-modes": "reports.finance",
  enquiries: "enquiries.manage",
};

export interface Report {
  name: ReportName;
  from: string;
  to: string;
  headers: string[];
  rows: (string | number)[][];
}

export const reportInput = z
  .strictObject({ from: isoDate.optional(), to: isoDate.optional() })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: "The start date must be before the end date.", path: ["from"] });

/** Payments that count as money received: pending and failed online attempts don't. */
const COUNTED = { status: { $nin: ["pending", "failed"] } } as const;
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
/** The UTC instants that bound IST dates, for fields saved as ISO times (enrolments, enquiries). */
const istStart = (date: string) => new Date(`${date}T00:00:00+05:30`).toISOString();
const istEnd = (date: string) => new Date(new Date(`${date}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();

function range(input: z.infer<typeof reportInput>) {
  const to = input.to ?? indiaDate();
  const from = input.from ?? `${Number(to.slice(0, 4)) - 1}-${to.slice(5, 7)}-01`;
  if (from > to) throw new HttpError("invalid", "The start date must be before the end date.", "from");
  if (Date.parse(to) - Date.parse(from) > 3 * 366 * 86_400_000) throw new HttpError("invalid", "Pick at most three years.", "from");
  return { from, to };
}

export function report(user: SessionUser, name: string, input: z.infer<typeof reportInput>): Promise<Result<Report>> {
  return asResult(async () => {
    need(user, "reports.view");
    if (!(REPORT_NAMES as readonly string[]).includes(name)) throw new HttpError("not_found", "There is no such report.");
    const report = name as ReportName;
    const extra = NEEDS[report];
    if (extra) need(user, extra);
    const { from, to } = range(input);
    const students = await studentScope(user);
    const ofStudents = students ? { studentId: { $in: [...students] } } : {};
    const base = { name: report, from, to };

    if (report === "admissions") {
      const rows = await col("enrollments")
        .aggregate<{ _id: string; n: number }>([
          { $match: { ...ofStudents, enrolledAt: { $gte: istStart(from), $lt: istEnd(to) } } },
          { $group: { _id: { $substrCP: ["$enrolledAt", 0, 7] }, n: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ])
        .toArray();
      return ok({ ...base, headers: ["Month", "Enrolments"], rows: rows.map((r) => [monthLabel(r._id), r.n]) });
    }

    if (report === "collection") {
      const [paid, refunded] = await Promise.all([
        col("fees")
          .aggregate<{ _id: { m: string; online: boolean }; total: number }>([
            { $match: { ...COUNTED, paidAt: { $gte: from, $lte: to } } },
            { $group: { _id: { m: { $substrCP: ["$paidAt", 0, 7] }, online: { $eq: ["$channel", "online"] } }, total: { $sum: "$amount" } } },
          ])
          .toArray(),
        col("refunds")
          .aggregate<{ _id: string; total: number }>([
            { $match: { refundedAt: { $gte: from, $lte: to } } },
            { $group: { _id: { $substrCP: ["$refundedAt", 0, 7] }, total: { $sum: "$amount" } } },
          ])
          .toArray(),
      ]);
      const months = new Map<string, { online: number; centre: number; refunded: number }>();
      const bucket = (m: string) => months.get(m) ?? months.set(m, { online: 0, centre: 0, refunded: 0 }).get(m)!;
      for (const p of paid) bucket(p._id.m)[p._id.online ? "online" : "centre"] += p.total;
      for (const r of refunded) bucket(r._id).refunded += r.total;
      const rows = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([m, v]) => [monthLabel(m), v.online, v.centre, v.refunded, v.online + v.centre - v.refunded]);
      return ok({ ...base, headers: ["Month", "Online", "Centre", "Refunded", "Net"], rows });
    }

    if (report === "payment-modes") {
      const rows = await col("fees")
        .aggregate<{ _id: string; n: number; total: number }>([
          { $match: { ...COUNTED, paidAt: { $gte: from, $lte: to } } },
          { $group: { _id: "$mode", n: { $sum: 1 }, total: { $sum: "$amount" } } },
          { $sort: { total: -1 } },
        ])
        .toArray();
      return ok({ ...base, headers: ["Mode", "Payments", "Amount"], rows: rows.map((r) => [r._id ?? "Other", r.n, r.total]) });
    }

    if (report === "courses") {
      const finance = can(user.role, "reports.finance");
      const [courses, enrolments, payments] = await Promise.all([
        col("courses").find({}, { projection: { title: 1 } }).toArray(),
        col("enrollments").find(ofStudents, { projection: { studentId: 1, courseId: 1, netFee: 1 } }).toArray(),
        finance
          ? col("fees")
              .aggregate<{ _id: { s: string; c: string }; paid: number }>([
                { $match: { ...COUNTED, ...ofStudents } },
                { $group: { _id: { s: "$studentId", c: "$courseId" }, paid: { $sum: { $subtract: ["$amount", { $ifNull: ["$refundedAmount", 0] }] } } } },
              ])
              .toArray()
          : [],
      ]);
      const paidBy = new Map(payments.map((p) => [`${p._id.s}:${p._id.c}`, p.paid]));
      const rows: (string | number)[][] = [];
      for (const c of courses) {
        const mine = enrolments.filter((e) => e.courseId === c._id);
        if (!mine.length) continue;
        const row: (string | number)[] = [c.title, mine.length];
        if (finance) {
          let fees = 0, collected = 0, due = 0;
          for (const e of mine) {
            const paid = paidBy.get(`${e.studentId}:${c._id}`) ?? 0;
            fees += e.netFee ?? 0;
            collected += paid;
            due += Math.max(0, (e.netFee ?? 0) - paid);
          }
          row.push(fees, collected, due);
        }
        rows.push(row);
      }
      return ok({ ...base, headers: finance ? ["Course", "Students", "Fees", "Collected", "Due"] : ["Course", "Students"], rows });
    }

    if (report === "batches") {
      const scope = await batchScope(user);
      const batches = await col("batches")
        .find(scope ? { _id: { $in: scope } } : {}, { projection: { name: 1, capacity: 1, seatsTaken: 1, status: 1 } })
        .sort({ startDate: -1 })
        .limit(500)
        .toArray();
      const ids = batches.map((b) => b._id);
      const [members, marks] = await Promise.all([
        col("enrollments").find({ batchId: { $in: ids } }, { projection: { batchId: 1, studentId: 1 } }).toArray(),
        col("attendance")
          .aggregate<{ _id: { b: string; s: string }; total: number; present: number }>([
            { $match: { batchId: { $in: ids } } },
            { $group: { _id: { b: "$batchId", s: "$studentId" }, total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] } } } },
          ])
          .toArray(),
      ]);
      const inBatch = new Set(members.map((m) => `${m.batchId}:${m.studentId}`));
      const rows = batches.map((b) => {
        // Average of each current student's rate, as the attendance screens show it.
        const rates = marks.filter((m) => m._id.b === b._id && m.total > 0 && inBatch.has(`${m._id.b}:${m._id.s}`)).map((m) => (m.present / m.total) * 100);
        const avg = rates.length ? `${Math.round(rates.reduce((s, r) => s + r, 0) / rates.length)}%` : "—";
        return [b.name, `${b.seatsTaken ?? 0} / ${b.capacity}`, avg, b.status];
      });
      return ok({ ...base, headers: ["Batch", "Seats", "Avg attendance", "Status"], rows });
    }

    // enquiries
    const counts = await col("enquiries")
      .aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: istStart(from), $lt: istEnd(to) } } }, { $group: { _id: "$status", n: { $sum: 1 } } }])
      .toArray();
    const n = (s: string[]) => counts.filter((c) => s.includes(c._id)).reduce((t, c) => t + c.n, 0);
    const all = counts.reduce((t, c) => t + c.n, 0);
    const rows: (string | number)[][] = all
      ? [
          ["All enquiries", all],
          ["Still open", n(["new", "contacted"])],
          ["Became students", n(["converted"])],
          ["Closed", n(["closed"])],
          ["Conversion", `${Math.round((n(["converted"]) / all) * 100)}%`],
        ]
      : [];
    return ok({ ...base, headers: ["", "Count"], rows });
  });
}

/** Daily numbers for one IST day, kept in `dailyStats` (one document per day, safe to write again). */
export async function writeDailyStats(date: string) {
  const [admissions, enquiries, payments, refunds, activeStudents, marks, liveClasses] = await Promise.all([
    col("enrollments").countDocuments({ enrolledAt: { $gte: istStart(date), $lt: istEnd(date) } }),
    col("enquiries").countDocuments({ createdAt: { $gte: istStart(date), $lt: istEnd(date) } }),
    col("fees").aggregate<{ total: number; n: number }>([{ $match: { ...COUNTED, paidAt: date } }, { $group: { _id: null, total: { $sum: "$amount" }, n: { $sum: 1 } } }]).toArray(),
    col("refunds").aggregate<{ total: number }>([{ $match: { refundedAt: date } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    col("students").countDocuments({ status: "active" }),
    col("attendance")
      .aggregate<{ total: number; present: number }>([
        { $match: { date } },
        { $group: { _id: null, total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ["$status", ["present", "late"]] }, 1, 0] } } } },
      ])
      .toArray(),
    col("liveSessions").countDocuments({ startAt: { $gte: istStart(date), $lt: istEnd(date) } }),
  ]);
  const stats = {
    date,
    admissions,
    enquiries,
    payments: payments[0]?.n ?? 0,
    collected: payments[0]?.total ?? 0,
    refunded: refunds[0]?.total ?? 0,
    activeStudents,
    attendanceMarks: marks[0]?.total ?? 0,
    attendancePercent: marks[0]?.total ? Math.round((marks[0].present / marks[0].total) * 100) : null,
    liveClasses,
    writtenAt: new Date(),
  };
  await col("dailyStats").updateOne({ _id: date }, { $set: stats }, { upsert: true });
  return stats;
}
