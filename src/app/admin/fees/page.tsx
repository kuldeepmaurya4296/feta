"use client";

import { useState } from "react";
import { CreditCard, Download, Plus, Receipt, Search, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { FeeReceiptModal } from "@/components/shared/FeeReceiptModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { useDebounce } from "@/hooks/useDebounce";
import { validateNumberRange } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { FeePayment, PaymentMode } from "@/data";
import { downloadCsv, formatDate, formatINR } from "@/lib/utils";
import { toast } from "sonner";

export default function AdminFeesPage() {
  const { students, fees, addFeePayment, deleteFeePayment, getStudentPaidAmount } = useLMS();
  const [tab, setTab] = useState<"receipts" | "dues">("receipts");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmFeeOpen, setConfirmFeeOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<FeePayment | null>(null);
  const [deleteFeeTarget, setDeleteFeeTarget] = useState<FeePayment | null>(null);
  const [page, setPage] = useState(1);
  const debouncedQuery = useDebounce(query, 200);

  const [form, setForm] = useState({
    studentId: students[0]?._id || "stu_01",
    amount: 4500,
    mode: "UPI" as PaymentMode,
    referenceId: "",
    note: "Installment Payment",
  });

  const totalCollected = fees.reduce((sum, f) => sum + f.amount, 0);
  const dueRows = students
    .map((s) => {
      const paid = getStudentPaidAmount(s._id);
      const due = Math.max(0, s.totalFee - paid);
      return { student: s, paid, due };
    })
    .filter((r) => r.due > 0);
  const totalDue = dueRows.reduce((sum, r) => sum + r.due, 0);

  const filteredFees = fees.filter((f) => {
    const st = students.find((s) => s._id === f.studentId);
    const q = debouncedQuery.toLowerCase();
    return (
      f.receiptNo.toLowerCase().includes(q) ||
      (st?.name || "").toLowerCase().includes(q) ||
      f.mode.toLowerCase().includes(q)
    );
  });
  const pageSize = 10;
  const paginatedFees = filteredFees.slice((page - 1) * pageSize, page * pageSize);

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const amtErr = validateNumberRange(Number(form.amount), 1, 500000, "Fee amount");
    if (amtErr) {
      toast.error(amtErr);
      return;
    }
    setConfirmFeeOpen(true);
  };

  const executeRecordFee = () => {
    const created = addFeePayment({
      ...form,
      amount: Number(form.amount),
    });
    setConfirmFeeOpen(false);
    setModalOpen(false);
    setReceiptPayment(created);
    toast.success(`Payment recorded! Receipt ${created.receiptNo} generated.`);
  };

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Fees & Receipts Ledger
            </h1>
            <p className="text-sm text-slate-500">
              Track collected fees, offline pay-later dues, and print official FETA receipts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "feta-fee-receipts.csv",
                  ["Receipt No", "Student", "Date", "Mode", "Amount", "Note"],
                  fees.map((f) => [
                    f.receiptNo,
                    students.find((s) => s._id === f.studentId)?.name || "",
                    f.paidAt,
                    f.mode,
                    f.amount,
                    f.note,
                  ])
                )
              }
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Record Payment
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase text-slate-400">Total Collected</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600">
              {formatINR(totalCollected)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase text-slate-400">Pending Dues</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-500">
              {formatINR(totalDue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase text-slate-400">Students With Dues</p>
            <p className="mt-1 text-2xl font-extrabold">{dueRows.length}</p>
          </div>
        </div>

        {/* Tabs & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setTab("receipts")}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
                tab === "receipts"
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              All Receipts ({fees.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("dues")}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
                tab === "dues"
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Pending Dues ({dueRows.length})
            </button>
          </div>

          {tab === "receipts" && (
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search receipt or student..."
                className="pl-9 h-9 text-xs"
              />
            </div>
          )}
        </div>

        {tab === "receipts" ? (
          <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3.5">Receipt No</th>
                  <th className="px-4 py-3.5">Student</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Mode</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedFees.map((f) => {
                  const st = students.find((s) => s._id === f.studentId);
                  return (
                    <tr key={f._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-teal-600">
                        {f.receiptNo}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold">{st?.name || "Student"}</p>
                        <p className="text-xs text-slate-500">{f.note}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">{formatDate(f.paidAt)}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant="secondary">{f.mode}</Badge>
                      </td>
                      <td className="px-4 py-3.5 font-extrabold text-emerald-600">
                        {formatINR(f.amount)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setReceiptPayment(f)}
                          >
                            <Receipt className="h-3.5 w-3.5" /> View Receipt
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
            <div className="px-4 pb-4">
              <PaginationBar
                page={page}
                totalItems={filteredFees.length}
                pageSize={pageSize}
                onPageChange={setPage}
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dueRows.map(({ student, paid, due }) => (
              <div
                key={student._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold">{student.name}</p>
                    <p className="font-mono text-xs text-slate-500">{student.rollNo}</p>
                  </div>
                  <Badge variant={paid === 0 ? "warning" : "destructive"}>
                    {paid === 0 ? "₹0 Paid (Pay Later)" : "Partial"}
                  </Badge>
                </div>
                <div className="flex justify-between text-xs border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-slate-500">Paid: {formatINR(paid)}</span>
                  <span className="font-extrabold text-rose-500">
                    Due: {formatINR(due)}
                  </span>
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setForm({
                      studentId: student._id,
                      amount: due,
                      mode: "UPI",
                      referenceId: "",
                      note: paid === 0 ? "Course Fee (Batch Start)" : "Final Balance",
                    });
                    setModalOpen(true);
                  }}
                >
                  <CreditCard className="h-3.5 w-3.5" /> Collect {formatINR(due)}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Fee Payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRecord} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Student</label>
              <Select
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              >
                {students.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.rollNo})
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Amount (₹)</label>
                <Input
                  type="number"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Mode</label>
                <Select
                  value={form.mode}
                  onChange={(e) =>
                    setForm({ ...form, mode: e.target.value as PaymentMode })
                  }
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Card">Card</option>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Reference / Transaction ID</label>
              <Input
                placeholder="UPI-..."
                value={form.referenceId}
                onChange={(e) => setForm({ ...form, referenceId: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Note</label>
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </div>
            <Button type="submit" size="lg" className="w-full">
              Save & Generate Receipt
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
        title="Confirm Fee Collection?"
        description={`Record ${formatINR(Number(form.amount) || 0)} via ${form.mode} for ${students.find((s) => s._id === form.studentId)?.name || "student"}.`}
        confirmLabel="Record & Generate Receipt"
        onConfirm={executeRecordFee}
      />
    </AppShell>
  );
}
