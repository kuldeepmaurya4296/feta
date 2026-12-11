"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Eye, Plus, Search, Trash2, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { useDebounce } from "@/hooks/useDebounce";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { downloadCsv, formatINR } from "@/lib/utils";
import { PaymentMode } from "@/data";
import { validateEmail, validateIndianPhone, validateRequired } from "@/lib/validation";
import { toast } from "sonner";

export default function AdminStudentsPage() {
  const {
    students,
    batches,
    courses,
    registerStudent,
    deleteStudent,
    getStudentFeeSummary,
    getStudentAttendanceRate,
  } = useLMS();

  const [query, setQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [regOpen, setRegOpen] = useState(false);
  const [confirmRegOpen, setConfirmRegOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ _id: string; name: string } | null>(
    null
  );
  const [celebration, setCelebration] = useState<{
    open: boolean;
    name: string;
    rollNo: string;
    receiptNo: string;
  }>({ open: false, name: "", rollNo: "", receiptNo: "" });

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    dob: "",
    gender: "Prefer not to say",
    city: "Bhopal",
    address: "",
    education: "",
    currentRole: "Student",
    guardianName: "",
    guardianPhone: "",
    careerGoal: "",
    courseId: courses[0]?._id || "course_03_expert",
    batchId: batches[0]?._id || "batch_feta_01",
    totalFee: courses[0]?.offerPrice || 14500,
    initialPayment: 0,
    paymentMode: "UPI" as PaymentMode,
  });

  const [page, setPage] = useState(1);
  const debouncedQuery = useDebounce(query, 200);

  const filtered = students.filter((s) => {
    const matchBatch = batchFilter === "all" || s.batchId === batchFilter;
    const q = debouncedQuery.toLowerCase();
    const matchQ =
      s.name.toLowerCase().includes(q) ||
      s.rollNo.toLowerCase().includes(q) ||
      s.phone.includes(debouncedQuery);
    return matchBatch && matchQ;
  });
  const pageSize = 10;
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateRequired(form.name, "Student name");
    const phoneErr = validateIndianPhone(form.phone);
    const emailErr = validateEmail(form.email, false);
    if (nameErr || phoneErr || emailErr) {
      toast.error(nameErr || phoneErr || emailErr || "Please fix form errors.");
      return;
    }
    const digits = form.phone.replace(/\D/g, "").slice(-10);
    const duplicate = students.find(
      (s) =>
        s.phone.replace(/\D/g, "").slice(-10) === digits ||
        (form.email.trim() && s.email.toLowerCase() === form.email.trim().toLowerCase())
    );
    if (duplicate) {
      toast.error(`Student already exists (${duplicate.rollNo} · ${duplicate.name}).`);
      return;
    }
    const batchObj = batches.find((b) => b._id === form.batchId);
    const enrolledInBatch = students.filter((s) => s.batchId === form.batchId).length;
    if (batchObj && enrolledInBatch >= batchObj.capacity) {
      toast.error(`${batchObj.name} is full (${batchObj.capacity}/${batchObj.capacity}).`);
      return;
    }
    setConfirmRegOpen(true);
  };

  const executeAdminRegister = () => {
    const { student, receiptNo } = registerStudent({
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      totalFee: Number(form.totalFee),
      initialPayment: Number(form.initialPayment),
      // Admitted at the centre: part payments are allowed here.
      channel: "centre",
    });
    setConfirmRegOpen(false);
    setRegOpen(false);
    toast.success(`Admitted ${student.name} (${student.rollNo})`);
    setCelebration({
      open: true,
      name: student.name,
      rollNo: student.rollNo,
      receiptNo: receiptNo || "None",
    });
    setForm({
      name: "",
      email: "",
      phone: "",
      dob: "",
      gender: "Prefer not to say",
      city: "Bhopal",
      address: "",
      education: "",
      currentRole: "Student",
      guardianName: "",
      guardianPhone: "",
      careerGoal: "",
      courseId: courses[0]?._id || "course_03_expert",
      batchId: batches[0]?._id || "batch_feta_01",
      totalFee: courses[0]?.offerPrice || 14500,
      initialPayment: 0,
      paymentMode: "UPI",
    });
  };

  return (
    <AppShell portal="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Students Directory
            </h1>
            <p className="text-sm text-slate-500">
              Complete student records, fee balances, attendance % & profiles.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "feta-students.csv",
                  ["Roll No", "Name", "Phone", "City", "Batch", "Attendance %", "Paid", "Total Fee", "Status"],
                  filtered.map((s) => [
                    s.rollNo,
                    s.name,
                    s.phone,
                    s.city,
                    batches.find((b) => b._id === s.batchId)?.code || "",
                    getStudentAttendanceRate(s._id) ?? "",
                    getStudentFeeSummary(s._id).paidFee,
                    getStudentFeeSummary(s._id).totalCourseFee,
                    s.status,
                  ])
                )
              }
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button onClick={() => setRegOpen(true)}>
              <UserPlus className="h-4 w-4" /> Register Student
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, roll no, or phone..."
              className="pl-9"
            />
          </div>
          <Select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="sm:w-64"
          >
            <option value="all">All Batches</option>
            {batches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-4 py-3.5">Student</th>
                <th className="px-4 py-3.5">Batch</th>
                <th className="px-4 py-3.5">Attendance</th>
                <th className="px-4 py-3.5">Fees (Paid / Total)</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.map((s) => {
                const { paidFee: paid, pendingDue: pending } = getStudentFeeSummary(s._id);
                const att = getStudentAttendanceRate(s._id);
                const batch = batches.find((b) => b._id === s.batchId);
                return (
                  <tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${s.avatarColor}`}
                        >
                          {s.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {s.name}
                          </p>
                          <p className="text-xs font-mono text-slate-500">
                            {s.rollNo} · {s.phone}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">
                      {batch?.code || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={att === null ? "secondary" : att >= 75 ? "success" : "warning"}>
                        {att === null ? "—" : `${att}%`}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-bold text-teal-600">{formatINR(paid)}</span>{" "}
                      / {formatINR(s.totalFee)}
                      {pending > 0 && (
                        <p className="text-[11px] text-rose-500 font-semibold">
                          Due: {formatINR(pending)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={s.status === "completed" ? "success" : "default"}>
                        {s.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link href={`/admin/students/${s._id}`}>
                          <Button size="sm" variant="outline">
                            <Eye className="h-3.5 w-3.5" /> 360° Profile
                          </Button>
                        </Link>
                        {students.length > 1 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-500 hover:text-rose-600"
                            onClick={() => setDeleteTarget({ _id: s._id, name: s.name })}
                            aria-label={`Remove ${s.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={page}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Registration Modal */}
      <Dialog open={regOpen} onOpenChange={setRegOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register New FETA Student</DialogTitle>
            <DialogDescription>
              Auto-generates Roll Number, assigns Batch & records initial fee payment.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Full Name *</label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Student Name"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Phone *</label>
                <Input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98..."
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Email</label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="student@example.com"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <Input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Course (Offline / Online)</label>
                <Select
                  value={form.courseId}
                  onChange={(e) => {
                    const c = courses.find((item) => item._id === e.target.value);
                    const fee = c?.offerPrice || 14500;
                    // Default to a batch that teaches this course.
                    const batch = batches.find((b) => (b.assignedCourseIds ?? []).includes(e.target.value));
                    setForm({
                      ...form,
                      courseId: e.target.value,
                      batchId: batch?._id ?? form.batchId,
                      totalFee: fee,
                      initialPayment: c?.deliveryMode === "online" ? fee : 0,
                    });
                  }}
                >
                  {courses.map((c) => (
                    <option key={c._id} value={c._id}>
                      [{c.deliveryMode.toUpperCase()}] {c.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Batch</label>
                <Select
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                >
                  {batches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Date of Birth</label>
                <Input
                  type="date"
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Gender</label>
                <Select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Current Status</label>
                <Select
                  value={form.currentRole}
                  onChange={(e) => setForm({ ...form, currentRole: e.target.value })}
                >
                  <option value="Student">Student</option>
                  <option value="Job Seeker">Job Seeker</option>
                  <option value="Working Professional">Working</option>
                  <option value="Business Owner">Business Owner</option>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Education</label>
                <Input
                  value={form.education}
                  onChange={(e) => setForm({ ...form, education: e.target.value })}
                  placeholder="e.g. BBA / Graduate"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Guardian Name</label>
                <Input
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                  placeholder="Parent / Guardian"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Guardian Phone</label>
                <Input
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  placeholder="+91 98..."
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Address</label>
                <Input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Street / Locality"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Career Goal</label>
                <Input
                  value={form.careerGoal}
                  onChange={(e) => setForm({ ...form, careerGoal: e.target.value })}
                  placeholder="e.g. Start eCommerce Store"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold">Total Fee (₹)</label>
                <Input
                  type="number"
                  value={form.totalFee}
                  onChange={(e) => setForm({ ...form, totalFee: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Paid Now (₹)</label>
                <Input
                  type="number"
                  value={form.initialPayment}
                  onChange={(e) =>
                    setForm({ ...form, initialPayment: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Mode</label>
                <Select
                  value={form.paymentMode}
                  onChange={(e) =>
                    setForm({ ...form, paymentMode: e.target.value as PaymentMode })
                  }
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Card">Card</option>
                </Select>
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full">
              <Plus className="h-4 w-4" /> Complete Registration
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <CelebrationModal
        open={celebration.open}
        onOpenChange={(v) => setCelebration((c) => ({ ...c, open: v }))}
        title={`${celebration.name} Registered!`}
        subtitle="Student profile, batch enrollment & receipt have been created."
        badgeText="New Admission"
        details={[
          { label: "Roll No", value: celebration.rollNo },
          { label: "Receipt No", value: celebration.receiptNo },
        ]}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.name}?`}
        description="This will remove the student from the directory."
        confirmLabel="Remove Student"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            deleteStudent(deleteTarget._id);
            toast.success(`${deleteTarget.name} removed from directory.`);
          }
        }}
      />

      <ConfirmDialog
        open={confirmRegOpen}
        onOpenChange={setConfirmRegOpen}
        title="Confirm New Student Admission?"
        description={`Admit ${form.name} with total fee ${formatINR(Number(form.totalFee) || 0)} and initial payment ${formatINR(Number(form.initialPayment) || 0)}.`}
        confirmLabel="Admit Student"
        onConfirm={executeAdminRegister}
      />
    </AppShell>
  );
}
