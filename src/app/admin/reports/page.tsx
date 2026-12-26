"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { countsAsPaid, requiresAttendance, seatsTaken, toISODate } from "@/data";
import { API_ADMIN } from "@/lib/demo";
import { can } from "@/lib/permissions";
import { downloadCsv, formatINR } from "@/lib/utils";

type Row = (string | number)[];

/** A small table with a CSV download. Numbers in `money` columns show as rupees. */
function ReportTable({
  title,
  note,
  headers,
  rows,
  money = [],
  file,
  server,
}: {
  title: string;
  note?: string;
  headers: string[];
  rows: Row[];
  money?: number[];
  file: string;
  /** With the API on, the CSV comes from the server (every record, not only this screen's copy). */
  server?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>{title}</CardTitle>
          {note && <p className="text-xs text-slate-500">{note}</p>}
        </div>
        {API_ADMIN && server ? (
          <a className={buttonVariants({ size: "sm", variant: "outline" })} href={server} download>
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
        ) : (
          <Button size="sm" variant="outline" disabled={rows.length === 0} onClick={() => downloadCsv(file, headers, rows)}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">Nothing in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800">
                <tr>
                  {headers.map((h, i) => (
                    <th key={h} className={i === 0 ? "py-2 pr-3" : "py-2 pr-3 text-right"}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={String(r[0])}>
                    {r.map((v, i) => (
                      <td key={i} className={i === 0 ? "py-2 pr-3 font-semibold" : "py-2 pr-3 text-right tabular-nums"}>
                        {money.includes(i) && typeof v === "number" ? formatINR(v) : v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const monthOf = (iso: string) => iso.slice(0, 7);
const monthLabel = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

export default function AdminReportsPage() {
  const {
    currentUser,
    activeFaculty,
    students: allStudents,
    courses,
    batches: allBatches,
    enrollments,
    fees,
    refunds,
    enquiries,
    getCourseFeeSummary,
    getStudentAttendanceRate,
    getStudentBatchIds,
  } = useLMS();
  const finance = can(currentUser?.role, "reports.finance");
  const seesEnquiries = can(currentUser?.role, "enquiries.manage");
  const yearAgo = new Date();
  yearAgo.setMonth(yearAgo.getMonth() - 11, 1);
  const [from, setFrom] = useState(toISODate(yearAgo));
  const [to, setTo] = useState(toISODate(new Date()));
  const inRange = (iso: string) => iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;
  const csvUrl = (name: string) => `/api/v1/reports/${name}.csv?from=${from}&to=${to}`;

  // Trainers see only their own batches and the students in them.
  const batches = activeFaculty ? allBatches.filter((b) => b.facultyIds?.includes(activeFaculty._id)) : allBatches;
  const batchIds = new Set(batches.map((b) => b._id));
  const students = activeFaculty
    ? allStudents.filter((s) => getStudentBatchIds(s._id).some((id) => batchIds.has(id)))
    : allStudents;
  const studentIds = new Set(students.map((s) => s._id));
  const myEnrollments = enrollments.filter((e) => studentIds.has(e.studentId));

  // Admissions per month.
  const admissions = new Map<string, number>();
  myEnrollments.filter((e) => inRange(e.enrolledAt)).forEach((e) => admissions.set(monthOf(e.enrolledAt), (admissions.get(monthOf(e.enrolledAt)) ?? 0) + 1));
  const admissionRows: Row[] = [...admissions.entries()].sort().map(([m, n]) => [monthLabel(m), n]);

  // Money per month: collected, refunded, net. Split by how it was paid.
  const paid = fees.filter((f) => countsAsPaid(f) && inRange(f.paidAt));
  const months = new Map<string, { online: number; centre: number; refunded: number }>();
  const bucket = (m: string) => months.get(m) ?? months.set(m, { online: 0, centre: 0, refunded: 0 }).get(m)!;
  paid.forEach((f) => {
    const b = bucket(monthOf(f.paidAt));
    if ((f.channel ?? "centre") === "online") b.online += f.amount;
    else b.centre += f.amount;
  });
  refunds.filter((r) => inRange(r.refundedAt)).forEach((r) => (bucket(monthOf(r.refundedAt)).refunded += r.amount));
  const moneyRows: Row[] = [...months.entries()]
    .sort()
    .map(([m, v]) => [monthLabel(m), v.online, v.centre, v.refunded, v.online + v.centre - v.refunded]);

  const modes = new Map<string, number>();
  paid.forEach((f) => modes.set(f.mode, (modes.get(f.mode) ?? 0) + f.amount));
  const modeRows: Row[] = [...modes.entries()].sort((a, b) => b[1] - a[1]).map(([m, v]) => [m, paid.filter((f) => f.mode === m).length, v]);

  // Course-wise: students, fee, collected, still due.
  const courseRows: Row[] = courses
    .map((c) => {
      const enrolled = myEnrollments.filter((e) => e.courseId === c._id);
      const sums = enrolled.map((e) => getCourseFeeSummary(e.studentId, c._id));
      const row: Row = [c.title, enrolled.length];
      if (finance)
        row.push(
          sums.reduce((s, x) => s + x.netFee, 0),
          sums.reduce((s, x) => s + x.paid, 0),
          sums.reduce((s, x) => s + x.due, 0)
        );
      return row;
    })
    .filter((r) => Number(r[1]) > 0);

  // Batch-wise: seats and average attendance.
  const batchRows: Row[] = batches.map((b) => {
    const courseId = b.assignedCourseIds?.[0];
    const ids = enrollments.filter((e) => e.batchId === b._id).map((e) => e.studentId);
    const rates = ids
      .map((id) => getStudentAttendanceRate(id, courseId))
      .filter((r): r is number => r !== null);
    const avg = rates.length ? Math.round(rates.reduce((s, r) => s + r, 0) / rates.length) : null;
    return [b.name, `${seatsTaken(allStudents, enrollments, b._id)} / ${b.capacity}`, avg === null ? "—" : `${avg}%`, b.status];
  });

  // Enquiries: how many became students.
  const enq = enquiries.filter((e) => inRange(e.createdAt));
  const enquiryRows: Row[] = enq.length
    ? [
        ["All enquiries", enq.length],
        ["Still open", enq.filter((e) => e.status === "new" || e.status === "contacted").length],
        ["Became students", enq.filter((e) => e.status === "converted").length],
        ["Closed", enq.filter((e) => e.status === "closed").length],
        ["Conversion", `${Math.round((enq.filter((e) => e.status === "converted").length / enq.length) * 100)}%`],
      ]
    : [];

  const attendanceCourses = courses.filter((c) => requiresAttendance(c)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Reports</h1>
          <p className="text-sm text-slate-500">
            {activeFaculty ? "Your batches and students." : "Admissions, fee collection, courses, batches and enquiries."} Download any table as CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="rep-from" className="text-xs font-semibold">From</label>
            <Input id="rep-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="rep-to" className="text-xs font-semibold">To</label>
            <Input id="rep-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ReportTable title="Admissions by month" headers={["Month", "Enrolments"]} rows={admissionRows} file={`feta-admissions-${from}-${to}.csv`} server={csvUrl("admissions")} />
        {finance ? (
          <ReportTable
            title="Payment modes"
            note="Successful payments in this period."
            headers={["Mode", "Payments", "Amount"]}
            rows={modeRows}
            money={[2]}
            file={`feta-payment-modes-${from}-${to}.csv`}
            server={csvUrl("payment-modes")}
          />
        ) : seesEnquiries ? (
          <ReportTable
            title="Enquiries"
            headers={["", "Count"]}
            rows={enquiryRows}
            file={`feta-enquiries-${from}-${to}.csv`}
            server={csvUrl("enquiries")}
          />
        ) : null}
      </div>

      {finance && (
        <ReportTable
          title="Fee collection by month"
          note="Online = paid on the student portal. Centre = recorded at the FETA centre."
          headers={["Month", "Online", "Centre", "Refunded", "Net"]}
          rows={moneyRows}
          money={[1, 2, 3, 4]}
          file={`feta-collection-${from}-${to}.csv`}
          server={csvUrl("collection")}
        />
      )}

      <ReportTable
        title="Courses"
        note="All time. Due counts only what students still owe."
        headers={finance ? ["Course", "Students", "Fees", "Collected", "Due"] : ["Course", "Students"]}
        rows={courseRows}
        money={[2, 3, 4]}
        file="feta-courses.csv"
        server={csvUrl("courses")}
      />

      {attendanceCourses > 0 && (
        <ReportTable
          title="Batches"
          note="Seats taken by active students, and the batch's average attendance."
          headers={["Batch", "Seats", "Avg attendance", "Status"]}
          rows={batchRows}
          file="feta-batches.csv"
          server={csvUrl("batches")}
        />
      )}

      {finance && seesEnquiries && (
        <ReportTable title="Enquiries" headers={["", "Count"]} rows={enquiryRows} file={`feta-enquiries-${from}-${to}.csv`} server={csvUrl("enquiries")} />
      )}
    </div>
  );
}
