"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BellRing, CreditCard, Download, MessageCircle, Pencil, Plus, Receipt, Trash2, Undo2 } from "lucide-react";
import { FeeReceiptModal, PAYMENT_CATEGORY_LABEL } from "@/components/shared/FeeReceiptModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { CENTRE_PAYMENT_MODES, FeePayment, PaymentMode, paymentCategory, paymentChannel, paymentStatus } from "@/data";
import { cn, downloadCsv, formatDate, formatINR } from "@/lib/utils";
import { can } from "@/lib/permissions";
import { toast } from "sonner";

type FeeStatus = NonNullable<FeePayment["status"]>;
const STATUS_VARIANT = { success: "success", pending: "warning", failed: "destructive" } as const;
const STATUS_LABEL = { success: "Paid", pending: "Pending", failed: "Failed" } as const;
const PAGE_SIZE = 10;

/** Days between an ISO date and now (module-level so render stays pure). */
const daysAgo = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
const AGE_BUCKETS = [
  { value: "0_30", label: "0–30 days", test: (d: number) => d <= 30 },
  { value: "31_60", label: "31–60 days", test: (d: number) => d > 30 && d <= 60 },
  { value: "60_plus", label: "60+ days", test: (d: number) => d > 60 },
];

/** Fills the academy's WhatsApp reminder template (Website CMS → Academy). */
const fillReminder = (template: string, v: { name: string; course: string; due: number; academy: string }) =>
  template
    .replaceAll("{name}", v.name)
    .replaceAll("{course}", v.course)
    .replaceAll("{amount}", formatINR(v.due))
    .replaceAll("{academy}", v.academy);
