"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Layers,
  LayoutGrid,
  Pencil,
  Plus,
  Settings2,
  Table2,
  Trash2,
  Users,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { AvatarStack } from "@/components/shared/Avatar";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { FacultyPicker } from "@/components/admin/FacultyPicker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLMS } from "@/context/LMSContext";
import { Batch, getCourseFormat, seatsTaken, toISODate } from "@/data";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

export default function AdminBatchesPage() {
  const { batches: allBatches, students, courses, faculty, activeFaculty, addBatch, updateBatch, deleteBatch } = useLMS();
  // Faculty view: only the batches this trainer runs; batch setup stays with FETA Admin.
  const canEdit = !activeFaculty;
  const batches = activeFaculty
    ? allBatches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : allBatches;
  const trainersOf = (ids: string[] = []) => faculty.filter((f) => ids.includes(f._id));
  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(batches.length / pageSize)));
  const paginatedBatches = batches.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null);

  // New batches start next week and run three months by default.
  const blankForm = () => {
    const start = new Date();
    start.setDate(start.getDate() + 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 90);
    return {
      name: "",
      code: "",
      startDate: toISODate(start),
      endDate: toISODate(end),
      timing: "11:00 AM – 01:30 PM IST",
      instructor: "",
      facultyIds: [] as string[],
      assignedCourseIds: [] as string[],
      mode: "offline" as "offline" | "live",
      capacity: 30,
      status: "upcoming" as "active" | "upcoming" | "completed",
    };
  };
  const [form, setForm] = useState(blankForm);

  const openCreate = () => {
    setEditingBatch(null);
    setForm(blankForm());
    setOpen(true);
  };

  const openEdit = (b: Batch) => {
    setEditingBatch(b);
    setForm({
      name: b.name,
      code: b.code,
      startDate: b.startDate,
      endDate: b.endDate,
      timing: b.timing,
      instructor: b.instructor,
      facultyIds: b.facultyIds ?? [],
      assignedCourseIds: b.assignedCourseIds ?? [],
      mode: b.mode ?? "offline",
      capacity: b.capacity,
      status: b.status,
    });
    setOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      toast.error("Batch name and code are required.");
      return;
    }
    const normalizedCode = form.code.trim().toLowerCase();
    if (allBatches.some((b) => b.code.toLowerCase() === normalizedCode && b._id !== editingBatch?._id)) {
      toast.error("A batch with this code already exists.");
      return;
    }
    if (!form.startDate || !form.endDate) {
      toast.error("Choose the start and end dates.");
      return;
    }
    if (form.endDate < form.startDate) {
      toast.error("End date cannot be earlier than start date.");
      return;
    }
    const cap = Number(form.capacity);
    if (Number.isNaN(cap) || cap < 1) {
      toast.error("Capacity must be at least 1 seat.");
      return;
    }
    if (editingBatch) {
      const enrolled = seatsTaken(students, editingBatch._id);
      if (cap < enrolled) {
        toast.error(`Capacity cannot be less than currently enrolled students (${enrolled}).`);
        return;
      }
    }
    setConfirmSaveOpen(true);
  };

  const executeSaveBatch = () => {
    // `instructor` stays as the display text for older screens.
    const names = trainersOf(form.facultyIds).map((f) => f.name).join(", ");
    const data = { ...form, instructor: names || form.instructor || "To be assigned" };
    if (editingBatch) {
      updateBatch(editingBatch._id, {
        ...data,
        name: form.name.trim(),
        code: form.code.trim(),
        capacity: Number(form.capacity),
      });
      toast.success(`Batch ${form.code} updated!`);
    } else {
      addBatch({
        ...data,
        name: form.name.trim(),
        code: form.code.trim(),
        capacity: Number(form.capacity),
      });
      toast.success("New FETA Batch created!");
    }
    setConfirmSaveOpen(false);
    setOpen(false);
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              FETA Batch Management
            </h1>
            <p className="text-sm text-slate-500">
              Create, edit, and assign courses & content to FETA batches.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
              role="group"
              aria-label="Batch view mode"
            >
              <button
                type="button"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer ${
                  viewMode === "table"
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Table
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
            </div>
            {canEdit ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create Batch
              </Button>
            ) : (
              <Badge variant="secondary">Showing your batches</Badge>
            )}
          </div>
        </div>

        {batches.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
            {canEdit ? "No batches yet. Create one to start enrolling students." : "You are not assigned to any batch yet."}
          </p>
        ) : viewMode === "table" ? (
          <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3.5">Batch</th>
                  <th className="px-4 py-3.5">Schedule</th>
                  <th className="px-4 py-3.5">Trainers</th>
                  <th className="px-4 py-3.5">Enrolled</th>
                  <th className="px-4 py-3.5">Courses</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedBatches.map((b) => {
                  const count = seatsTaken(students, b._id);
                  const trainers = trainersOf(b.facultyIds);
                  return (
                    <tr key={b._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5">
                        <div className="min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-teal-600">{b.code}</span>
                            {b.mode === "live" && (
                              <Badge variant="secondary" className="text-[10px] uppercase">
                                Live
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{b.name}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        <div className="whitespace-nowrap font-medium">
                          {formatDate(b.startDate)} → {formatDate(b.endDate)}
                        </div>
                        <div className="mt-0.5 whitespace-nowrap text-[11px] text-slate-500">{b.timing}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          {trainers.length > 0 && <AvatarStack people={trainers} />}
                          <span className="font-medium">
                            {trainers.map((f) => f.name).join(", ") || b.instructor}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs font-bold">
                        {count} / {b.capacity}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs font-bold text-teal-700 dark:text-teal-300">
                        {(b.assignedCourseIds || []).length}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge
                          variant={
                            b.status === "active"
                              ? "success"
                              : b.status === "upcoming"
                              ? "default"
                              : "secondary"
                          }
                          className="uppercase"
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/batches/${b._id}`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            <Settings2 className="h-3.5 w-3.5 text-teal-600" /> Manage
                          </Link>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(b)}
                              aria-label={`Edit batch ${b.code}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:border-slate-800 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canEdit && batches.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(b)}
                              aria-label={`Delete batch ${b.code}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 dark:border-slate-800 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {paginatedBatches.map((b) => {
            const count = seatsTaken(students, b._id);
            return (
              <Card key={b._id} className="hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-teal-600">
                      {b.code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={
                          b.status === "active"
                            ? "success"
                            : b.status === "upcoming"
                            ? "default"
                            : "secondary"
                        }
                        className="uppercase"
                      >
                        {b.status}
                      </Badge>
                      {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEdit(b)}
                        aria-label="Edit batch"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      )}
                      {canEdit && batches.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(b)}
                          aria-label="Delete batch"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <CardTitle className="mt-1">{b.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-teal-600" />
                    <span>
                      {formatDate(b.startDate)} → {formatDate(b.endDate)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-teal-600" />
                    <span>{b.timing}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Users className="h-3.5 w-3.5 text-teal-600" /> Enrolled
                    </span>
                    <span className="font-extrabold">
                      {count} / {b.capacity}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-teal-50/70 p-3 dark:bg-teal-950/40">
                    <span className="flex items-center gap-1.5 font-semibold text-teal-800 dark:text-teal-200">
                      <BookOpen className="h-3.5 w-3.5 text-teal-600" /> Assigned Courses
                    </span>
                    <span className="font-extrabold text-teal-700 dark:text-teal-300">
                      {(b.assignedCourseIds || []).length}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    {trainersOf(b.facultyIds).length > 0 && <AvatarStack people={trainersOf(b.facultyIds)} />}
                    <span>
                      Trainers:{" "}
                      <span className="font-semibold">
                        {trainersOf(b.facultyIds).map((f) => f.name).join(", ") || b.instructor}
                      </span>
                    </span>
                  </div>
                  <Link
                    href={`/admin/batches/${b._id}`}
                    className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-1 w-full`}
                  >
                    <Settings2 className="h-3.5 w-3.5 text-teal-600" /> Manage Batch Content
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
        )}
        <PaginationBar
          page={currentPage}
          totalItems={batches.length}
          pageSize={pageSize}
          itemLabel="batches"
          onPageChange={setPage}
        />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingBatch ? "Edit Batch" : "Create FETA Batch"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Batch Name *</label>
                <Input aria-label="Batch Name"
                  required
                  placeholder="FETA Feb 2027"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Batch Code *</label>
                <Input aria-label="Batch Code"
                  required
                  placeholder="FETA-2027-F1"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Start Date</label>
                <Input aria-label="Start Date"
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">End Date</label>
                <Input aria-label="End Date"
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Trainers</label>
              <FacultyPicker
                value={form.facultyIds}
                onChange={(ids) => setForm({ ...form, facultyIds: ids })}
                limitToIds={(() => {
                  // A batch offers the trainers of its courses first; none assigned → everyone.
                  const ids = form.assignedCourseIds.flatMap(
                    (cid) => courses.find((c) => c._id === cid)?.facultyIds ?? []
                  );
                  return ids.length ? [...new Set([...ids, ...form.facultyIds])] : undefined;
                })()}
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Courses taught in this batch</label>
              <div className="mt-1 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                {courses
                  .filter((c) => getCourseFormat(c) !== "recorded")
                  .map((c) => {
                    const on = form.assignedCourseIds.includes(c._id);
                    return (
                      <button
                        key={c._id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setForm({
                            ...form,
                            assignedCourseIds: on
                              ? form.assignedCourseIds.filter((id) => id !== c._id)
                              : [...form.assignedCourseIds, c._id],
                          })
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          on
                            ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
                            : "border-slate-200 text-slate-500 dark:border-slate-800"
                        }`}
                      >
                        {c.title}
                      </button>
                    );
                  })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Max Capacity</label>
                <Input aria-label="Max Capacity"
                  type="number"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Class mode</label>
                <Select aria-label="Class mode"
                  value={form.mode}
                  onChange={(e) => setForm({ ...form, mode: e.target.value as "offline" | "live" })}
                >
                  <option value="offline">Offline classroom</option>
                  <option value="live">Live online (Zoom/Meet)</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Timing</label>
                <Input aria-label="Timing"
                  value={form.timing}
                  onChange={(e) => setForm({ ...form, timing: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Status</label>
                <Select aria-label="Status"
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as "active" | "upcoming" | "completed",
                    })
                  }
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full">
              {editingBatch ? "Save Batch Changes" : "Create Batch"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.code}?`}
        description="Its attendance, notices, live classes and guest lectures are deleted too. Students stay in the directory without a batch."
        confirmLabel="Delete Batch"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            deleteBatch(deleteTarget._id);
            toast.success(`Batch ${deleteTarget.code} deleted`);
          }
        }}
      />

      <ConfirmDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title={editingBatch ? `Save Changes to ${form.code}?` : `Create Batch ${form.code}?`}
        description={`${form.name} (${form.startDate} to ${form.endDate}) · Capacity: ${form.capacity} seats.`}
        confirmLabel={editingBatch ? "Save Changes" : "Create Batch"}
        destructive={false}
        onConfirm={executeSaveBatch}
      />
    </>
  );
}
