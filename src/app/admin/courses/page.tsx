"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarStack } from "@/components/shared/Avatar";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormatBadge } from "@/components/shared/CourseCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { PaginationBar } from "@/components/shared/PaginationBar";
import { CourseForm } from "@/components/admin/CourseForm";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { LevelManager } from "@/components/admin/LevelManager";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { Course, getCourseFormat, isOfflineCourse } from "@/data";
import { useQueryState } from "@/hooks/useQueryState";
import { levelNames } from "@/lib/courseFilters";
import { cn, formatINR } from "@/lib/utils";
import { useCategoryName } from "@/hooks/useCategoryName";

const FILTER_KEYS = ["q", "mode", "cat", "level", "faculty", "status", "view"] as const;

function CoursesDirectoryContent() {
  const router = useRouter();
  const {
    courses,
    modules,
    lessons,
    categories,
    levels,
    faculty,
    students,
    activeFaculty,
    deleteCourse,
    toggleCoursePublish,
    getStudentCourseIds,
  } = useLMS();
  const categoryOf = useCategoryName();

  const { values, setValues, clear } = useQueryState(FILTER_KEYS);
  const canEdit = !activeFaculty;
  const view = values.view === "table" ? "table" : "grid";

  const [courseModal, setCourseModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [levelManagerOpen, setLevelManagerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const q = values.q.trim().toLowerCase();
  const filtered = courses.filter((c) => {
    if (values.mode && getCourseFormat(c) !== values.mode) return false;
    if (values.cat && c.categoryId !== values.cat && categoryOf(c) !== values.cat) return false;
    if (values.level && c.level !== values.level) return false;
    if (values.faculty && !(c.facultyIds ?? []).includes(values.faculty)) return false;
    if (values.status === "published" && !c.published) return false;
    if (values.status === "draft" && c.published) return false;
    if (
      q &&
      !c.title.toLowerCase().includes(q) &&
      !categoryOf(c).toLowerCase().includes(q) &&
      !c.slug.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const trainersOf = (c: Course) => faculty.filter((f) => (c.facultyIds ?? []).includes(f._id));
  const enrolledCount = (courseId: string) =>
    students.filter((s) => getStudentCourseIds(s._id).includes(courseId)).length;

  const hasFilters = Boolean(
    values.q || values.mode || values.cat || values.level || values.faculty || values.status
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Courses &amp; Programs
          </h1>
          <p className="text-sm text-slate-500">
            Browse all courses and open any program to manage its curriculum, syllabus, quizzes, and batches.
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setCategoryManagerOpen(true)}>
              Categories ({categories.length})
            </Button>
            <Button variant="outline" onClick={() => setLevelManagerOpen(true)}>
              Levels ({levels.length})
            </Button>
            <Button
              onClick={() => {
                setEditingCourse(null);
                setCourseModal(true);
              }}
            >
              <Plus className="h-4 w-4" /> Create New Course
            </Button>
          </div>
        ) : (
          <Badge variant="secondary">Read-only · only FETA Admin edits course content</Badge>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Courses
          </p>
          <p className="mt-1 text-2xl font-extrabold">{courses.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Published / Draft
          </p>
          <p className="mt-1 text-2xl font-extrabold text-teal-600">
            {courses.filter((c) => c.published).length} /{" "}
            {courses.filter((c) => !c.published).length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Offline / Online
          </p>
          <p className="mt-1 text-2xl font-extrabold">
            {courses.filter((c) => isOfflineCourse(c)).length} /{" "}
            {courses.filter((c) => !isOfflineCourse(c)).length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Modules / Lessons
          </p>
          <p className="mt-1 text-2xl font-extrabold">
            {modules.length} / {lessons.length}
          </p>
        </div>
      </div>

      {/* Filters & View Toggle */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={values.q}
                onChange={(e) => setValues({ q: e.target.value })}
                placeholder="Search courses by title, category, or slug..."
                aria-label="Search courses"
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Select
              aria-label="Filter by format"
              value={values.mode}
              onChange={(e) => setValues({ mode: e.target.value })}
              className="w-full sm:w-36 h-9 text-xs"
            >
              <option value="">All Formats</option>
              <option value="offline">Offline</option>
              <option value="live">Live Online</option>
              <option value="recorded">Recorded</option>
            </Select>
            <Select
              aria-label="Filter by category"
              value={values.cat}
              onChange={(e) => setValues({ cat: e.target.value })}
              className="w-full sm:w-44 h-9 text-xs"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by level"
              value={values.level}
              onChange={(e) => setValues({ level: e.target.value })}
              className="w-full sm:w-36 h-9 text-xs"
            >
              <option value="">All Levels</option>
              {levelNames(levels).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by trainer"
              value={values.faculty}
              onChange={(e) => setValues({ faculty: e.target.value })}
              className="w-full sm:w-40 h-9 text-xs"
            >
              <option value="">All Trainers</option>
              {faculty.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              value={values.status}
              onChange={(e) => setValues({ status: e.target.value })}
              className="w-full sm:w-32 h-9 text-xs"
            >
              <option value="">All Status</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </Select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950 ml-auto">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={view === "grid"}
                onClick={() => setValues({ view: "" })}
                className={cn(
                  "rounded-lg p-1.5 cursor-pointer",
                  view === "grid" ? "bg-white text-teal-600 shadow-sm dark:bg-slate-800" : "text-slate-500"
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={view === "table"}
                onClick={() => setValues({ view: "table" })}
                className={cn(
                  "rounded-lg p-1.5 cursor-pointer",
                  view === "table" ? "bg-white text-teal-600 shadow-sm dark:bg-slate-800" : "text-slate-500"
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>

          {hasFilters && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Showing {filtered.length} of {courses.length} courses</span>
              <button
                type="button"
                onClick={clear}
                className="font-semibold text-teal-600 hover:underline cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Course List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={courses.length === 0 ? "No courses created yet" : "No courses match your filters"}
          description={
            courses.length === 0
              ? "Create your first course to start adding modules, lessons, and quizzes."
              : "Try clearing or changing your search filters."
          }
          action={
            hasFilters ? (
              <Button size="sm" variant="outline" onClick={clear}>
                Clear filters
              </Button>
            ) : canEdit ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditingCourse(null);
                  setCourseModal(true);
                }}
              >
                <Plus className="h-4 w-4" /> Create New Course
              </Button>
            ) : undefined
          }
        />
      ) : view === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paginated.map((course) => {
            const modCount = modules.filter((m) => m.courseId === course._id).length;
            const lesCount = lessons.filter((l) => l.courseId === course._id).length;
            const stuCount = enrolledCount(course._id);
            const trainers = trainersOf(course);

            return (
              <Card key={course._id} className="flex flex-col justify-between">
                <CardContent className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <FormatBadge format={getCourseFormat(course)} />
                      <Badge variant={course.published ? "success" : "warning"}>
                        {course.published ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <span className="text-sm font-extrabold text-teal-600">
                      {formatINR(course.offerPrice)}
                    </span>
                  </div>

                  <div>
                    <Link
                      href={`/admin/courses/${course._id}`}
                      className="text-base font-extrabold text-slate-900 hover:text-teal-600 dark:text-white dark:hover:text-teal-400"
                    >
                      {course.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                      {course.subtitle || categoryOf(course)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Badge variant="secondary">{categoryOf(course)}</Badge>
                    <Badge variant="outline">{course.level}</Badge>
                    <Badge variant="outline">{course.duration}</Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs sm:grid-cols-3 dark:bg-slate-800/50">
                    <div>
                      <p className="font-extrabold">{modCount}</p>
                      <p className="text-[11px] text-slate-500">Modules</p>
                    </div>
                    <div>
                      <p className="font-extrabold">{lesCount}</p>
                      <p className="text-[11px] text-slate-500">Lessons</p>
                    </div>
                    <div>
                      <p className="font-extrabold">{stuCount}</p>
                      <p className="text-[11px] text-slate-500">Students</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    {trainers.length > 0 ? (
                      <>
                        <AvatarStack people={trainers} max={4} size="sm" />
                        <span className="truncate">{trainers.map((t) => t.name).join(", ")}</span>
                      </>
                    ) : (
                      <span className="text-amber-600 font-semibold">No trainer assigned</span>
                    )}
                  </div>
                </CardContent>

                <div className="flex items-center gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                  <Link
                    href={`/admin/courses/${course._id}`}
                    className={`${buttonVariants({ size: "sm" })} flex-1`}
                  >
                    Manage Course <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {canEdit && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Edit ${course.title}`}
                        onClick={() => {
                          setEditingCourse(course);
                          setCourseModal(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={course.published ? `Unpublish ${course.title}` : `Publish ${course.title}`}
                        onClick={() => {
                          toggleCoursePublish(course._id);
                          toast.info("Course visibility updated");
                        }}
                      >
                        {course.published ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      {courses.length > 1 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-500 hover:text-rose-600"
                          aria-label={`Delete ${course.title}`}
                          onClick={() => setDeleteTarget(course)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="table-wrapper overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950">
              <tr>
                <th className="px-4 py-3.5">Course</th>
                <th className="px-4 py-3.5">Format</th>
                <th className="px-4 py-3.5">Content</th>
                <th className="px-4 py-3.5">Students</th>
                <th className="px-4 py-3.5">Fee</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.map((course) => {
                const modCount = modules.filter((m) => m.courseId === course._id).length;
                const lesCount = lessons.filter((l) => l.courseId === course._id).length;
                return (
                  <tr key={course._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900 dark:text-white">{course.title}</p>
                      <p className="text-xs text-slate-500">
                        {categoryOf(course)} · {course.level} · {course.duration}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <FormatBadge format={getCourseFormat(course)} />
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {modCount} Modules · {lesCount} Lessons
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-xs">
                      {enrolledCount(course._id)}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-teal-600">
                      {formatINR(course.offerPrice)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={course.published ? "success" : "warning"}>
                        {course.published ? "Published" : "Draft"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/admin/courses/${course._id}`}
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          Manage <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Edit ${course.title}`}
                            onClick={() => {
                              setEditingCourse(course);
                              setCourseModal(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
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
      )}

      <PaginationBar
        page={currentPage}
        totalItems={filtered.length}
        pageSize={pageSize}
        itemLabel="courses"
        onPageChange={setPage}
      />

      <CategoryManager open={categoryManagerOpen} onOpenChange={setCategoryManagerOpen} />
      <LevelManager open={levelManagerOpen} onOpenChange={setLevelManagerOpen} />
      <CourseForm
        open={courseModal}
        onOpenChange={setCourseModal}
        course={editingCourse}
        onSaved={(c) => {
          if (!editingCourse) router.push(`/admin/courses/${c._id}`);
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title}"?`}
        description="All modules and lessons inside this course will be removed."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTarget) {
            deleteCourse(deleteTarget._id);
            toast.success("Course removed");
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

export default function AdminCoursesDirectoryPage() {
  return (
    <>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading courses...</div>}>
        <CoursesDirectoryContent />
      </Suspense>
    </>
  );
}
