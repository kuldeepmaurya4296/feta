"use client";

import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Globe,
  GraduationCap,
  Layers,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";
import { CategoryChip, FormatBadge } from "@/components/shared/CourseCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatCard } from "@/components/shared/StatCard";
import { FacultyForm, EMPLOYMENT_LABEL, FACULTY_STATUS_LABEL, STATUS_VARIANT } from "@/components/admin/FacultyForm";
import { DeleteFacultyDialog } from "@/components/admin/DeleteFacultyDialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { can } from "@/lib/permissions";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { useQueryState } from "@/hooks/useQueryState";
import { getCourseFormat, seatsTaken } from "@/data";
import { cn, formatDate, safeUrl } from "@/lib/utils";

const TABS = [
  { key: "", label: "Overview" },
  { key: "teaching", label: "Courses & batches" },
  { key: "students", label: "Students" },
  { key: "activity", label: "Activity" },
] as const;

function FacultyProfileContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    faculty,
    categories,
    courses,
    batches,
    students,
    attendance,
    submissions,
    lessons,
    currentUser,
    getFacultyCourses,
    getFacultyBatches,
    getStudentAttendanceRate,
    academy,
    getStudentBatchIds,
    enrollments,
  } = useLMS();
  const { people } = useServices();
  const { perform, pending } = usePerform();
  const attNeed = academy.certificateAttendancePercent;
  const { values, setValues } = useQueryState(["tab"] as const);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [draftCourses, setDraftCourses] = useState<string[]>([]);
  const [draftBatches, setDraftBatches] = useState<string[]>([]);

  const f = faculty.find((x) => x._id === params.id);
  useDocumentTitle(f?.name);
  if (!f) {
    return (
      <EmptyState
        icon={Users}
        title="Trainer not found"
        description="This profile may have been removed."
        action={
          <Link
            href="/admin/faculty"
            className={buttonVariants({ size: "sm", variant: "outline" })}
          >
            Back to faculty
          </Link>
        }
      />
    );
  }

  const isAdmin = can(currentUser?.role, "faculty.manage");
  const myCourses = getFacultyCourses(f._id);
  const myBatches = getFacultyBatches(f._id);
  const batchIds = new Set(myBatches.map((b) => b._id));
  const myStudents = students.filter((s) => getStudentBatchIds(s._id).some((id) => batchIds.has(id)) && s.status === "active");
  const marked = attendance.filter((a) => a.markedBy === f._id);
  const reviewed = submissions.filter((s) => s.reviewedBy === f._id);
  const rates = myStudents.map((s) => getStudentAttendanceRate(s._id)).filter((r): r is number => r !== null);
  const avgAttendance = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null;
  const tab = TABS.some((t) => t.key === values.tab) ? values.tab : "";

  const openAssign = () => {
    setDraftCourses(myCourses.map((c) => c._id));
    setDraftBatches(myBatches.map((b) => b._id));
    setAssignOpen(true);
  };
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  // Recent activity: attendance days marked + practicals reviewed, newest first.
  const markedDays = Object.values(
    marked.reduce<Record<string, { key: string; date: string; batchId: string; count: number }>>((acc, a) => {
      const key = `${a.batchId}_${a.date}`;
      acc[key] = acc[key] ?? { key, date: a.date, batchId: a.batchId, count: 0 };
      acc[key].count += 1;
      return acc;
    }, {})
  );
  const activity = [
    ...markedDays.map((d) => ({
      key: `att_${d.key}`,
      at: d.date,
      icon: CalendarCheck,
      text: `Marked attendance for ${d.count} student(s) · ${batches.find((b) => b._id === d.batchId)?.name ?? d.batchId}`,
    })),
    ...reviewed.map((s) => ({
      key: `rev_${s._id}`,
      at: s.reviewedAt ?? s.submittedAt,
      icon: ClipboardCheck,
      text: `Reviewed practical "${lessons.find((l) => l._id === s.lessonId)?.title ?? s.lessonId}" for ${
        students.find((st) => st._id === s.studentId)?.name ?? "a student"
      } · ${s.status === "approved" ? "approved" : "needs changes"}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => router.push("/admin/faculty")}
        className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900 cursor-pointer dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> All faculty
      </button>

      <Card className="p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Avatar name={f.name} photoUrl={f.photoUrl} color={f.avatarColor} size="xl" />
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight">{f.name}</h1>
              <Badge variant={STATUS_VARIANT[f.status]}>{FACULTY_STATUS_LABEL[f.status]}</Badge>
              <Badge variant="outline">{EMPLOYMENT_LABEL[f.employmentType]}</Badge>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{f.designation}</p>
            <div className="flex flex-wrap gap-1">
              {f.categoryIds.map((id) => (
                <CategoryChip key={id} category={categories.find((c) => c._id === id)} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <a href={`mailto:${f.email}`} className="inline-flex items-center gap-1 hover:text-teal-700">
                <Mail className="h-3.5 w-3.5" /> {f.email}
              </a>
              <a href={`tel:${f.phone}`} className="inline-flex items-center gap-1 hover:text-teal-700">
                <Phone className="h-3.5 w-3.5" /> {f.phone}
              </a>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {f.city}
              </span>
              {f.linkedinUrl && safeUrl(f.linkedinUrl, { allowRelative: false }) && (
                <a
                  href={safeUrl(f.linkedinUrl, { allowRelative: false })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-teal-700"
                >
                  <Link2 className="h-3.5 w-3.5" /> LinkedIn
                </a>
              )}
              <span>With FETA since {formatDate(f.joinedAt)}</span>
            </div>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button variant="ghost" size="sm" className="text-rose-500" onClick={() => setDeleting(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Courses" value={myCourses.length} icon={BookOpen} />
        <StatCard title="Batches" value={myBatches.length} icon={Layers} accent="navy" index={1} />
        <StatCard title="Students" value={myStudents.length} icon={Users} accent="emerald" index={2} />
        <StatCard
          title="Avg attendance"
          value={avgAttendance === null ? "—" : `${avgAttendance}%`}
          subtitle="Across their batches"
          icon={CalendarCheck}
          accent="amber"
          index={3}
        />
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setValues({ tab: t.key })}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold cursor-pointer",
              tab === t.key
                ? "border-teal-600 text-teal-700 dark:text-teal-300"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">About</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-slate-600 dark:text-slate-300">{f.bio || "No bio added yet."}</p>
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {f.skills.length === 0 && <span className="text-xs text-slate-500">None added.</span>}
                  {f.skills.map((s, i) => (
                    <Badge key={i} variant="secondary">
                      {s}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Background</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-teal-600" /> {f.experienceYears} years experience
              </p>
              <p className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-teal-600" /> {f.languages.join(", ") || "—"}
              </p>
              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {f.qualifications.length === 0 && <p className="text-xs text-slate-500">No qualifications added.</p>}
                {f.qualifications.map((q, i) => (
                  <div key={i}>
                    <p className="font-semibold">{q.title}</p>
                    <p className="text-xs text-slate-500">
                      {q.institute}
                      {q.year ? ` · ${q.year}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "teaching" && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={openAssign}>
                <Pencil className="h-3.5 w-3.5" /> Edit assignments
              </Button>
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Courses ({myCourses.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {myCourses.length === 0 && <p className="text-sm text-slate-500">Not assigned to any course.</p>}
                {myCourses.map((c) => (
                  <div
                    key={c._id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        {c.level} · {c.duration}
                      </p>
                    </div>
                    <FormatBadge format={getCourseFormat(c)} />
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Batches ({myBatches.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {myBatches.length === 0 && <p className="text-sm text-slate-500">Not running any batch.</p>}
                {myBatches.map((b) => (
                  <Link
                    key={b._id}
                    href={`/admin/batches/${b._id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{b.name}</p>
                      <p className="text-xs text-slate-500">
                        {b.timing} · {seatsTaken(students, enrollments, b._id)}/{b.capacity} students
                      </p>
                    </div>
                    <Badge variant={b.status === "active" ? "success" : "secondary"}>{b.status}</Badge>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "students" &&
        (myStudents.length === 0 ? (
          <EmptyState icon={Users} title="No students yet" description="Students appear here once the trainer runs a batch." />
        ) : (
          <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {myStudents.map((s) => {
                  const rate = getStudentAttendanceRate(s._id);
                  return (
                    <tr key={s._id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={s.name} photoUrl={s.photoUrl} color={s.avatarColor} size="sm" />
                          <div>
                            <p className="font-semibold">{s.name}</p>
                            <p className="font-mono text-xs text-slate-500">{s.rollNo}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">{getStudentBatchIds(s._id).filter((id) => batchIds.has(id)).map((id) => batches.find((b) => b._id === id)?.code).join(", ")}</td>
                      <td className="px-4 py-3">
                        <Badge variant={rate === null ? "secondary" : rate >= attNeed ? "success" : "warning"}>
                          {rate === null ? "—" : `${rate}%`}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/students/${s._id}`}
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          360° view
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {tab === "activity" &&
        (activity.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No activity recorded yet"
            description="Attendance marked and practicals reviewed while viewing the admin panel as this trainer show up here."
          />
        ) : (
          <Card>
            <CardContent className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
              {activity.slice(0, 40).map((a) => (
                <div key={a.key} className="flex items-start gap-3 p-4 text-sm">
                  <a.icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div>
                    <p>{a.text}</p>
                    <p className="text-xs text-slate-500">{formatDate(a.at)}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}

      <FacultyForm open={editOpen} onOpenChange={setEditOpen} faculty={f} />
      <DeleteFacultyDialog
        faculty={deleting ? f : null}
        onOpenChange={(v) => !v && setDeleting(false)}
        onDeleted={() => router.push("/admin/faculty")}
      />

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>What {f.name} teaches</DialogTitle>
            <DialogDescription>Tick the courses and batches this trainer is responsible for.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">Courses</legend>
              <div className="space-y-1.5">
                {courses.map((c) => (
                  <label key={c._id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-teal-600"
                      checked={draftCourses.includes(c._id)}
                      onChange={() => setDraftCourses((d) => toggle(d, c._id))}
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">Batches</legend>
              <div className="space-y-1.5">
                {batches.map((b) => (
                  <label key={b._id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-teal-600"
                      checked={draftBatches.includes(b._id)}
                      onChange={() => setDraftBatches((d) => toggle(d, b._id))}
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={async () => {
                const res = await perform(
                  () => people.setFacultyAssignments(f._id, draftCourses, draftBatches),
                  "Assignments saved"
                );
                if (res.ok) setAssignOpen(false);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function FacultyProfilePage() {
  return (
    <>
      <Suspense fallback={null}>
        <FacultyProfileContent />
      </Suspense>
    </>
  );
}