const waLink = (phone: string, text: string) =>
  `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;

function AdminFeesContent() {
  const {
    activeFaculty,
    students,
    courses,
    batches,
    fees,
    enrollments,
    feeReminders,
    getStudentCourseIds,
    getCourseFeeSummary,
    academy,
    getStudentBatch,
    getStudentBatchIds,
    currentUser,
    refunds,
    refundableAmount,
  } = useLMS();
  const { payments } = useServices();
  const canEditFees = can(currentUser?.role, "fees.edit");
  const canRefund = can(currentUser?.role, "fees.refund");
  const refundedOn = (paymentId: string) => refunds.filter((r) => r.paymentId === paymentId).reduce((s, r) => s + r.amount, 0);
  const [refundFor, setRefundFor] = useState<FeePayment | null>(null);
  const [refundForm, setRefundForm] = useState({ amount: 0, mode: "UPI" as PaymentMode, reason: "", referenceId: "" });
  const [refundError, setRefundError] = useState("");
  const openRefund = (f: FeePayment) => {
    setRefundFor(f);
    setRefundError("");
    setRefundForm({ amount: refundableAmount(f._id), mode: f.mode, reason: "", referenceId: "" });
  };
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<"receipts" | "dues">("receipts");
  const [selected, setSelected] = useState<string[]>([]);
  const handledCollectRef = useRef("");
  const [rf, setRf] = useState<Record<string, string>>({ q: "", course: "", mode: "", channel: "", status: "", sort: "" });
  const [df, setDf] = useState<Record<string, string>>({ q: "", course: "", batch: "", age: "", state: "", sort: "" });
  const [page, setPage] = useState(1);
  const [duePage, setDuePage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmFeeOpen, setConfirmFeeOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<FeePayment | null>(null);
  const [deleteFeeTarget, setDeleteFeeTarget] = useState<FeePayment | null>(null);
  const [editFee, setEditFee] = useState<FeePayment | null>(null);
  const [editForm, setEditForm] = useState({
    amount: 0,
    mode: "Cash" as PaymentMode,
    referenceId: "",
    note: "",
    paidAt: "",
    status: "success" as FeeStatus,
  });
  const openEditFee = (f: FeePayment) => {
    setEditFee(f);
    setEditForm({
      amount: f.amount,
      mode: f.mode,
      referenceId: f.referenceId,
      note: f.note,
      paidAt: f.paidAt.slice(0, 10),
      status: paymentStatus(f),
    });
  };
  const saveEditFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFee) return;
    const amount = Number(editForm.amount);
    if (!(amount > 0)) return toast.error("Amount must be more than ₹0.");
    if (!editForm.paidAt) return toast.error("Choose the payment date.");
    if (editForm.status === "success" && editFee.courseId) {
      // Room left on this course once this receipt itself is taken out.
      const fee = getCourseFeeSummary(editFee.studentId, editFee.courseId);
      const max = fee.netFee - (fee.paid - (paymentStatus(editFee) === "success" ? editFee.amount : 0));
      if (amount > max) return toast.error(`Amount can't be more than ${formatINR(Math.max(0, max))} for this course.`);
    }
    // Keep the original time when the day has not changed.
    const paidAt = editForm.paidAt === editFee.paidAt.slice(0, 10) ? editFee.paidAt : editForm.paidAt;
    const next = { ...editForm, paidAt, amount, referenceId: editForm.referenceId.trim(), note: editForm.note.trim() };
    // Only what changed is sent: online receipts accept a new note but not new money details.
    const before = { ...editForm, amount: editFee.amount, mode: editFee.mode, referenceId: editFee.referenceId, note: editFee.note, paidAt: editFee.paidAt, status: paymentStatus(editFee) };
    const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => before[k as keyof typeof before] !== v)) as Partial<typeof next>;
    if (Object.keys(patch).length === 0) return setEditFee(null);
    const res = await payments.updatePayment(editFee._id, patch);
    if (!res.ok) return toast.error(res.error.message);
    toast.success(`Receipt ${editFee.receiptNo} updated`);
    setEditFee(null);
  };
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
      const enrolledAt =
        enrollments.find((e) => e.studentId === s._id && e.courseId === courseId)?.enrolledAt ?? s.joinedAt;
      // Aging counts from the last payment, or from enrolment when nothing is paid.
      const age = daysAgo(last?.paidAt ?? enrolledAt);
      const reminded = feeReminders.find((r) => r.studentId === s._id && r.courseId === courseId);
      return { key: `${s._id}-${courseId}`, student: s, courseId, fee, last, age, reminded };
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
    .filter((r) => !df.batch || getStudentBatchIds(r.student._id).includes(df.batch))
    .filter((r) => !df.age || AGE_BUCKETS.find((b) => b.value === df.age)?.test(r.age))
    .filter((r) => !dq || `${r.student.name} ${r.student.rollNo} ${r.student.phone}`.toLowerCase().includes(dq))
    .sort((a, b) => {
      if (df.sort === "due_asc") return a.fee.due - b.fee.due;
      if (df.sort === "name") return a.student.name.localeCompare(b.student.name);
      if (df.sort === "oldest_payment") return b.age - a.age;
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

  // Opened from "Collect first payment" after admission: /admin/fees?collect=<student>&course=<course>
  const collectParam = searchParams.get("collect") ?? "";
  const collectCourseParam = searchParams.get("course") ?? undefined;
  useEffect(() => {
    if (
      !activeFaculty &&
      collectParam &&
      collectParam !== handledCollectRef.current &&
      students.some((s) => s._id === collectParam)
    ) {
      handledCollectRef.current = collectParam;
      queueMicrotask(() => openCollect(collectParam, collectCourseParam));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFaculty, collectParam, collectCourseParam, students]);

  const reminderText = (name: string, course: string, due: number) =>
    fillReminder(academy.feeReminderTemplate, { name, course, due, academy: academy.name });
  const remind = async (r: (typeof dueRows)[number]) => {
    const text = reminderText(r.student.name, courseTitle(r.courseId), r.fee.due);
    window.open(waLink(r.student.phone, text), "_blank", "noopener,noreferrer");
    const res = await payments.logFeeReminder({ studentId: r.student._id, courseId: r.courseId, amount: r.fee.due });
    if (res.ok) toast.success(`Reminder logged for ${r.student.name}`);
    else toast.error(res.error.message);
  };
  const selectedRows = dueRows.filter((r) => selected.includes(r.key));
  const remindSelected = async () => {
    const text = selectedRows
      .map((r) => `${r.student.name} (${r.student.phone}): ${reminderText(r.student.name, courseTitle(r.courseId), r.fee.due)}`)
      .join("\n\n");
    const logged = await Promise.all(selectedRows.map((r) => payments.logFeeReminder({ studentId: r.student._id, courseId: r.courseId, amount: r.fee.due })));
    const failed = logged.find((x) => !x.ok);
    if (failed && !failed.ok) toast.error(failed.error.message);
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${selectedRows.length} reminders logged · messages copied for WhatsApp`);
    } catch {
      toast.success(`${selectedRows.length} reminders logged`);
    }
    setSelected([]);
  };
  const dueCsv = (rows: typeof dueRows, name: string) =>
    downloadCsv(
      name,
      ["Student", "Roll No", "Phone", "Batch", "Course", "Fee", "Paid", "Due", "Days since payment", "Last payment", "Last reminder"],
      rows.map((r) => [
        r.student.name,
        r.student.rollNo,
        r.student.phone,
        getStudentBatch(r.student._id, r.courseId)?.code ?? "",
        courseTitle(r.courseId),
        r.fee.netFee,
        r.fee.paid,
        r.fee.due,
        r.age,
        r.last?.paidAt.slice(0, 10) ?? "",
        r.reminded?.sentAt.slice(0, 10) ?? "",
      ])
    );

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.courseId) return toast.error("Choose the course this payment is for.");
    if (formDue <= 0) return toast.error("Nothing is due for this course.");
    if (!(amount >= 1 && amount <= formDue)) return toast.error(`Amount must be between ₹1 and ${formatINR(formDue)}.`);
    setConfirmFeeOpen(true);
  };

  const executeRecordFee = async () => {
    const amount = Number(form.amount);
    const fee = getCourseFeeSummary(form.studentId, form.courseId);
    const res = await payments.collectAtCentre({
      studentId: form.studentId,
      courseId: form.courseId,
      amount,
      mode: form.mode,
      referenceId: form.referenceId || `${form.mode.toUpperCase().replace(/\s+/g, "")}-CENTRE`,
      note: form.note || (amount === fee.due ? "Final balance at centre" : "Part payment at centre"),
    });
    setConfirmFeeOpen(false);
    if (!res.ok) return toast.error(res.error.message);
    const created = res.data;
    setModalOpen(false);
    setReceiptPayment(created);
    toast.success(`Payment recorded! Receipt ${created.receiptNo} generated.`);
  };

  const courseOptions = courses.map((c) => ({ value: c._id, label: c.title }));

  if (activeFaculty) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Fees & receipts are managed by FETA Admin"
        description="Switch to FETA Admin in the top bar to view or collect course fees and manage receipts."
        action={
          <Link href="/admin" className={buttonVariants({ size: "sm", variant: "outline" })}>
            Back to Dashboard
          </Link>
        }
      />
    );
  }

  return (
    <>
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
                  : dueCsv(dueRows, "feta-pending-dues.csv")
              }
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button onClick={() => openCollect(dueRowsAll[0]?.student._id ?? students[0]?._id ?? "")}>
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
                { key: "mode", label: "Mode", options: CENTRE_PAYMENT_MODES.map((m) => ({ value: m, label: m })) },
                { key: "channel", label: "Paid via", options: [{ value: "online", label: "Online" }, { value: "centre", label: "Centre" }] },
                { key: "status", label: "Status", options: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })) },
                { key: "sort", label: "Sort", options: [{ value: "oldest", label: "Oldest first" }, { value: "amount_desc", label: "Highest amount" }] },
              ]}
            />
            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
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
                          {refundedOn(f._id) > 0 && (
                            <span className="block text-[10px] font-semibold text-slate-500">{formatINR(refundedOn(f._id))} refunded</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button size="sm" variant="outline" onClick={() => setReceiptPayment(f)}>
                              <Receipt className="h-3.5 w-3.5" /> View
                            </Button>
                            {canRefund && st === "success" && refundableAmount(f._id) > 0 && (
                              <Button size="sm" variant="ghost" onClick={() => openRefund(f)} aria-label={`Refund ${f.receiptNo}`} title="Record a refund">
                                <Undo2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canEditFees && (
                              <>
                                <Button size="sm" variant="ghost" onClick={() => openEditFee(f)} aria-label={`Edit ${f.receiptNo}`}>
                                  <Pencil className="h-3.5 w-3.5" />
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
                              </>
                            )}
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
              onClear={() => setDf({ q: "", course: "", batch: "", age: "", state: "", sort: "" })}
              resultLabel={`${dueRows.length} dues · ${formatINR(dueRows.reduce((s, r) => s + r.fee.due, 0))}`}
              selects={[
                { key: "course", label: "Course", options: courseOptions },
                { key: "batch", label: "Batch", options: batches.map((b) => ({ value: b._id, label: b.code })) },
                { key: "age", label: "Overdue", options: AGE_BUCKETS.map(({ value, label }) => ({ value, label })) },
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
            {selectedRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs dark:border-teal-900 dark:bg-teal-950/40">
                <span className="font-semibold">{selectedRows.length} selected</span>
                <Button size="sm" variant="outline" onClick={() => dueCsv(selectedRows, "feta-selected-dues.csv")}>
                  <Download className="h-3.5 w-3.5" /> Export selected
                </Button>
                <Button size="sm" variant="outline" onClick={remindSelected}>
                  <BellRing className="h-3.5 w-3.5" /> Remind selected
                </Button>
                <button type="button" onClick={() => setSelected([])} className="font-semibold text-teal-700 hover:underline cursor-pointer">
                  Clear
                </button>
              </div>
            )}
            <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all dues on this page"
                        className="h-4 w-4 accent-teal-600"
                        checked={
                          dueRows.slice((duesPage - 1) * PAGE_SIZE, duesPage * PAGE_SIZE).length > 0 &&
                          dueRows
                            .slice((duesPage - 1) * PAGE_SIZE, duesPage * PAGE_SIZE)
                            .every((r) => selected.includes(r.key))
                        }
                        onChange={(e) => {
                          const keys = dueRows.slice((duesPage - 1) * PAGE_SIZE, duesPage * PAGE_SIZE).map((r) => r.key);
                          setSelected((sel) =>
                            e.target.checked ? [...new Set([...sel, ...keys])] : sel.filter((k) => !keys.includes(k))
                          );
                        }}
                      />
                    </th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3 text-right">Fee</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Due</th>
                    <th className="px-4 py-3">Overdue</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dueRows.slice((duesPage - 1) * PAGE_SIZE, duesPage * PAGE_SIZE).map((r) => (
                    <tr key={r.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.student.name}`}
                          className="h-4 w-4 accent-teal-600"
                          checked={selected.includes(r.key)}
                          onChange={(e) =>
                            setSelected((sel) => (e.target.checked ? [...sel, r.key] : sel.filter((k) => k !== r.key)))
                          }
                        />
                      </td>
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
                      <td className="px-4 py-3 text-xs">
                        <Badge variant={r.age > 60 ? "destructive" : r.age > 30 ? "warning" : "secondary"}>{r.age} days</Badge>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {r.last ? `Paid ${formatDate(r.last.paidAt)}` : "No payment yet"}
                        </p>
                        {r.reminded && (
                          <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                            Reminded {formatDate(r.reminded.sentAt)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="outline" onClick={() => remind(r)} aria-label={`Remind ${r.student.name} on WhatsApp`}>
                            <MessageCircle className="h-3.5 w-3.5" /> Remind
                          </Button>
                          <Button size="sm" onClick={() => openCollect(r.student._id, r.courseId)}>
                            <CreditCard className="h-3.5 w-3.5" /> Collect
                          </Button>
                        </div>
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
                  {CENTRE_PAYMENT_MODES.map((m) => (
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

      <Dialog open={!!refundFor} onOpenChange={(v) => !v && setRefundFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Refund on {refundFor?.receiptNo}</DialogTitle>
            <DialogDescription>
              {refundFor ? `${studentName(refundFor.studentId)} paid ${formatINR(refundFor.amount)}. Up to ${formatINR(refundableAmount(refundFor._id))} can be refunded.` : ""}{" "}
              The refund is saved as its own record; the original receipt stays.
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!refundFor) return;
              const res = await payments.recordRefund({ paymentId: refundFor._id, ...refundForm, amount: Number(refundForm.amount) });
              if (!res.ok) return setRefundError(res.error.message);
              toast.success(`Refund ${res.data.refundNo} recorded`);
              setRefundFor(null);
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="refund-amount" className="text-xs font-semibold">Amount (₹)</label>
                <Input
                  id="refund-amount"
                  type="number"
                  min={1}
                  value={refundForm.amount}
                  onChange={(e) => setRefundForm({ ...refundForm, amount: Number(e.target.value) })}
                />
              </div>
              <div>
                <label htmlFor="refund-mode" className="text-xs font-semibold">Paid back by</label>
                <Select id="refund-mode" value={refundForm.mode} onChange={(e) => setRefundForm({ ...refundForm, mode: e.target.value as PaymentMode })}>
                  {CENTRE_PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label htmlFor="refund-reason" className="text-xs font-semibold">Reason</label>
              <Input
                id="refund-reason"
                placeholder="e.g. Left before the batch started"
                value={refundForm.reason}
                onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="refund-ref" className="text-xs font-semibold">Transaction ID (optional)</label>
              <Input id="refund-ref" value={refundForm.referenceId} onChange={(e) => setRefundForm({ ...refundForm, referenceId: e.target.value })} />
            </div>
            {refundError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {refundError}
              </p>
            )}
            <Button type="submit" className="w-full">
              Record refund
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editFee} onOpenChange={(v) => !v && setEditFee(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit receipt {editFee?.receiptNo}</DialogTitle>
            <DialogDescription>
              Fix a wrong amount, mode or status. Only successful payments count as paid. To give money back, use Refund instead.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEditFee} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Amount (₹)</label>
                <Input aria-label="Amount (₹)"
                  type="number"
                  min={1}
                  value={editForm.amount}
                  onChange={(e) => setEditForm({ ...editForm, amount: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Status</label>
                <Select aria-label="Status"
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value as FeeStatus })}
                >
                  {(Object.keys(STATUS_LABEL) as FeeStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {STATUS_LABEL[k]}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Mode</label>
                <Select aria-label="Mode"
                  value={editForm.mode}
                  onChange={(e) => setEditForm({ ...editForm, mode: e.target.value as PaymentMode })}
                >
                  {CENTRE_PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Paid on</label>
                <Input aria-label="Paid on" type="date" value={editForm.paidAt} onChange={(e) => setEditForm({ ...editForm, paidAt: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Reference / transaction ID</label>
              <Input aria-label="Reference / transaction ID" value={editForm.referenceId} onChange={(e) => setEditForm({ ...editForm, referenceId: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold">Note</label>
              <Input aria-label="Note" value={editForm.note} onChange={(e) => setEditForm({ ...editForm, note: e.target.value })} />
            </div>
            <Button type="submit" className="w-full">
              Save changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteFeeTarget}
        onOpenChange={(v) => !v && setDeleteFeeTarget(null)}
        title={`Delete Receipt ${deleteFeeTarget?.receiptNo}?`}
        description="This will remove the payment record from the ledger."
        confirmLabel="Delete Receipt"
        destructive
        onConfirm={async () => {
          if (deleteFeeTarget) {
            const res = await payments.deletePayment(deleteFeeTarget._id);
            if (res.ok) toast.success("Receipt deleted");
            else toast.error(res.error.message);
          }
        }}
      />

      <ConfirmDialog
        open={confirmFeeOpen}
        onOpenChange={setConfirmFeeOpen}
        title="Confirm fee collection?"
        description={`Record ${formatINR(Number(form.amount) || 0)} by ${form.mode} for ${studentName(form.studentId)} — ${courseTitle(form.courseId)}.`}
        confirmLabel="Record & Generate Receipt"
        destructive={false}
        onConfirm={executeRecordFee}
      />
    </>
  );
}

export default function AdminFeesPage() {
  return (
    <>
      <Suspense fallback={null}>
        <AdminFeesContent />
      </Suspense>
    </>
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
