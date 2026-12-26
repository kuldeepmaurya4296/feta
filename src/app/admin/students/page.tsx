"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Eye, Search, Trash2, UserPlus } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { Avatar } from "@/components/shared/Avatar";
import { AddStudentForm } from "@/components/admin/AddStudentForm";
import { useDebounce } from "@/hooks/useDebounce";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { can } from "@/lib/permissions";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { downloadCsv, formatINR } from "@/lib/utils";

export default function AdminStudentsPage() {
  const {
    students: allStudents,
    batches: allBatches,
    activeFaculty, currentUser,
    getStudentFeeSummary,
    getStudentAttendanceRate,
    getStudentRiskFlags,
    academy,
    getStudentBatch,
    getStudentBatchIds,
  } = useLMS();
  const { people } = useServices();
  const { perform } = usePerform();
  const attNeed = academy.certificateAttendancePercent;

  // Faculty view: students of this trainer's batches only; admission stays with FETA Admin.
  const canEdit = can(currentUser?.role, "students.register");
  const canDelete = can(currentUser?.role, "students.delete");
  const batches = activeFaculty
    ? allBatches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : allBatches;
  const batchIds = new Set(batches.map((b) => b._id));
  const students = activeFaculty ? allStudents.filter((s) => getStudentBatchIds(s._id).some((id) => batchIds.has(id))) : allStudents;

  const [query, setQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [flagFilter, setFlagFilter] = useState("all");
  const [regOpen, setRegOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ _id: string; name: string } | null>(null);
  const [page, setPage] = useState(1);
  const debouncedQuery = useDebounce(query, 200);

  const filtered = students.filter((s) => {
    const matchBatch = batchFilter === "all" || getStudentBatchIds(s._id).includes(batchFilter);
    const q = debouncedQuery.trim().toLowerCase();
    const matchQ =
      s.name.toLowerCase().includes(q) ||
      s.rollNo.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.phone.replace(/\s/g, "").includes(q.replace(/\s/g, ""));
    const flags = getStudentRiskFlags(s._id);
    const matchFlag =
      flagFilter === "all" || (flagFilter === "any" ? flags.length > 0 : flags.some((f) => f.key === flagFilter));
    return matchBatch && matchQ && matchFlag;
  });
  const pageSize = 10;
  // Deleting the last row of the last page must not leave an empty page.
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Students Directory</h1>
            <p className="text-sm text-slate-500">
              {activeFaculty
                ? "Students in your batches."
                : "Complete student records, fee balances, attendance % & profiles."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "feta-students.csv",
                  ["Roll No", "Name", "Phone", "City", "Batch", "Attendance %", "Paid", "Total Fee", "Flags", "Status"],
                  filtered.map((s) => {
                    const fee = getStudentFeeSummary(s._id);
                    return [
                      s.rollNo,
                      s.name,
                      s.phone,
                      s.city,
                      getStudentBatchIds(s._id).map((id) => allBatches.find((b) => b._id === id)?.code).filter(Boolean).join(" / "),
                      getStudentAttendanceRate(s._id) ?? "",
                      fee.paidFee,
                      fee.totalCourseFee,
                      getStudentRiskFlags(s._id)
                        .map((f) => f.label)
                        .join(" | "),
                      s.status,
                    ];
                  })
                )
              }
            >
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            {canEdit && (
              <Button onClick={() => setRegOpen(true)}>
                <UserPlus className="h-4 w-4" /> Add student
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, roll no, or phone..."
              aria-label="Search students"
              className="pl-9"
            />
          </div>
          <Select
            value={batchFilter}
            onChange={(e) => {
              setBatchFilter(e.target.value);
              setPage(1);
            }}
            className="sm:w-56"
            aria-label="Batch"
          >
            <option value="all">All batches</option>
            {batches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </Select>
          <Select
            value={flagFilter}
            onChange={(e) => {
              setFlagFilter(e.target.value);
              setPage(1);
            }}
            className="sm:w-52"
            aria-label="Needs attention"
          >
            <option value="all">All students</option>
            <option value="any">Needs attention (any flag)</option>
            <option value="attendance">Low attendance</option>
            <option value="fees">Fee overdue</option>
            <option value="inactive">Inactive</option>
            <option value="practical">Practical needs changes</option>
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
                <th className="px-4 py-3.5">Flags</th>
                <th className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No students match these filters.
                  </td>
                </tr>
              )}
              {paginated.map((s) => {
                const { paidFee: paid, pendingDue: pending, totalCourseFee } = getStudentFeeSummary(s._id);
                const att = getStudentAttendanceRate(s._id);
                const batch = getStudentBatch(s._id);
                const flags = getStudentRiskFlags(s._id);
                return (
                  <tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.name} photoUrl={s.photoUrl} color={s.avatarColor} size="sm" />
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{s.name}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {s.rollNo} · {s.phone}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">{batch?.code || "—"}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant={att === null ? "secondary" : att >= attNeed ? "success" : "warning"}>
                        {att === null ? "—" : `${att}%`}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-bold text-teal-600">{formatINR(paid)}</span> / {formatINR(totalCourseFee)}
                      {pending > 0 && <p className="text-[11px] font-semibold text-rose-500">Due: {formatINR(pending)}</p>}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {flags.length === 0 ? (
                          <Badge variant={s.status === "completed" ? "success" : "secondary"}>{s.status}</Badge>
                        ) : (
                          flags.map((f) => (
                            <Badge key={f.key} variant={f.key === "fees" || f.key === "attendance" ? "destructive" : "warning"}>
                              {f.label}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/admin/students/${s._id}`}
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          <Eye className="h-3.5 w-3.5" /> 360° Profile
                        </Link>
                        {canDelete && allStudents.length > 1 && (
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
        <PaginationBar page={currentPage} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
      </div>

      <AddStudentForm open={regOpen} onOpenChange={setRegOpen} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.name}?`}
        description="Their fees, attendance, quiz results and certificates are deleted too. This can't be undone. To keep the record, set the status to Dropped instead."
        confirmLabel="Remove Student"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            const target = deleteTarget;
            void perform(() => people.deleteStudent(target._id), `${target.name} removed from directory.`);
          }
        }}
      />
    </>
  );
}
