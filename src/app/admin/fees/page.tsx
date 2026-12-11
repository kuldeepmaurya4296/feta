"use client";

import { useState } from "react";
import { CreditCard, Download, Plus, Receipt, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { FeeReceiptModal, PAYMENT_CATEGORY_LABEL } from "@/components/shared/FeeReceiptModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { FeePayment, PaymentMode, paymentCategory, paymentChannel, paymentStatus } from "@/data";
import { cn, downloadCsv, formatDate, formatINR } from "@/lib/utils";
import { toast } from "sonner";

const CENTRE_MODES: PaymentMode[] = ["Cash", "UPI", "Card", "Bank Transfer", "Net Banking"];
const STATUS_VARIANT = { success: "success", pending: "warning", failed: "destructive", refunded: "secondary" } as const;
const STATUS_LABEL = { success: "Paid", pending: "Pending", failed: "Failed", refunded: "Refunded" } as const;
const PAGE_SIZE = 10;

export default function AdminFeesPage() {
  const { students, courses, fees, addFeePayment, deleteFeePayment, getStudentCourseIds, getCourseFeeSummary } = useLMS();
  const [tab, setTab] = useState<"receipts" | "dues">("receipts");
  const [rf, setRf] = useState<Record<string, string>>({ q: "", course: "", mode: "", channel: "", status: "", sort: "" });
  const [df, setDf] = useState<Record<string, string>>({ q: "", course: "", state: "", sort: "" });
  const [page, setPage] = useState(1);
  const [duePage, setDuePage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmFeeOpen, setConfirmFeeOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<FeePayment | null>(null);
  const [deleteFeeTarget, setDeleteFeeTarget] = useState<FeePayment | null>(null);
  const [form, setForm] = useState({
    studentId: students[0]?._id ?? "",
    courseId: "",
    amount: 0,
    mode: "Cash" as PaymentMode,
    referenceId: "",
    note: "",
  });

  const studentName = (id: string) => students.find((s) => s._id === id)?.name ?? "Student";
  const courseTitle = (id?: string) => courses.find((c) => c._id === id)?.title ?? "Classroom program";

  // One due row per student per course (fees are tracked course-wise).
  const allDueRows = students.flatMap((s) =>
    getStudentCourseIds(s._id).map((courseId) => {
      const fee = getCourseFeeSummary(s._id, courseId);
      const last = fee.payments
        .filter((p) => paymentStatus(p) === "success")
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
      return { student: s, courseId, fee, last };
    })
  );
  const dueRowsAll = allDueRows.filter((r) => r.fee.due > 0);
  const totalDue = dueRowsAll.reduce((s, r) => s + r.fee.due, 0);
  const totalCollected = fees.filter((f) => paymentStatus(f) === "success").reduce((s, f) => s + f.amount, 0);
  const onlineCollected = fees
    .filter((f) => paymentStatus(f) === "success" && paymentChannel(f) === "online")
    .reduce((s, f) => s + f.amount, 0);

  // Receipts tab
  const rq = rf.q.trim().toLowerCase();
  const receipts = fees
    .filter((f) => !rf.course || f.courseId === rf.course)
    .filter((f) => !rf.mode || f.mode === rf.mode)
    .filter((f) => !rf.channel || paymentChannel(f) === rf.channel)
    .filter((f) => !rf.status || paymentStatus(f) === rf.status)
    .filter(
      (f) =>
        !rq ||
        `${f.receiptNo} ${studentName(f.studentId)} ${f.referenceId} ${courseTitle(f.courseId)}`.toLowerCase().includes(rq)
    )
    .sort((a, b) =>
      rf.sort === "oldest"
        ? a.paidAt.localeCompare(b.paidAt)
        : rf.sort === "amount_desc"
        ? b.amount - a.amount
        : b.paidAt.localeCompare(a.paidAt)
    );
  const receiptPage = Math.min(page, Math.max(1, Math.ceil(receipts.length / PAGE_SIZE)));

  // Dues tab
  const dq = df.q.trim().toLowerCase();
  const dueRows = dueRowsAll
    .filter((r) => !df.course || r.courseId === df.course)
    .filter((r) => !df.state || r.fee.status === df.state)
    .filter((r) => !dq || `${r.student.name} ${r.student.rollNo} ${r.student.phone}`.toLowerCase().includes(dq))
    .sort((a, b) => {
      if (df.sort === "due_asc") return a.fee.due - b.fee.due;
      if (df.sort === "name") return a.student.name.localeCompare(b.student.name);
      if (df.sort === "oldest_payment")
        return (a.last?.paidAt ?? "").localeCompare(b.last?.paidAt ?? "");
      return b.fee.due - a.fee.due;
    });
  const duesPage = Math.min(duePage, Math.max(1, Math.ceil(dueRows.length / PAGE_SIZE)));

  // Record-payment form: course-wise, any amount up to the due (partial payments are centre-only).
  const formCourses = getStudentCourseIds(form.studentId).map((id) => ({
    id,
    fee: getCourseFeeSummary(form.studentId, id),
  }));
  const formDue = formCourses.find((c) => c.id === form.courseId)?.fee.due ?? 0;

  const openCollect = (studentId: string, courseId?: string) => {
    const options = getStudentCourseIds(studentId).map((id) => ({ id, fee: getCourseFeeSummary(studentId, id) }));
    const pick = options.find((o) => o.id === courseId) ?? options.find((o) => o.fee.due > 0) ?? options[0];
    setForm({
      studentId,
      courseId: pick?.id ?? "",
      amount: pick?.fee.due ?? 0,
      mode: "Cash",
      referenceId: "",
      note: "",
    });
    setModalOpen(true);
  };

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.courseId) return toast.error("Choose the course this payment is for.");
    if (formDue <= 0) return toast.error("Nothing is due for this course.");
    if (!(amount >= 1 && amount <= formDue)) return toast.error(`Amount must be between ₹1 and ${formatINR(formDue)}.`);
    setConfirmFeeOpen(true);
  };

  const executeRecordFee = () => {
    const amount = Number(form.amount);
    const fee = getCourseFeeSummary(form.studentId, form.courseId);
    const created = addFeePayment({
      studentId: form.studentId,
      courseId: form.courseId,
      enrollmentId: fee.enrollmentId,
      amount,
      mode: form.mode,
      referenceId: form.referenceId || `${form.mode.toUpperCase().replace(/\s+/g, "")}-CENTRE`,
      note: form.note || (amount === fee.due ? "Final balance at centre" : "Part payment at centre"),
      category: amount === fee.due && fee.paid === 0 ? "full_payment" : "installment",
      channel: "centre",
      status: "success",
    });
    setConfirmFeeOpen(false);
    setModalOpen(false);
    setReceiptPayment(created);
    toast.success(`Payment recorded! Receipt ${created.receiptNo} generated.`);
  };

  const courseOptions = courses.map((c) => ({ value: c._id, label: c.title }));

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Fees &amp; Receipts Ledger</h1>
            <p className="text-sm text-slate-500">
              Course-wise dues, online and centre payments. Part payments are recorded here at the centre only.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                tab === "receipts"
                  ? downloadCsv(
                      "feta-fee-receipts.csv",
                      ["Receipt No", "Student", "Course", "Date", "Type", "Mode", "Paid via", "Status", "Amount", "Reference"],
                      receipts.map((f) => [
                        f.receiptNo,
                        studentName(f.studentId),
                        courseTitle(f.courseId),
                        f.paidAt.slice(0, 10),
                        PAYMENT_CATEGORY_LABEL[paymentCategory(f)],
                        f.mode,
                        paymentChannel(f),
                        STATUS_LABEL[paymentStatus(f)],
                        f.amount,
                        f.referenceId,
                      ])
                    )
                  : downloadCsv(
                      "feta-pending-dues.csv",
                      ["Student", "Roll No", "Phone", "Course", "Fee", "Paid", "Due", "Last payment"],
                      dueRows.map((r) => [
                        r.student.name,
                        r.student.rollNo,
                        r.student.phone,
                        courseTitle(r.courseId),
                        r.fee.netFee,
                        r.fee.paid,
                        r.fee.due,
                        r.last?.paidAt.slice(0, 10) ?? "",
                      ])
                    )
              }
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button onClick={() => openCollect(students[0]?._id ?? "")}>
              <Plus className="h-4 w-4" /> Record Centre Payment
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <Kpi label="Total collected" value={formatINR(totalCollected)} tone="text-emerald-600" />
          <Kpi label="Collected online" value={formatINR(onlineCollected)} tone="text-teal-600" />
          <Kpi label="Pending dues" value={formatINR(totalDue)} tone="text-rose-500" />
          <Kpi label="Course fees with dues" value={String(dueRowsAll.length)} />
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900" role="tablist">
          {(
            [
              ["receipts", `All Receipts (${fees.length})`],
              ["dues", `Pending Dues (${dueRowsAll.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer",
                tab === key ? "bg-teal-600 text-white" : "text-slate-600 dark:text-slate-300"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "receipts" ? (
          <div className="space-y-4">
            <FilterBar
              search={rf.q}
              onSearch={(q) => {
                setPage(1);
                setRf((f) => ({ ...f, q }));
              }}
              placeholder="Search receipt, student, reference or course"
              values={rf}
              onChange={(k, v) => {
                setPage(1);
                setRf((f) => ({ ...f, [k]: v }));
              }}
              onClear={() => setRf({ q: "", course: "", mode: "", channel: "", status: "", sort: "" })}
              resultLabel={`${receipts.length} receipts`}
              selects={[
                { key: "course", label: "Course", options: courseOptions },
                { key: "mode", label: "Mode", options: CENTRE_MODES.map((m) => ({ value: m, label: m })) },
                { key: "channel", label: "Paid via", options: [{ value: "online", label: "Online" }, { value: "centre", label: "Centre" }] },
                { key: "status", label: "Status", options: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })) },
                { key: "sort", label: "Sort", options: [{ value: "oldest", label: "Oldest first" }, { value: "amount_desc", label: "Highest amount" }] },
              ]}
            />
            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3">Receipt No</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receipts.slice((receiptPage - 1) * PAGE_SIZE, receiptPage * PAGE_SIZE).map((f) => {
                    const st = paymentStatus(f);
                    return (
                      <tr key={f._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-teal-600">{f.receiptNo}</td>
                        <td className="px-4 py-3">
                          <p className="font-bold">{studentName(f.studentId)}</p>
                          <p className="text-xs text-slate-500">{PAYMENT_CATEGORY_LABEL[paymentCategory(f)]}</p>
                        </td>
                        <td className="max-w-[200px] truncate px-4 py-3 text-xs">{courseTitle(f.courseId)}</td>
                        <td className="px-4 py-3 text-xs">{formatDate(f.paidAt)}</td>
                        <td className="px-4 py-3 text-xs">
                          <Badge variant="secondary">{f.mode}</Badge>
                          <span className="ml-1 text-[10px] text-slate-500">{paymentChannel(f) === "online" ? "Online" : "Centre"}</span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={STATUS_VARIANT[st]}>{STATUS_LABEL[st]}</Badge>
                        </td>
                        <td className={cn("px-4 py-3 text-right font-extrabold", st === "success" ? "text-emerald-600" : "text-slate-400")}>
                          {formatINR(f.amount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button size="sm" variant="outline" onClick={() => setReceiptPayment(f)}>
                              <Receipt className="h-3.5 w-3.5" /> View
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-rose-500 hover:text-rose-600"
                              onClick={() => setDeleteFeeTarget(f)}
                              aria-label={`Delete ${f.receiptNo}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {receipts.length === 0 && <EmptyState title="No receipts match" className="m-4" />}
              <div className="px-4 pb-4">
                <PaginationBar page={receiptPage} totalItems={receipts.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <FilterBar
              search={df.q}
              onSearch={(q) => {
                setDuePage(1);
                setDf((f) => ({ ...f, q }));
              }}
              placeholder="Search student name, roll no or phone"
              values={df}
              onChange={(k, v) => {
                setDuePage(1);
                setDf((f) => ({ ...f, [k]: v }));
              }}
              onClear={() => setDf({ q: "", course: "", state: "", sort: "" })}
              resultLabel={`${dueRows.length} dues · ${formatINR(dueRows.reduce((s, r) => s + r.fee.due, 0))}`}
              selects={[
                { key: "course", label: "Course", options: courseOptions },
                { key: "state", label: "Status", options: [{ value: "unpaid", label: "Nothing paid" }, { value: "partial", label: "Partly paid" }] },
                {
                  key: "sort",
                  label: "Sort",
                  options: [
                    { value: "due_asc", label: "Smallest due" },
                    { value: "name", label: "Student A–Z" },
                    { value: "oldest_payment", label: "Longest since payment" },
                  ],
                },
              ]}
            />
            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3 text-right">Fee</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Due</th>
                    <th className="px-4 py-3">Last payment</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dueRows.slice((duesPage - 1) * PAGE_SIZE, duesPage * PAGE_SIZE).map((r) => (
                    <tr key={`${r.student._id}-${r.courseId}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <p className="font-bold">{r.student.name}</p>
                        <p className="font-mono text-xs text-slate-500">
                          {r.student.rollNo} · {r.student.phone}
                        </p>
                      </td>
                      <td className="max-w-[220px] px-4 py-3 text-xs">
                        <p className="truncate">{courseTitle(r.courseId)}</p>
                        <Badge variant={r.fee.status === "unpaid" ? "warning" : "secondary"} className="mt-1 text-[10px]">
                          {r.fee.status === "unpaid" ? "Nothing paid" : "Partly paid"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-xs">{formatINR(r.fee.netFee)}</td>
                      <td className="px-4 py-3 text-right text-xs text-emerald-600">{formatINR(r.fee.paid)}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-rose-500">{formatINR(r.fee.due)}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{r.last ? formatDate(r.last.paidAt) : "—"}</td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" onClick={() => openCollect(r.student._id, r.courseId)}>
                          <CreditCard className="h-3.5 w-3.5" /> Collect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {dueRows.length === 0 && <EmptyState title="No pending dues match" className="m-4" />}
              <div className="px-4 pb-4">
                <PaginationBar page={duesPage} totalItems={dueRows.length} pageSize={PAGE_SIZE} onPageChange={setDuePage} />
              </div>
            </div>
          </div>
        )}
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record centre payment</DialogTitle>
            <DialogDescription>Full or part payment collected at the FETA centre.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecord} className="space-y-3">
            <div>
              <label htmlFor="fee-student" className="text-xs font-semibold">Student</label>
              <Select id="fee-student" value={form.studentId} onChange={(e) => openCollect(e.target.value)}>
                {students.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.rollNo})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="fee-course" className="text-xs font-semibold">Course</label>
              <Select
                id="fee-course"
                required
                value={form.courseId}
                onChange={(e) => {
                  const due = formCourses.find((c) => c.id === e.target.value)?.fee.due ?? 0;
                  setForm({ ...form, courseId: e.target.value, amount: due });
                }}
              >
                {formCourses.length === 0 && <option value="">This student has no courses</option>}
                {formCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {courseTitle(c.id)} — due {formatINR(c.fee.due)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="fee-amount" className="text-xs font-semibold">Amount (₹) · max {formatINR(formDue)}</label>
                <Input
                  id="fee-amount"
                  type="number"
                  required
                  min={1}
                  max={formDue || undefined}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                />
              </div>
              <div>
                <label htmlFor="fee-mode" className="text-xs font-semibold">Mode</label>
                <Select id="fee-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as PaymentMode })}>
                  {CENTRE_MODES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label htmlFor="fee-ref" className="text-xs font-semibold">Reference / Transaction ID</label>
              <Input id="fee-ref" placeholder="Optional for cash" value={form.referenceId} onChange={(e) => setForm({ ...form, referenceId: e.target.value })} />
            </div>
            <div>
              <label htmlFor="fee-note" className="text-xs font-semibold">Note</label>
              <Input id="fee-note" placeholder="e.g. 2nd installment" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={formDue <= 0}>
              Save &amp; Generate Receipt
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <FeeReceiptModal
        open={!!receiptPayment}
        onOpenChange={(v) => !v && setReceiptPayment(null)}
        payment={receiptPayment}
        student={students.find((s) => s._id === receiptPayment?.studentId)}
      />

      <ConfirmDialog
        open={!!deleteFeeTarget}
        onOpenChange={(v) => !v && setDeleteFeeTarget(null)}
        title={`Delete Receipt ${deleteFeeTarget?.receiptNo}?`}
        description="This will remove the payment record from the ledger."
        confirmLabel="Delete Receipt"
        destructive
        onConfirm={() => {
          if (deleteFeeTarget) {
            deleteFeePayment(deleteFeeTarget._id);
            toast.success("Receipt deleted");
          }
        }}
      />

      <ConfirmDialog
        open={confirmFeeOpen}
        onOpenChange={setConfirmFeeOpen}
        title="Confirm fee collection?"
        description={`Record ${formatINR(Number(form.amount) || 0)} by ${form.mode} for ${studentName(form.studentId)} — ${courseTitle(form.courseId)}.`}
        confirmLabel="Record & Generate Receipt"
        onConfirm={executeRecordFee}
      />
    </AppShell>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-bold uppercase text-slate-400">{label}</p>
      <p className={cn("mt-1 text-2xl font-extrabold", tone)}>{value}</p>
    </div>
  );
}
