"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, UserPlus, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { Avatar } from "@/components/shared/Avatar";
import { FormatBadge } from "@/components/shared/CourseCard";
import { useLMS } from "@/context/LMSContext";
import { getCourseFormat, Student } from "@/data";
import { validateEmail, validateIndianPhone, validateRequired } from "@/lib/validation";
import { cn, formatINR } from "@/lib/utils";

const STEPS = ["Personal", "Education & goal", "Guardian", "Course & batch"] as const;

const blank = (courseId: string, batchId: string) => ({
  photoUrl: "",
  name: "",
  phone: "",
  email: "",
  dob: "",
  gender: "Prefer not to say",
  city: "Bhopal",
  address: "",
  education: "",
  currentRole: "Student",
  careerGoal: "",
  guardianName: "",
  guardianPhone: "",
  courseId,
  batchId,
});

/**
 * Admission at the centre, in four steps. No fee fields here: the course offer price
 * becomes the student's due, and the first payment is taken from Fees afterwards.
 */
export function AddStudentForm({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { students, courses, batches, registerStudent } = useLMS();
  const firstCourse = courses.find((c) => c.published) ?? courses[0];
  const batchFor = (courseId: string) => batches.find((b) => (b.assignedCourseIds ?? []).includes(courseId));
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => blank(firstCourse?._id ?? "", batchFor(firstCourse?._id ?? "")?._id ?? ""));
  const [done, setDone] = useState<{ student: Student; courseId: string } | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep(0);
      setDone(null);
      setForm(blank(firstCourse?._id ?? "", batchFor(firstCourse?._id ?? "")?._id ?? batches[0]?._id ?? ""));
    }
  }

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const course = courses.find((c) => c._id === form.courseId);
  const format = course ? getCourseFormat(course) : "offline";
  const batch = batches.find((b) => b._id === form.batchId);
  const seatsTaken = students.filter((s) => s.batchId === form.batchId).length;
  // Batches that teach the course come first.
  const sortedBatches = [...batches].sort(
    (a, b) =>
      Number((b.assignedCourseIds ?? []).includes(form.courseId)) - Number((a.assignedCourseIds ?? []).includes(form.courseId))
  );

  const stepError = (i: number): string | null => {
    if (i === 0) {
      const err = validateRequired(form.name, "Student name") || validateIndianPhone(form.phone) || validateEmail(form.email, false);
      if (err) return err;
      const digits = form.phone.replace(/\D/g, "").slice(-10);
      const dup = students.find(
        (s) =>
          s.phone.replace(/\D/g, "").slice(-10) === digits ||
          (form.email.trim() && s.email.toLowerCase() === form.email.trim().toLowerCase())
      );
      if (dup) return `Student already exists (${dup.rollNo} · ${dup.name}).`;
    }
    if (i === 2 && form.guardianPhone.trim()) return validateIndianPhone(form.guardianPhone);
    if (i === 3) {
      if (!form.courseId) return "Choose a course.";
      if (!form.batchId) return "Choose a batch.";
      if (batch && seatsTaken >= batch.capacity) return `${batch.name} is full (${batch.capacity}/${batch.capacity}).`;
    }
    return null;
  };

  const goTo = (i: number) => {
    for (let s = 0; s < i; s++) {
      const err = stepError(s);
      if (err) {
        setStep(s);
        return toast.error(err);
      }
    }
    setStep(i);
  };

  const submit = () => {
    for (let s = 0; s < STEPS.length; s++) {
      const err = stepError(s);
      if (err) {
        setStep(s);
        return toast.error(err);
      }
    }
    const { student } = registerStudent({
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      photoUrl: form.photoUrl || undefined,
      // Fee = course offer price, ₹0 paid now; collected later from Fees.
      totalFee: course?.offerPrice ?? 0,
      initialPayment: 0,
      paymentMode: "Cash",
      channel: "centre",
    });
    toast.success(`Admitted ${student.name} (${student.rollNo})`);
    setDone({ student, courseId: form.courseId });
  };

  const label = "text-xs font-semibold";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <div>
              <DialogTitle className="text-xl">{done.student.name} is admitted</DialogTitle>
              <DialogDescription className="mt-1">
                Roll no <strong className="font-mono">{done.student.rollNo}</strong> ·{" "}
                {courses.find((c) => c._id === done.courseId)?.title} · fee due {formatINR(done.student.totalFee)}
              </DialogDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link
                href={`/admin/fees?collect=${done.student._id}&course=${done.courseId}`}
                className={buttonVariants()}
                onClick={() => onOpenChange(false)}
              >
                <CreditCard className="h-4 w-4" /> Collect first payment
              </Link>
              <Link
                href={`/admin/students/${done.student._id}`}
                className={buttonVariants({ variant: "outline" })}
                onClick={() => onOpenChange(false)}
              >
                <UserRound className="h-4 w-4" /> Open profile
              </Link>
              <Button
                variant="ghost"
                onClick={() => {
                  setDone(null);
                  setStep(0);
                  setForm(blank(form.courseId, form.batchId));
                }}
              >
                <UserPlus className="h-4 w-4" /> Add another
              </Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add a student</DialogTitle>
              <DialogDescription>Roll number is generated. Fees are collected from Fees & Receipts after admission.</DialogDescription>
            </DialogHeader>
            <ol className="mb-4 grid grid-cols-2 gap-1.5 text-[11px] font-semibold sm:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    className={cn(
                      "w-full truncate rounded-lg border px-2 py-1.5 text-left cursor-pointer",
                      i === step
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
                        : "border-slate-200 text-slate-500 dark:border-slate-800"
                    )}
                  >
                    {i + 1}. {s}
                  </button>
                </li>
              ))}
            </ol>

            {step === 0 && (
              <div className="space-y-3">
                <div className="flex items-start gap-4">
                  <Avatar name={form.name || "New"} photoUrl={form.photoUrl} size="lg" color="bg-teal-600" />
                  <div className="flex-1">
                    <MediaUploader
                      kind="image"
                      label="Profile photo (square, 400×400)"
                      value={form.photoUrl}
                      onChange={(url) => set("photoUrl", url)}
                      placeholder="https://.../photo.jpg"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={label} htmlFor="as-name">
                      Full name *
                    </label>
                    <Input id="as-name" value={form.name} onChange={(e) => set("name", e.target.value)} />
                  </div>
                  <div>
                    <label className={label} htmlFor="as-phone">
                      Phone *
                    </label>
                    <Input id="as-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="98..." />
                  </div>
                  <div>
                    <label className={label} htmlFor="as-email">
                      Email
                    </label>
                    <Input id="as-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
                  </div>
                  <div>
                    <label className={label} htmlFor="as-dob">
                      Date of birth
                    </label>
                    <Input id="as-dob" type="date" value={form.dob} onChange={(e) => set("dob", e.target.value)} />
                  </div>
                  <div>
                    <label className={label} htmlFor="as-gender">
                      Gender
                    </label>
                    <Select id="as-gender" value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </Select>
                  </div>
                  <div>
                    <label className={label} htmlFor="as-city">
                      City
                    </label>
                    <Input id="as-city" value={form.city} onChange={(e) => set("city", e.target.value)} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor="as-address">
                      Address
                    </label>
                    <Input id="as-address" value={form.address} onChange={(e) => set("address", e.target.value)} />
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor="as-edu">
                    Education
                  </label>
                  <Input
                    id="as-edu"
                    value={form.education}
                    onChange={(e) => set("education", e.target.value)}
                    placeholder="e.g. BBA / 12th pass"
                  />
                </div>
                <div>
                  <label className={label} htmlFor="as-role">
                    Currently
                  </label>
                  <Select id="as-role" value={form.currentRole} onChange={(e) => set("currentRole", e.target.value)}>
                    <option value="Student">Student</option>
                    <option value="Job Seeker">Job seeker</option>
                    <option value="Working Professional">Working</option>
                    <option value="Business Owner">Business owner</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <label className={label} htmlFor="as-goal">
                    Career goal
                  </label>
                  <Input
                    id="as-goal"
                    value={form.careerGoal}
                    onChange={(e) => set("careerGoal", e.target.value)}
                    placeholder="e.g. Start my own Amazon store"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor="as-gname">
                    Parent / guardian name
                  </label>
                  <Input id="as-gname" value={form.guardianName} onChange={(e) => set("guardianName", e.target.value)} />
                </div>
                <div>
                  <label className={label} htmlFor="as-gphone">
                    Guardian phone
                  </label>
                  <Input id="as-gphone" value={form.guardianPhone} onChange={(e) => set("guardianPhone", e.target.value)} />
                </div>
                <p className="text-[11px] text-slate-500 sm:col-span-2">Optional. Used for attendance and fee reminders.</p>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3">
                <div>
                  <label className={label} htmlFor="as-course">
                    Course
                  </label>
                  <Select
                    id="as-course"
                    value={form.courseId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, courseId: e.target.value, batchId: batchFor(e.target.value)?._id ?? f.batchId }))
                    }
                  >
                    {courses.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.title} · {formatINR(c.offerPrice)}
                        {c.published ? "" : " (draft)"}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className={label} htmlFor="as-batch">
                    Batch
                  </label>
                  <Select id="as-batch" value={form.batchId} onChange={(e) => set("batchId", e.target.value)}>
                    {sortedBatches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name} · {students.filter((s) => s.batchId === b._id).length}/{b.capacity}
                        {(b.assignedCourseIds ?? []).includes(form.courseId) ? "" : " (other course)"}
                      </option>
                    ))}
                  </Select>
                </div>
                {course && (
                  <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
                    <div className="flex items-center gap-2">
                      <FormatBadge format={format} />
                      <span className="font-semibold">{course.title}</span>
                    </div>
                    <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                      Fee due after admission: <strong>{formatINR(course.offerPrice)}</strong> (₹0 paid now).
                      Collect the first payment from Fees & Receipts.
                    </p>
                    {batch && <p className="mt-1 text-slate-500">{batch.timing} · starts {batch.startDate}</p>}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              {step < STEPS.length - 1 ? (
                <Button
                  type="button"
                  onClick={() => {
                    const err = stepError(step);
                    if (err) return toast.error(err);
                    setStep((s) => s + 1);
                  }}
                >
                  Next <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" onClick={submit}>
                  <UserPlus className="h-4 w-4" /> Admit student
                </Button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
