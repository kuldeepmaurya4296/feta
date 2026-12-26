"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, CreditCard, Download, Info, Receipt, Wallet } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { FeeReceiptModal, PAYMENT_CATEGORY_LABEL } from "@/components/shared/FeeReceiptModal";
import { FilterBar } from "@/components/shared/FilterBar";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { PaymentDialog } from "@/components/shared/PaymentDialog";
import { StatCard } from "@/components/shared/StatCard";
import { FormatBadge } from "@/components/shared/CourseCard";
import { TabStrip } from "@/components/student/CourseSections";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import {
  Course,
  FeePayment,
  getCourseFormat,
  paymentCategory,
  paymentChannel,
  paymentStatus,
  requiresAttendance,
} from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { useServiceData } from "@/hooks/useServiceData";
import { API_GRAPHQL } from "@/lib/demo";
import { fetchMyFees } from "@/services/graphql";
import { cn, downloadCsv, formatDate, formatINR } from "@/lib/utils";

type HistoryTab = "all" | "program" | "purchases" | "issues" | "refunds";

const STATUS_BADGE: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  success: { label: "Paid", variant: "success" },
  pending: { label: "Pending", variant: "warning" },
  failed: { label: "Failed", variant: "destructive" },
};

const TAB_TEST: Record<HistoryTab, (f: FeePayment) => boolean> = {
  all: () => true,
  program: (f) => ["registration", "installment", "full_payment"].includes(paymentCategory(f)),
  purchases: (f) => paymentCategory(f) === "course_purchase",
  issues: (f) => ["pending", "failed"].includes(paymentStatus(f)),
  // Refunds are their own records: this tab is filtered by them below.
  refunds: () => true,
};

const KEYS = ["course", "tab", "q", "mode", "channel", "status", "from", "to", "sort"] as const;
const PAGE_SIZE = 8;

