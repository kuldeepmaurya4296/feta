"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { BookOpen, Download, LayoutGrid, List, Pencil, Trash2, UserCheck, UserPlus, Users, Clock } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { CategoryChips, FilterBar } from "@/components/shared/FilterBar";
import { EmptyState } from "@/components/shared/EmptyState";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { Avatar } from "@/components/shared/Avatar";
import { CategoryChip } from "@/components/shared/CourseCard";
import { FacultyForm, EMPLOYMENT_LABEL, FACULTY_STATUS_LABEL, STATUS_VARIANT } from "@/components/admin/FacultyForm";
import { DeleteFacultyDialog } from "@/components/admin/DeleteFacultyDialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { can } from "@/lib/permissions";
import { useLMS } from "@/context/LMSContext";
import { useQueryState } from "@/hooks/useQueryState";
import { Faculty } from "@/data";
import { cn, downloadCsv } from "@/lib/utils";

const FILTER_KEYS = ["q", "cat", "status", "type", "view"] as const;

function FacultyContent() {
  const { faculty, categories, students, currentUser, getFacultyCourses, getFacultyBatches, getStudentBatchIds } = useLMS();
  const { values, setValues, clear } = useQueryState(FILTER_KEYS);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Faculty | undefined>();
  const [deleting, setDeleting] = useState<Faculty | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const isAdmin = can(currentUser?.role, "faculty.manage");
  const view = values.view === "table" ? "table" : "grid";

  const q = values.q.toLowerCase();
  const filtered = faculty.filter(
    (f) =>
      (!q ||
        f.name.toLowerCase().includes(q) ||
        f.designation.toLowerCase().includes(q) ||
        f.skills.some((s) => s.toLowerCase().includes(q))) &&
      (!values.cat || f.categoryIds.includes(values.cat)) &&
      (!values.status || f.status === values.status) &&
      (!values.type || f.employmentType === values.type)
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const studentsTaught = (f: Faculty) => {
    const batchIds = new Set(getFacultyBatches(f._id).map((b) => b._id));
    return students.filter((s) => getStudentBatchIds(s._id).some((id) => batchIds.has(id)) && s.status === "active").length;
  };

  const categoryItems = [...categories]
    .sort((a, b) => a.order - b.order)
    .map((category) => ({ category, count: faculty.filter((f) => f.categoryIds.includes(category._id)).length }))
    .filter((x) => x.count > 0);

  const coveredCourses = new Set(faculty.flatMap((f) => getFacultyCourses(f._id).map((c) => c._id))).size;
  const catName = (id: string) => categories.find((c) => c._id === id)?.name ?? id;

  const openAdd = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (f: Faculty) => {
    setEditing(f);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Faculty</h1>
          <p className="text-sm text-slate-500">Trainers, what they teach, and the batches they run.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                "feta-faculty.csv",
                ["Name", "Designation", "Categories", "Skills", "Experience", "Email", "Phone", "Type", "Status", "Courses", "Batches"],
                filtered.map((f) => [
                  f.name,
                  f.designation,
                  f.categoryIds.map(catName).join(" | "),
                  f.skills.join(" | "),
                  f.experienceYears,
                  f.email,
                  f.phone,
                  EMPLOYMENT_LABEL[f.employmentType],
                  FACULTY_STATUS_LABEL[f.status],
                  getFacultyCourses(f._id).length,
                  getFacultyBatches(f._id).length,
                ])
              )
            }
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {isAdmin && (
            <Button onClick={openAdd}>
              <UserPlus className="h-4 w-4" /> Add faculty
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total faculty" value={faculty.length} icon={Users} />
        <StatCard
          title="Active"
          value={faculty.filter((f) => f.status === "active").length}
          icon={UserCheck}
          accent="emerald"
          index={1}
        />
        <StatCard
          title="On leave"
          value={faculty.filter((f) => f.status === "on_leave").length}
          icon={Clock}
          accent="amber"
          index={2}
        />
        <StatCard title="Courses covered" value={coveredCourses} icon={BookOpen} accent="navy" index={3} />
      </div>

      <CategoryChips
        items={categoryItems}
        value={values.cat}
        onChange={(cat) => setValues({ cat })}
        total={faculty.length}
      />

      <FilterBar
        search={values.q}
        onSearch={(text) => setValues({ q: text })}
        placeholder="Search name, designation or skill…"
        selects={[
          {
            key: "status",
            label: "Status",
            options: Object.entries(FACULTY_STATUS_LABEL).map(([value, label]) => ({ value, label })),
          },
          {
            key: "type",
            label: "Employment",
            options: Object.entries(EMPLOYMENT_LABEL).map(([value, label]) => ({ value, label })),
          },
        ]}
        values={values}
        onChange={(key, value) => setValues({ [key]: value })}
        onClear={() => clear()}
        resultLabel={`${filtered.length} of ${faculty.length} trainers`}
      >
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700" role="group" aria-label="View">
          {(["grid", "table"] as const).map((v) => {
            const Icon = v === "grid" ? LayoutGrid : List;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                aria-label={`${v} view`}
                onClick={() => setValues({ view: v === "grid" ? "" : v })}
                className={cn(
                  "rounded-md p-1.5 cursor-pointer",
                  view === v ? "bg-teal-600 text-white" : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No trainers match"
          description="Try another category or clear the filters."
          action={
            <Button size="sm" variant="outline" onClick={() => clear()}>
              Clear filters
            </Button>
          }
        />
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {paginated.map((f) => (
            <Card key={f._id} className="flex flex-col p-5">
              <div className="flex items-start gap-3">
                <Avatar name={f.name} photoUrl={f.photoUrl} color={f.avatarColor} size="lg" />
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/faculty/${f._id}`} className="font-bold hover:text-teal-700 hover:underline">
                    {f.name}
                  </Link>
                  <p className="text-xs text-slate-500">{f.designation}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge variant={STATUS_VARIANT[f.status]}>{FACULTY_STATUS_LABEL[f.status]}</Badge>
                    <Badge variant="outline">{EMPLOYMENT_LABEL[f.employmentType]}</Badge>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {f.categoryIds.map((id) => (
                  <CategoryChip key={id} category={categories.find((c) => c._id === id)} />
                ))}
              </div>
              <p className="mt-2 line-clamp-1 text-xs text-slate-500">{f.skills.join(" · ")}</p>
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-2 text-center text-xs sm:grid-cols-3 dark:bg-slate-800/50">
                <div>
                  <p className="font-bold">{getFacultyCourses(f._id).length}</p>
                  <p className="text-slate-500">Courses</p>
                </div>
                <div>
                  <p className="font-bold">{getFacultyBatches(f._id).length}</p>
                  <p className="text-slate-500">Batches</p>
                </div>
                <div>
                  <p className="font-bold">{studentsTaught(f)}</p>
                  <p className="text-slate-500">Students</p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Link
                  href={`/admin/faculty/${f._id}`}
                  className={`${buttonVariants({ size: "sm", variant: "outline" })} flex-1`}
                >
                  View profile
                </Link>
                {isAdmin && (
                  <>
                    <Button size="sm" variant="ghost" aria-label={`Edit ${f.name}`} onClick={() => openEdit(f)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-500"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setDeleting(f)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-4 py-3">Trainer</th>
                <th className="px-4 py-3">Categories</th>
                <th className="px-4 py-3">Experience</th>
                <th className="px-4 py-3">Courses / Batches</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.map((f) => (
                <tr key={f._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={f.name} photoUrl={f.photoUrl} color={f.avatarColor} size="sm" />
                      <div>
                        <Link href={`/admin/faculty/${f._id}`} className="font-bold hover:underline">
                          {f.name}
                        </Link>
                        <p className="text-xs text-slate-500">{f.designation}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">{f.categoryIds.map(catName).join(", ")}</td>
                  <td className="px-4 py-3 text-xs">{f.experienceYears} yrs</td>
                  <td className="px-4 py-3 text-xs">
                    {getFacultyCourses(f._id).length} / {getFacultyBatches(f._id).length}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[f.status]}>{FACULTY_STATUS_LABEL[f.status]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Link href={`/admin/faculty/${f._id}`}>
                        <Button size="sm" variant="outline">
                          Profile
                        </Button>
                      </Link>
                      {isAdmin && (
                        <>
                          <Button size="sm" variant="ghost" aria-label={`Edit ${f.name}`} onClick={() => openEdit(f)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-500"
                            aria-label={`Remove ${f.name}`}
                            onClick={() => setDeleting(f)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationBar
        page={currentPage}
        totalItems={filtered.length}
        pageSize={pageSize}
        itemLabel="trainers"
        onPageChange={setPage}
      />

      <FacultyForm open={formOpen} onOpenChange={setFormOpen} faculty={editing} />
      <DeleteFacultyDialog faculty={deleting} onOpenChange={(v) => !v && setDeleting(null)} />
    </div>
  );
}

export default function AdminFacultyPage() {
  return (
    <>
      <Suspense fallback={null}>
        <FacultyContent />
      </Suspense>
    </>
  );
}
