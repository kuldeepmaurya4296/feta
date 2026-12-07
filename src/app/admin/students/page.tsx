"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Eye, Plus, Search, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { downloadCsv, formatINR } from "@/lib/utils";
import { PaymentMode } from "@/data";

export default function AdminStudentsPage() {
  const {
    students,
    batches,
    registerStudent,
    getStudentPaidAmount,
    getStudentAttendanceRate,
  } = useLMS();

  const [query, setQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [regOpen, setRegOpen] = useState(false);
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
    city: "Bhopal",
    education: "",
    batchId: batches[0]?._id || "batch_feta_01",
    totalFee: 12500,
    initialPayment: 0,
    paymentMode: "UPI" as PaymentMode,
  });

  const filtered = students.filter((s) => {
    const matchBatch = batchFilter === "all" || s.batchId === batchFilter;
    const matchQ =
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.rollNo.toLowerCase().includes(query.toLowerCase()) ||
      s.phone.includes(query);
    return matchBatch && matchQ;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.phone) return;
    const { student, receiptNo } = registerStudent({
      ...form,
      totalFee: Number(form.totalFee),
      initialPayment: Number(form.initialPayment),
    });
    setRegOpen(false);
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
      city: "Bhopal",
      education: "",
      batchId: batches[0]?._id || "batch_feta_01",
      totalFee: 12500,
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
                    getStudentAttendanceRate(s._id),
                    getStudentPaidAmount(s._id),
                    s.totalFee,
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

        <div className="table-wrapper rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
              {filtered.map((s) => {
                const paid = getStudentPaidAmount(s._id);
                const pending = Math.max(0, s.totalFee - paid);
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
                      <Badge variant={att >= 75 ? "success" : "warning"}>
                        {att}%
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
                      <Link href={`/admin/students/${s._id}`}>
                        <Button size="sm" variant="outline">
                          <Eye className="h-3.5 w-3.5" /> 360° Profile
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
                <label className="text-xs font-semibold">Education / Background</label>
                <Input
                  value={form.education}
                  onChange={(e) => setForm({ ...form, education: e.target.value })}
                  placeholder="e.g. BBA / Graduate"
                />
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
    </AppShell>
  );
}
