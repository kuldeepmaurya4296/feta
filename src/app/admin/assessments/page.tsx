"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FieldError } from "@/components/shared/FieldError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { Assessment } from "@/data";
import { validateNumberRange, validateRequired } from "@/lib/validation";
import { toast } from "sonner";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";

export default function AdminAssessmentsPage() {
  const {
    courses,
    students: allStudents,
    batches,
    activeFaculty,
    assessments: allAssessments,
    assessmentResults,
    getStudentCourseIds,
    modules,
    getStudentBatchIds,
  } = useLMS();
  const { certificates } = useServices();
  const { perform } = usePerform();

  // Viewing as a trainer: only their batches' students and those batches' courses.
  const myBatches = activeFaculty
    ? batches.filter((b) => (b.facultyIds ?? []).includes(activeFaculty._id))
    : batches;
  const myBatchIds = new Set(myBatches.map((b) => b._id));
  const myCourseIds = new Set(myBatches.flatMap((b) => b.assignedCourseIds ?? []));
  const students = activeFaculty ? allStudents.filter((s) => getStudentBatchIds(s._id).some((id) => myBatchIds.has(id))) : allStudents;
  const assessments = activeFaculty
    ? allAssessments.filter((a) => myCourseIds.has(a.courseId))
    : allAssessments;

  const [selectedAssessmentId, setSelectedAssessmentId] = useState(
    assessments[0]?._id || ""
  );
  const selectedAssessment: Assessment | undefined =
    assessments.find((a) => a._id === selectedAssessmentId) || assessments[0];

  const eligibleStudents = selectedAssessment
    ? students.filter((s) =>
        getStudentCourseIds(s._id).includes(selectedAssessment.courseId)
      )
    : [];

  const [gradingStudentId, setGradingStudentId] = useState<string | null>(null);
  const [score, setScore] = useState(80);
  const [remarks, setRemarks] = useState("");
  const [checkedItems, setCheckedItems] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Create / edit an assessment (rubric = one checklist item per line).
  const formCourses = activeFaculty ? courses.filter((c) => myCourseIds.has(c._id)) : courses;
  const [asmtOpen, setAsmtOpen] = useState(false);
  const [editingAsmt, setEditingAsmt] = useState<Assessment | null>(null);
  const [deleteAsmt, setDeleteAsmt] = useState<Assessment | null>(null);
  const [asmtForm, setAsmtForm] = useState({ courseId: "", moduleId: "", dayNumber: 1, title: "", rubricText: "", passingScore: 70 });
  const asmtModules = modules.filter((m) => m.courseId === asmtForm.courseId).sort((a, b) => a.order - b.order);
  const openAsmt = (a: Assessment | null) => {
    const courseId = a?.courseId ?? formCourses[0]?._id ?? "";
    setEditingAsmt(a);
    setAsmtForm({
      courseId,
      moduleId: a?.moduleId ?? modules.find((m) => m.courseId === courseId)?._id ?? "",
      dayNumber: a?.dayNumber ?? 1,
      title: a?.title ?? "",
      rubricText: (a?.rubricItems ?? []).join("\n"),
      passingScore: a?.passingScore ?? 70,
    });
    setAsmtOpen(true);
  };
  const saveAsmt = async (e: React.FormEvent) => {
    e.preventDefault();
    const rubricItems = asmtForm.rubricText.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!asmtForm.title.trim()) return toast.error("Add a title.");
    if (!asmtForm.courseId || !asmtForm.moduleId) return toast.error("Pick a course and module.");
    if (rubricItems.length === 0) return toast.error("Add at least one rubric item.");
    const data = {
      courseId: asmtForm.courseId,
      moduleId: asmtForm.moduleId,
      dayNumber: Math.max(1, Number(asmtForm.dayNumber) || 1),
      title: asmtForm.title.trim(),
      rubricItems,
      passingScore: Math.min(100, Math.max(0, Number(asmtForm.passingScore) || 0)),
    };
    if (editingAsmt) {
      const res = await perform(() => certificates.updateAssessment(editingAsmt._id, data), "Assessment updated");
      if (!res.ok) return;
    } else {
      const created = await perform(() => certificates.addAssessment(data), "Assessment added");
      if (!created.ok) return;
      setSelectedAssessmentId(created.data._id);
    }
    setAsmtOpen(false);
  };

  const openGrader = (studentId: string) => {
    if (!selectedAssessment) return;
    const existing = assessmentResults.find(
      (r) => r.assessmentId === selectedAssessment._id && r.studentId === studentId
    );
    setGradingStudentId(studentId);
    setScore(existing?.score ?? 80);
    setRemarks(existing?.remarks ?? "");
    setCheckedItems(existing?.checkedItems ?? selectedAssessment.rubricItems);
    setErrors({});
  };

  const handleValidateGrade = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      score: validateNumberRange(Number(score), 0, 100, "Score"),
      remarks: validateRequired(remarks, "Faculty remarks"),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      toast.error("Please fix the highlighted grading fields.");
      return;
    }
    setConfirmOpen(true);
  };

  const gradingStudent = students.find((s) => s._id === gradingStudentId);

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Practical Assessments &amp; Rubrics
            </h1>
            <p className="text-sm text-slate-500">
              Create assessments with a rubric checklist, then evaluate each student.
            </p>
          </div>
          <Button onClick={() => openAsmt(null)} disabled={formCourses.length === 0}>
            <Plus className="h-4 w-4" /> Add Assessment
          </Button>
        </div>
        {assessments.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
            No assessments yet. Add one to start grading.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {assessments.map((a) => {
            const c = courses.find((item) => item._id === a.courseId);
            const active = selectedAssessment?._id === a._id;
            return (
              <button
                key={a._id}
                type="button"
                onClick={() => setSelectedAssessmentId(a._id)}
                className={`rounded-2xl border px-4 py-2.5 text-left text-xs transition-all cursor-pointer ${
                  active
                    ? "border-teal-600 bg-teal-50 text-teal-900 shadow-sm dark:bg-teal-950/50 dark:text-teal-200"
                    : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
                }`}
              >
                <p className="font-bold">{a.title}</p>
                <p className="text-[11px] text-slate-500">
                  {c?.title} · Day {a.dayNumber} · Pass: {a.passingScore}%
                </p>
              </button>
            );
          })}
        </div>

        {selectedAssessment && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardCheck className="h-4 w-4 text-teal-600" />
                  {selectedAssessment.title} — Student Evaluations ({eligibleStudents.length})
                </CardTitle>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => openAsmt(selectedAssessment)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-500"
                    aria-label="Delete assessment"
                    onClick={() => setDeleteAsmt(selectedAssessment)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Rubric: {selectedAssessment.rubricItems.join(" · ")}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {eligibleStudents.length === 0 && (
                <p className="text-xs text-slate-500">No students are enrolled in this course yet.</p>
              )}
              {eligibleStudents.map((s) => {
                const res = assessmentResults.find(
                  (r) => r.assessmentId === selectedAssessment._id && r.studentId === s._id
                );
                return (
                  <div
                    key={s._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {s.name} <span className="font-mono text-slate-400">({s.rollNo})</span>
                      </p>
                      {res ? (
                        <p className="mt-1 text-slate-500">
                          Score: <strong>{res.score}%</strong> · {res.remarks}
                        </p>
                      ) : (
                        <p className="mt-1 text-slate-400">Not graded yet</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {res && (
                        <Badge variant={res.passed ? "success" : "destructive"}>
                          {res.passed ? "PASSED" : "NEEDS WORK"}
                        </Badge>
                      )}
                      <Button size="sm" variant="outline" onClick={() => openGrader(s._id)}>
                        {res ? "Update Grade" : "Evaluate"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={!!gradingStudentId} onOpenChange={(v) => !v && setGradingStudentId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Evaluate {gradingStudent?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleValidateGrade} className="space-y-3">
            {selectedAssessment && (
              <div className="space-y-2">
                <p className="text-xs font-semibold">Rubric Checklist</p>
                {selectedAssessment.rubricItems.map((item) => {
                  const checked = checkedItems.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setCheckedItems((prev) =>
                          checked ? prev.filter((x) => x !== item) : [...prev, item]
                        )
                      }
                      className="w-full flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-xs dark:border-slate-800 cursor-pointer"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          checked ? "text-emerald-600" : "text-slate-300"
                        }`}
                      />
                      <span>{item}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div>
              <label className="text-xs font-semibold">Score (0 – 100) *</label>
              <Input aria-label="Score (0 – 100)"
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) => {
                  setErrors((prev) => ({ ...prev, score: null }));
                  setScore(Number(e.target.value));
                }}
                aria-invalid={errors.score ? true : undefined}
              />
              <FieldError message={errors.score} />
            </div>

            <div>
              <label className="text-xs font-semibold">Faculty Remarks *</label>
              <Textarea aria-label="Faculty Remarks"
                rows={3}
                placeholder="Write evaluation feedback..."
                value={remarks}
                onChange={(e) => {
                  setErrors((prev) => ({ ...prev, remarks: null }));
                  setRemarks(e.target.value);
                }}
                aria-invalid={errors.remarks ? true : undefined}
              />
              <FieldError message={errors.remarks} />
            </div>

            <Button type="submit" className="w-full">
              Save Assessment Result
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Save Assessment Evaluation?"
        description={`Record ${score}% for ${gradingStudent?.name || "student"} on ${selectedAssessment?.title || "assessment"}.`}
        confirmLabel="Save Evaluation"
        destructive={false}
        onConfirm={async () => {
          if (!selectedAssessment || !gradingStudentId) return;
          const input = {
            assessmentId: selectedAssessment._id,
            studentId: gradingStudentId,
            score: Number(score),
            passed: Number(score) >= selectedAssessment.passingScore,
            remarks: remarks.trim(),
            checkedItems,
          };
          setConfirmOpen(false);
          const res = await perform(() => certificates.gradeAssessment(input), "Assessment grade saved!");
          if (res.ok) setGradingStudentId(null);
        }}
      />
      <Dialog open={asmtOpen} onOpenChange={setAsmtOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingAsmt ? "Edit Assessment" : "Add Assessment"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveAsmt} className="space-y-3">
            <div>
              <label className="text-xs font-semibold">Title *</label>
              <Input aria-label="Title" value={asmtForm.title} onChange={(e) => setAsmtForm({ ...asmtForm, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Course</label>
                <Select aria-label="Course"
                  value={asmtForm.courseId}
                  onChange={(e) =>
                    setAsmtForm({
                      ...asmtForm,
                      courseId: e.target.value,
                      moduleId: modules.find((m) => m.courseId === e.target.value)?._id ?? "",
                    })
                  }
                >
                  {formCourses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Module</label>
                <Select aria-label="Module" value={asmtForm.moduleId} onChange={(e) => setAsmtForm({ ...asmtForm, moduleId: e.target.value })}>
                  {asmtModules.length === 0 && <option value="">No modules</option>}
                  {asmtModules.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Program day</label>
                <Input aria-label="Program day"
                  type="number"
                  min={1}
                  value={asmtForm.dayNumber}
                  onChange={(e) => setAsmtForm({ ...asmtForm, dayNumber: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Pass mark (%)</label>
                <Input aria-label="Pass mark (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={asmtForm.passingScore}
                  onChange={(e) => setAsmtForm({ ...asmtForm, passingScore: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Rubric checklist (one item per line) *</label>
              <Textarea aria-label="Rubric checklist (one item per line)"
                rows={5}
                value={asmtForm.rubricText}
                onChange={(e) => setAsmtForm({ ...asmtForm, rubricText: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full">
              {editingAsmt ? "Save Changes" : "Add Assessment"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteAsmt}
        onOpenChange={(v) => !v && setDeleteAsmt(null)}
        title={`Delete "${deleteAsmt?.title}"?`}
        description="The assessment and every grade given for it will be removed."
        confirmLabel="Delete Assessment"
        destructive
        onConfirm={() => {
          const target = deleteAsmt;
          setDeleteAsmt(null);
          if (target) void perform(() => certificates.deleteAssessment(target._id), "Assessment deleted");
        }}
      />
    </>
  );
}
