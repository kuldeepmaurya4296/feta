"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Save, User } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Avatar } from "@/components/shared/Avatar";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { FieldError } from "@/components/shared/FieldError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { getSyllabus } from "@/data";
import { validateIndianPhone, validateRequired } from "@/lib/validation";
import { toast } from "sonner";

export default function StudentProfilePage() {
  const { activeStudent } = useLMS();
  return <StudentProfileInner key={activeStudent._id} />;
}

function StudentProfileInner() {
  const {
    activeStudent,
    batches,
    getStudentCourseIds,
    updateStudentProfile,
    updateStudent,
    togglePortfolioItem,
  } = useLMS();

  const batch = batches.find((b) => b._id === activeStudent.batchId);
  const primaryCourseId = getStudentCourseIds(activeStudent._id)[0] ?? "";
  const syllabus = getSyllabus(primaryCourseId);

  const [form, setForm] = useState({
    phone: activeStudent.phone,
    city: activeStudent.city,
    education: activeStudent.education,
    currentRole: activeStudent.currentRole || "",
    careerGoal: activeStudent.careerGoal || "",
    address: activeStudent.address || "",
  });
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      phone: validateIndianPhone(form.phone),
      city: validateRequired(form.city, "City"),
      education: validateRequired(form.education, "Education"),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <AppShell portal="student">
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
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-teal-600" /> Personal &amp; Career Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <MediaUploader
                  kind="image"
                  label="Profile photo (square works best)"
                  value={activeStudent.photoUrl ?? ""}
                  onChange={(url) => {
                    updateStudent(activeStudent._id, { photoUrl: url || undefined });
                    toast.success(url ? "Photo updated" : "Photo removed");
                  }}
                />
              </div>
              <form onSubmit={handleValidate} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Full Name</label>
                    <Input value={activeStudent.name} disabled />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Email</label>
                    <Input value={activeStudent.email} disabled />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Phone Number *</label>
                    <Input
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
                    <label className="text-xs font-semibold">City *</label>
                    <Input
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

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Education *</label>
                    <Input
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
                    <label className="text-xs font-semibold">Current Role</label>
                    <Input
                      placeholder="e.g. Student, Seller, Freelancer"
                      value={form.currentRole}
                      onChange={(e) => setForm({ ...form, currentRole: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold">Career / Business Goal</label>
                  <Input
                    placeholder="e.g. Launch my Amazon FBA private label brand"
                    value={form.careerGoal}
                    onChange={(e) => setForm({ ...form, careerGoal: e.target.value })}
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold">Address</label>
                  <Textarea
                    rows={2}
                    placeholder="Residential address..."
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>

                <Button type="submit">
                  <Save className="h-4 w-4" /> Save Profile Changes
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Take-Home Portfolio Checklist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(syllabus?.portfolio.length
                ? syllabus.portfolio
                : [
                    { title: "Canva Brand Kit & A+ Content", detail: "Product infographics & banners" },
                    { title: "Amazon Seller Catalog & Ads", detail: "Listings, keywords & campaign setup" },
                    { title: "Live Marketplace Project", detail: "Reviewed by FETA mentors" },
                    { title: "Official FETA Certificate", detail: "Awarded at certification ceremony" },
                  ]
              ).map((item) => {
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
        title="Save Profile Changes?"
        description="Update your student profile contact and career goal information."
        confirmLabel="Save Changes"
        onConfirm={() => {
          updateStudentProfile(activeStudent._id, form);
          setConfirmOpen(false);
          toast.success("Profile updated successfully!");
        }}
      />
    </AppShell>
  );
}