function FeesContent() {
  const { activeStudent, fees, courses, getStudentCourseIds, getCourseFeeSummary, getStudentFeeSummary, getStudentRefunds } = useLMS();
  const { values, setValues, clear } = useQueryState(KEYS);
  const [selected, setSelected] = useState<FeePayment | null>(null);
  const [payCourse, setPayCourse] = useState<Course | null>(null);
  const [page, setPage] = useState(1);

  // With GraphQL on, the sums and history come from the server (`myFees`); the store's copy shows meanwhile.
  const storeFees = fees.filter((f) => f.studentId === activeStudent._id);
  const serverFees = useServiceData(
    () => (API_GRAPHQL ? fetchMyFees() : Promise.resolve({ ok: true as const, data: null })),
    `${activeStudent._id}:${storeFees.map((f) => `${f._id}.${f.status ?? ""}.${f.amount}`).join(",")}`
  ).data;
  const feeOf = (courseId: string) => serverFees?.courses.find((c) => c.courseId === courseId) ?? getCourseFeeSummary(activeStudent._id, courseId);

  const myCourses = courses.filter((c) => getStudentCourseIds(activeStudent._id).includes(c._id));
  const ledger = myCourses.map((course) => ({ course, fee: feeOf(course._id) }));
  const summary = serverFees
    ? { totalCourseFee: serverFees.totalCourseFee, paidFee: serverFees.paid, pendingDue: serverFees.due }
    : getStudentFeeSummary(activeStudent._id);
  // Older payments have no courseId: they belong to the first classroom/live course.
  const legacyCourseId = myCourses.find((c) => requiresAttendance(c))?._id;
  const courseIdOf = (f: FeePayment) => f.courseId ?? legacyCourseId ?? "";
  const courseTitle = (f: FeePayment) => courses.find((c) => c._id === courseIdOf(f))?.title ?? "FETA Program";

  const myFees: FeePayment[] = serverFees?.payments ?? storeFees;
  const myRefunds = serverFees?.refunds ?? getStudentRefunds(activeStudent._id);
  const refundedOn = (f: FeePayment) => myRefunds.filter((r) => r.paymentId === f._id).reduce((sum, r) => sum + r.amount, 0);
  const lastPaid = myFees
    .filter((f) => paymentStatus(f) === "success")
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];

  const tab: HistoryTab = (Object.keys(TAB_TEST) as HistoryTab[]).includes(values.tab as HistoryTab)
    ? (values.tab as HistoryTab)
    : "all";
  const q = values.q.trim().toLowerCase();
  const history = myFees
    .filter(TAB_TEST[tab])
    .filter((f) => tab !== "refunds" || refundedOn(f) > 0)
    .filter((f) => !values.course || courseIdOf(f) === values.course)
    .filter((f) => !values.mode || f.mode === values.mode)
    .filter((f) => !values.channel || paymentChannel(f) === values.channel)
    .filter((f) => !values.status || paymentStatus(f) === values.status)
    .filter((f) => !values.from || f.paidAt.slice(0, 10) >= values.from)
    .filter((f) => !values.to || f.paidAt.slice(0, 10) <= values.to)
    .filter(
      (f) =>
        !q ||
        `${f.receiptNo} ${f.referenceId} ${f.note} ${courseTitle(f)} ${f.mode}`.toLowerCase().includes(q)
    )
    .sort((a, b) => {
      switch (values.sort) {
        case "oldest":
          return a.paidAt.localeCompare(b.paidAt);
        case "amount_desc":
          return b.amount - a.amount;
        case "amount_asc":
          return a.amount - b.amount;
        default:
          return b.paidAt.localeCompare(a.paidAt);
      }
    });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(history.length / PAGE_SIZE)));
  const pageRows = history.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const update = (patch: Partial<Record<(typeof KEYS)[number], string>>) => {
    setPage(1);
    setValues(patch);
  };

  const exportCsv = () =>
    downloadCsv(
      `feta-payments-${activeStudent.rollNo}.csv`,
      ["Date", "Receipt", "Course", "Type", "Amount", "Method", "Paid via", "Status", "Reference"],
      history.map((f) => [
        f.paidAt.slice(0, 10),
        f.receiptNo,
        courseTitle(f),
        PAYMENT_CATEGORY_LABEL[paymentCategory(f)],
        f.amount,
        f.mode,
        paymentChannel(f) === "online" ? "Online" : "Centre",
        STATUS_BADGE[paymentStatus(f)].label,
        f.referenceId,
      ])
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Fees &amp; Payments</h1>
        <p className="text-sm text-slate-500">Course-wise fees, online payment and your full payment history.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard index={0} title="Total Fees" value={formatINR(summary.totalCourseFee)} subtitle={`${myCourses.length} course${myCourses.length === 1 ? "" : "s"}`} icon={Wallet} accent="navy" />
        <StatCard index={1} title="Paid" value={formatINR(summary.paidFee)} subtitle="Successful payments" icon={CheckCircle2} accent="emerald" />
        <StatCard
          index={2}
          title="Due"
          value={summary.pendingDue === 0 ? "Cleared" : formatINR(summary.pendingDue)}
          subtitle={summary.pendingDue === 0 ? "Nothing to pay" : "Pay in full online"}
          icon={CreditCard}
          accent={summary.pendingDue === 0 ? "emerald" : "amber"}
        />
        <StatCard
          index={3}
          title="Last Payment"
          value={lastPaid ? formatINR(lastPaid.amount) : "—"}
          subtitle={lastPaid ? formatDate(lastPaid.paidAt) : "No payments yet"}
          icon={CalendarClock}
          accent="teal"
        />
      </div>

      {/* Per-course ledger */}
      <Card>
        <CardHeader>
          <CardTitle>Fees by course</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {ledger.length === 0 && <p className="text-xs text-slate-500">You have no courses yet.</p>}
          {ledger.map(({ course, fee }) => (
            <div
              key={course._id}
              className={cn(
                "flex flex-wrap items-center gap-4 rounded-2xl border p-4",
                values.course === course._id
                  ? "border-teal-400 bg-teal-50/40 dark:border-teal-700 dark:bg-teal-950/20"
                  : "border-slate-200 dark:border-slate-800"
              )}
            >
              <div className="min-w-[200px] flex-1">
                <div className="flex items-center gap-2">
                  <FormatBadge format={getCourseFormat(course)} />
                  <Badge variant={fee.status === "paid" ? "success" : fee.status === "partial" ? "warning" : "destructive"}>
                    {fee.status === "paid" ? "Paid" : fee.status === "partial" ? "Partly paid" : "Unpaid"}
                  </Badge>
                </div>
                <p className="mt-1 font-bold text-slate-900 dark:text-white">{course.title}</p>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3 sm:gap-4">
                <div>
                  <dt className="text-slate-500">Fee</dt>
                  <dd className="font-semibold">{formatINR(fee.netFee)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Paid</dt>
                  <dd className="font-semibold text-emerald-600">{formatINR(fee.paid)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Due</dt>
                  <dd className={cn("font-semibold", fee.due > 0 ? "text-amber-600" : "text-slate-500")}>{formatINR(fee.due)}</dd>
                </div>
              </dl>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => update({ course: values.course === course._id ? "" : course._id })}
                >
                  {values.course === course._id ? "All payments" : "Payments"}
                </Button>
                {fee.due > 0 && (
                  <Button size="sm" onClick={() => setPayCourse(course)}>
                    Pay {formatINR(fee.due)}
                  </Button>
                )}
              </div>
            </div>
          ))}
          <p className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden />
            Online payment always clears the full remaining fee of a course. To pay in parts or by cash, visit the FETA centre —
            those payments appear here with &quot;Centre&quot;.
          </p>
        </CardContent>
      </Card>

      {/* History */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Payment history</CardTitle>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={history.length === 0}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <TabStrip
            label="Payment type"
            value={tab}
            onChange={(v) => update({ tab: v === "all" ? "" : v })}
            tabs={[
              { value: "all", label: "All", count: myFees.length },
              { value: "program", label: "Program fees", count: myFees.filter(TAB_TEST.program).length },
              { value: "purchases", label: "Course purchases", count: myFees.filter(TAB_TEST.purchases).length },
              { value: "issues", label: "Pending / Failed", count: myFees.filter(TAB_TEST.issues).length },
              { value: "refunds", label: "Refunds", count: myFees.filter(TAB_TEST.refunds).length },
            ]}
          />
          <FilterBar
            search={values.q}
            onSearch={(v) => update({ q: v })}
            placeholder="Search receipt, reference or course"
            values={values}
            onChange={(key, value) => update({ [key]: value })}
            onClear={() => {
              setPage(1);
              clear();
            }}
            resultLabel={`${history.length} payment${history.length === 1 ? "" : "s"}`}
            selects={[
              { key: "course", label: "Course", options: myCourses.map((c) => ({ value: c._id, label: c.title })) },
              {
                key: "mode",
                label: "Method",
                options: ["UPI", "Card", "Net Banking", "Bank Transfer", "Cash"].map((m) => ({ value: m, label: m })),
              },
              { key: "channel", label: "Paid via", options: [{ value: "online", label: "Online" }, { value: "centre", label: "Centre" }] },
              {
                key: "status",
                label: "Status",
                options: Object.entries(STATUS_BADGE).map(([value, b]) => ({ value, label: b.label })),
              },
              {
                key: "sort",
                label: "Sort",
                options: [
                  { value: "oldest", label: "Oldest first" },
                  { value: "amount_desc", label: "Amount: high to low" },
                  { value: "amount_asc", label: "Amount: low to high" },
                ],
              },
            ]}
          >
            <label className="flex items-center gap-1 text-xs text-slate-500">
              From
              <Input type="date" value={values.from} onChange={(e) => update({ from: e.target.value })} className="h-10 w-auto text-xs" />
            </label>
            <label className="flex items-center gap-1 text-xs text-slate-500">
              To
              <Input type="date" value={values.to} onChange={(e) => update({ to: e.target.value })} className="h-10 w-auto text-xs" />
            </label>
          </FilterBar>

          {history.length === 0 ? (
            <EmptyState icon={Receipt} title="No payments match" description="Try another tab or clear the filters." />
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 font-bold">Date</th>
                    <th className="py-2 pr-3 font-bold">Receipt</th>
                    <th className="py-2 pr-3 font-bold">Course</th>
                    <th className="py-2 pr-3 font-bold">Type</th>
                    <th className="py-2 pr-3 font-bold">Method</th>
                    <th className="py-2 pr-3 text-right font-bold">Amount</th>
                    <th className="py-2 pr-3 font-bold">Status</th>
                    <th className="py-2 font-bold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pageRows.map((f) => {
                    const st = paymentStatus(f);
                    const retryCourse = courses.find((c) => c._id === courseIdOf(f));
                    const canRetry =
                      st === "failed" && retryCourse && feeOf(retryCourse._id).due > 0;
                    return (
                      <tr key={f._id} className="align-middle">
                        <td className="py-2.5 pr-3 text-xs text-slate-500">{formatDate(f.paidAt)}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs">{f.receiptNo}</td>
                        <td className="max-w-[200px] truncate py-2.5 pr-3 text-xs font-semibold">{courseTitle(f)}</td>
                        <td className="py-2.5 pr-3 text-xs">{PAYMENT_CATEGORY_LABEL[paymentCategory(f)]}</td>
                        <td className="py-2.5 pr-3 text-xs">
                          {f.mode}
                          <span className="block text-[10px] text-slate-400">
                            {paymentChannel(f) === "online" ? "Online" : "Centre"}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold">
                          {formatINR(f.amount)}
                          {refundedOn(f) > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-500">
                              {formatINR(refundedOn(f))} refunded
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant={STATUS_BADGE[st].variant}>{STATUS_BADGE[st].label}</Badge>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="flex justify-end gap-1.5">
                            {canRetry && (
                              <Button size="sm" variant="mint" onClick={() => setPayCourse(retryCourse)}>
                                Retry
                              </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => setSelected(f)}>
                              {st === "success" ? "Receipt" : "Details"}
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
          <PaginationBar page={currentPage} totalItems={history.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
          <p className="text-xs text-slate-500">
            Need help with a payment?{" "}
            <Link href="/student/support" className="font-semibold text-teal-700 hover:underline dark:text-teal-300">
              Raise a support request
            </Link>
          </p>
        </CardContent>
      </Card>

      <FeeReceiptModal open={!!selected} onOpenChange={(v) => !v && setSelected(null)} payment={selected} student={activeStudent} />
      <PaymentDialog
        open={!!payCourse}
        onOpenChange={(v) => !v && setPayCourse(null)}
        course={payCourse}
      />
    </div>
  );
}

export default function StudentFeesPage() {
  return (
    <>
      <Suspense fallback={null}>
        <FeesContent />
      </Suspense>
    </>
  );
}
