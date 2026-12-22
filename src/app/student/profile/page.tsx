"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Pencil, Save, User, X } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Avatar } from "@/components/shared/Avatar";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { FieldError } from "@/components/shared/FieldError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { CURRENT_STATUS_OPTIONS, DEFAULT_PORTFOLIO, GENDER_OPTIONS } from "@/data";
import { formatDate } from "@/lib/utils";
import { validateIndianPhone, validateRequired, findDuplicateStudent } from "@/lib/validation";
import { toast } from "sonner";

export default function StudentProfilePage() {
  const { activeStudent, hydrated } = useLMS();
  // The form starts from the saved profile, so it restarts once the saved browser state has loaded.
  return <StudentProfileInner key={`${activeStudent._id}-${hydrated}`} />;
}

function DetailItem({ label, value, className }: { label: string; value?: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
        {value?.trim() ? value : <span className="text-slate-400">Not added</span>}
      </p>
    </div>
  );
}

function StudentProfileInner() {
  const {
    activeStudent,
    students,
    batches,
    getStudentCourseIds,
    updateStudentProfile,
    updateStudent,
    togglePortfolioItem,
    getSyllabus,
  } = useLMS();

  const batch = batches.find((b) => b._id === activeStudent.batchId);
  const primaryCourseId = getStudentCourseIds(activeStudent._id)[0] ?? "";
  const syllabus = getSyllabus(primaryCourseId);

  const buildForm = () => ({
    phone: activeStudent.phone,
    dob: activeStudent.dob || "",
    gender: activeStudent.gender || GENDER_OPTIONS[0],
    city: activeStudent.city,
    address: activeStudent.address || "",
    education: activeStudent.education,
    currentRole: activeStudent.currentRole || CURRENT_STATUS_OPTIONS[0].value,
    careerGoal: activeStudent.careerGoal || "",
    guardianName: activeStudent.guardianName || "",
    guardianPhone: activeStudent.guardianPhone || "",
  });

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(buildForm);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const currentRoleLabel =
    CURRENT_STATUS_OPTIONS.find((o) => o.value === activeStudent.currentRole)?.label ||
    activeStudent.currentRole ||
    "";

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      phone:
        validateIndianPhone(form.phone) ??
        (findDuplicateStudent(students, form.phone, "", activeStudent._id)
          ? "Another student already uses this phone number. Contact the FETA front desk."
          : null),
      city: validateRequired(form.city, "City"),
      education: validateRequired(form.education, "Education"),
      guardianPhone: form.guardianPhone.trim() ? validateIndianPhone(form.guardianPhone) : null,
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar name={activeStudent.name} photoUrl={activeStudent.photoUrl} color={activeStudent.avatarColor} size="lg" />
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">My Profile &amp; Portfolio</h1>
              <p className="text-sm text-slate-500">
                Keep your contact details, career goals, and take-home portfolio checklist updated.
              </p>
            </div>
          </div>
          <Badge variant="default" className="font-mono">
            {activeStudent.rollNo} · {batch?.code || "FETA"}
          </Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-teal-600" /> Student Details
              </CardTitle>
              {!editing ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setForm(buildForm());
                    setErrors({});
                    setEditing(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setForm(buildForm());
                    setErrors({});
                    setEditing(false);
                  }}
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {!editing ? (
                <div className="space-y-6">
                  <div>
                    <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      1. Personal Details
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <DetailItem label="Full Name" value={activeStudent.name} />
                      <DetailItem label="Phone Number" value={activeStudent.phone} />
                      <DetailItem label="Email" value={activeStudent.email} />
                      <DetailItem
                        label="Date of Birth"
                        value={activeStudent.dob ? formatDate(activeStudent.dob) : ""}
                      />
                      <DetailItem label="Gender" value={activeStudent.gender} />
                      <DetailItem label="City" value={activeStudent.city} />
                      <DetailItem label="Address" value={activeStudent.address} className="sm:col-span-2" />
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      2. Education &amp; Goal
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <DetailItem label="Education" value={activeStudent.education} />
                      <DetailItem label="Currently" value={currentRoleLabel} />
                      <DetailItem label="Career / Business Goal" value={activeStudent.careerGoal} className="sm:col-span-2" />
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      3. Guardian
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <DetailItem label="Parent / Guardian Name" value={activeStudent.guardianName} />
                      <DetailItem label="Guardian Phone" value={activeStudent.guardianPhone} />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <MediaUploader
                      kind="image"
                      label="Profile photo (square, 400×400)"
                      value={activeStudent.photoUrl ?? ""}
                      onChange={(url) => {
                        updateStudent(activeStudent._id, { photoUrl: url || undefined });
                        toast.success(url ? "Photo updated" : "Photo removed");
                      }}
                      placeholder="https://.../photo.jpg"
                    />
                  </div>
                  <form onSubmit={handleValidate} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-semibold">Full Name</label>
                        <Input aria-label="Full Name" value={activeStudent.name} disabled />
                      </div>
                      <div>
                        <label className="text-xs font-semibold">Email</label>
                        <Input aria-label="Email" value={activeStudent.email || "Not added"} disabled />
                      </div>
                      <div>
                        <label className="text-xs font-semibold">Phone Number *</label>
                        <Input
                          aria-label="Phone Number"
                          placeholder="e.g. 98765 43210"
                          value={form.phone}
                          onChange={(e) => {
                            setErrors((prev) => ({ ...prev, phone: null }));
                            setForm({ ...form, phone: e.target.value });
                          }}
                          aria-invalid={errors.phone ? true : undefined}
                        />
                        <FieldError message={errors.phone} />
                      </div>
                      <div>
                        <label className="text-xs font-semibold">Date of Birth</label>
                        <Input
                          aria-label="Date of Birth"
                          type="date"
                          value={form.dob}
                          onChange={(e) => setForm({ ...form, dob: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold">Gender</label>
                        <Select
                          aria-label="Gender"
                          value={form.gender}
                          onChange={(e) => setForm({ ...form, gender: e.target.value })}
                        >
                          {GENDER_OPTIONS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="text-xs font-semibold">City *</label>
                        <Input
                          aria-label="City"
                          placeholder="e.g. Bhopal"
                          value={form.city}
                          onChange={(e) => {
                            setErrors((prev) => ({ ...prev, city: null }));
                            setForm({ ...form, city: e.target.value });
                          }}
                          aria-invalid={errors.city ? true : undefined}
                        />
                        <FieldError message={errors.city} />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold">Address</label>
                      <Textarea
                        aria-label="Address"
                        rows={2}
                        placeholder="House no., street, area"
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                      />
                    </div>

                    <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
                      <div>
                        <label className="text-xs font-semibold">Education *</label>
                        <Input
                          aria-label="Education"
                          placeholder="e.g. BBA / 12th pass"
                          value={form.education}
                          onChange={(e) => {
                            setErrors((prev) => ({ ...prev, education: null }));
                            setForm({ ...form, education: e.target.value });
                          }}
                          aria-invalid={errors.education ? true : undefined}
                        />
                        <FieldError message={errors.education} />
                      </div>
                      <div>
                        <label className="text-xs font-semibold">Currently</label>
                        <Select
                          aria-label="Currently"
                          value={form.currentRole}
                          onChange={(e) => setForm({ ...form, currentRole: e.target.value })}
                        >
                          {CURRENT_STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold">Career / Business Goal</label>
                        <Input
                          aria-label="Career / Business Goal"
                          placeholder="e.g. Launch my Amazon FBA private label brand"
                          value={form.careerGoal}
                          onChange={(e) => setForm({ ...form, careerGoal: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
                      <div>
                        <label className="text-xs font-semibold">Parent / Guardian Name</label>
                        <Input
                          aria-label="Parent / Guardian Name"
                          placeholder="e.g. Rajesh Sharma"
                          value={form.guardianName}
                          onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold">Guardian Phone</label>
                        <Input
                          aria-label="Guardian Phone"
                          placeholder="e.g. 98765 43210"
                          value={form.guardianPhone}
                          onChange={(e) => {
                            setErrors((prev) => ({ ...prev, guardianPhone: null }));
                            setForm({ ...form, guardianPhone: e.target.value });
                          }}
                          aria-invalid={errors.guardianPhone ? true : undefined}
                        />
                        <FieldError message={errors.guardianPhone} />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <Button type="submit">
                        <Save className="h-4 w-4" /> Update Profile
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setForm(buildForm());
                          setErrors({});
                          setEditing(false);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Take-Home Portfolio Checklist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(syllabus?.portfolio.length ? syllabus.portfolio : DEFAULT_PORTFOLIO).map((item) => {
                const done = (activeStudent.portfolioCompleted || []).includes(item.title);
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      togglePortfolioItem(activeStudent._id, item.title);
                      toast.success(done ? `Unchecked "${item.title}"` : `Completed "${item.title}"`);
                    }}
                    className="w-full flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-left text-xs transition-all hover:border-teal-400 cursor-pointer dark:border-slate-800"
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{item.title}</p>
                      <p className="text-slate-500">{item.detail}</p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Update Profile?"
        description="Save your updated student profile, career goal, and guardian details."
        confirmLabel="Update Profile"
        destructive={false}
        onConfirm={() => {
          updateStudentProfile(activeStudent._id, form);
          setConfirmOpen(false);
          setEditing(false);
          toast.success("Profile updated successfully!");
        }}
      />
    </>
  );
}
