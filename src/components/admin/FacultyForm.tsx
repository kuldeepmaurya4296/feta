"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { Avatar } from "@/components/shared/Avatar";
import { useLMS } from "@/context/LMSContext";
import { usePerform } from "@/hooks/useAction";
import { useServices } from "@/services";
import { EmploymentType, Faculty, FacultyStatus, toISODate } from "@/data";
import { validateEmail, validateIndianPhone, validateRequired, validateUrl } from "@/lib/validation";
import { cn } from "@/lib/utils";

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  guest: "Guest trainer",
};

export const FACULTY_STATUS_LABEL: Record<FacultyStatus, string> = {
  active: "Active",
  on_leave: "On leave",
  inactive: "Inactive",
};

export const STATUS_VARIANT: Record<FacultyStatus, "success" | "warning" | "secondary"> = {
  active: "success",
  on_leave: "warning",
  inactive: "secondary",
};

const AVATAR_COLORS = ["bg-teal-700", "bg-orange-700", "bg-indigo-700", "bg-rose-700", "bg-emerald-700", "bg-slate-700"];
const STEPS = ["Profile", "Expertise", "Contact & work"] as const;

type FormState = Omit<Faculty, "_id" | "createdAt">;

const emptyForm = (): FormState => ({
  name: "",
  photoUrl: "",
  avatarColor: AVATAR_COLORS[0],
  designation: "",
  categoryIds: [],
  skills: [],
  bio: "",
  qualifications: [],
  experienceYears: 0,
  languages: ["Hindi", "English"],
  email: "",
  phone: "",
  city: "",
  linkedinUrl: "",
  employmentType: "full_time",
  status: "active",
  joinedAt: toISODate(new Date()),
  weeklyHours: undefined,
});

const splitList = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Add / edit a trainer in three short steps. Opening it with `faculty` edits that
 * person; without it, a new trainer is created.
 */
export function FacultyForm({
  open,
  onOpenChange,
  faculty,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  faculty?: Faculty;
  onSaved?: (f: Faculty) => void;
}) {
  const { academy, categories, faculty: allFaculty } = useLMS();
  const { people } = useServices();
  const { perform, pending } = usePerform();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [skillsText, setSkillsText] = useState("");
  const [langText, setLangText] = useState("");
  const [prevKey, setPrevKey] = useState<string | null>(null);

  // Reset the form each time the dialog opens (for a new or a different trainer).
  const key = open ? faculty?._id ?? "new" : null;
  if (key !== prevKey) {
    setPrevKey(key);
    if (key) {
      const base = faculty ? { ...emptyForm(), ...faculty } : { ...emptyForm(), city: academy.city.split(",")[0] };
      setForm(base);
      setSkillsText(base.skills.join(", "));
      setLangText(base.languages.join(", "));
      setStep(0);
    }
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const stepError = (i: number): string | null => {
    if (i === 0) return validateRequired(form.name, "Name") || validateRequired(form.designation, "Designation");
    if (i === 1) return form.categoryIds.length === 0 ? "Pick at least one teaching category." : null;
    if (i === 2) {
      const phoneErr = validateIndianPhone(form.phone);
      const emailErr = validateEmail(form.email, true);
      const linkErr = (form.linkedinUrl || "").trim() ? validateUrl(form.linkedinUrl || "", false) : null;
      if (phoneErr || emailErr || linkErr) return phoneErr || emailErr || linkErr;
      const dup = allFaculty.find(
        (f) => f._id !== faculty?._id && f.email.toLowerCase() === form.email.trim().toLowerCase()
      );
      return dup ? `${dup.name} already uses this email.` : null;
    }
    return null;
  };

  const next = () => {
    const err = stepError(step);
    if (err) return toast.error(err);
    setStep((s) => s + 1);
  };

  const save = async () => {
    for (let i = 0; i < STEPS.length; i++) {
      const err = stepError(i);
      if (err) {
        setStep(i);
        return toast.error(err);
      }
    }
    const payload: FormState = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      photoUrl: form.photoUrl || undefined,
      linkedinUrl: form.linkedinUrl || undefined,
      skills: splitList(skillsText),
      languages: splitList(langText),
      qualifications: form.qualifications.filter((q) => q.title.trim()),
    };
    if (faculty) {
      const res = await perform(() => people.updateFaculty(faculty._id, payload), `${payload.name} updated`);
      if (!res.ok) return;
      onSaved?.({ ...faculty, ...payload });
    } else {
      const res = await perform(() => people.addFaculty(payload));
      if (!res.ok) return;
      toast.success(`${res.data.name} added to faculty`);
      onSaved?.(res.data);
    }
    onOpenChange(false);
  };

  const toggleCategory = (id: string) =>
    set(
      "categoryIds",
      form.categoryIds.includes(id) ? form.categoryIds.filter((c) => c !== id) : [...form.categoryIds, id]
    );

  const label = "text-xs font-semibold";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{faculty ? `Edit ${faculty.name}` : "Add faculty member"}</DialogTitle>
          <DialogDescription>Trainer profile shown to admins, and on course pages for students.</DialogDescription>
        </DialogHeader>

        <ol className="mb-4 flex gap-2 text-xs font-semibold">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <button
                type="button"
                onClick={() => (i < step || !stepError(step) ? setStep(i) : toast.error(stepError(step)!))}
                className={cn(
                  "w-full rounded-lg border px-2 py-1.5 text-left cursor-pointer",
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
              <Avatar name={form.name || "New"} photoUrl={form.photoUrl} color={form.avatarColor} size="xl" />
              <div className="flex-1">
                <MediaUploader
                  kind="image"
                  label="Profile photo (square, at least 400×400)"
                  value={form.photoUrl ?? ""}
                  onChange={(url) => set("photoUrl", url)}
                  placeholder="https://.../photo.jpg"
                />
                {!form.photoUrl && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500">Initials colour:</span>
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Colour ${c}`}
                        onClick={() => set("avatarColor", c)}
                        className={cn(
                          "h-5 w-5 rounded-full cursor-pointer",
                          c,
                          form.avatarColor === c && "ring-2 ring-offset-2 ring-teal-600"
                        )}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label}>Full name *</label>
                <Input aria-label="Full name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Sana Khan" />
              </div>
              <div>
                <label className={label}>Designation *</label>
                <Input aria-label="Designation"
                  value={form.designation}
                  onChange={(e) => set("designation", e.target.value)}
                  placeholder="e.g. Senior Trainer · Amazon PPC"
                />
              </div>
            </div>
            <div>
              <label className={label}>Short bio</label>
              <Textarea aria-label="Short bio"
                rows={3}
                value={form.bio}
                onChange={(e) => set("bio", e.target.value)}
                placeholder="2–3 lines students will read on the course page."
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className={label}>Teaching categories *</label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {categories.map((c) => {
                  const on = form.categoryIds.includes(c._id);
                  return (
                    <button
                      key={c._id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleCategory(c._id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer",
                        on
                          ? "border-teal-600 bg-teal-600 text-white"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      )}
                    >
                      {on && <Check className="h-3 w-3" />} {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label}>Skills (comma separated)</label>
                <Input aria-label="Skills (comma separated)"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="Amazon PPC, Listings, Canva"
                />
              </div>
              <div>
                <label className={label}>Experience (years)</label>
                <Input aria-label="Experience (years)"
                  type="number"
                  min={0}
                  max={50}
                  value={form.experienceYears}
                  onChange={(e) => set("experienceYears", Math.max(0, Number(e.target.value)))}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className={label}>Qualifications & certifications</label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => set("qualifications", [...form.qualifications, { title: "", institute: "", year: "" }])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
              {form.qualifications.length === 0 && (
                <p className="text-xs text-slate-500">None added yet.</p>
              )}
              <div className="space-y-2">
                {form.qualifications.map((q, i) => (
                  <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_80px_auto]">
                    <Input
                      aria-label="Qualification"
                      value={q.title}
                      placeholder="MBA / Amazon Ads Certified"
                      onChange={(e) =>
                        set("qualifications", form.qualifications.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))
                      }
                    />
                    <Input
                      aria-label="Institute"
                      value={q.institute}
                      placeholder="Institute"
                      onChange={(e) =>
                        set(
                          "qualifications",
                          form.qualifications.map((x, j) => (j === i ? { ...x, institute: e.target.value } : x))
                        )
                      }
                    />
                    <Input
                      aria-label="Year"
                      value={q.year ?? ""}
                      placeholder="Year"
                      onChange={(e) =>
                        set("qualifications", form.qualifications.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)))
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-rose-500"
                      aria-label="Remove qualification"
                      onClick={() => set("qualifications", form.qualifications.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label}>Email *</label>
                <Input aria-label="Email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
              </div>
              <div>
                <label className={label}>Phone *</label>
                <Input aria-label="Phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="98..." />
              </div>
              <div>
                <label className={label}>City</label>
                <Input aria-label="City" value={form.city} onChange={(e) => set("city", e.target.value)} />
              </div>
              <div>
                <label className={label}>LinkedIn URL</label>
                <Input aria-label="LinkedIn URL"
                  value={form.linkedinUrl ?? ""}
                  onChange={(e) => set("linkedinUrl", e.target.value)}
                  placeholder="https://www.linkedin.com/in/..."
                />
              </div>
              <div>
                <label className={label}>Teaching languages (comma separated)</label>
                <Input aria-label="Teaching languages (comma separated)" value={langText} onChange={(e) => setLangText(e.target.value)} />
              </div>
              <div>
                <label className={label}>Joined on</label>
                <Input aria-label="Joined on" type="date" value={form.joinedAt} onChange={(e) => set("joinedAt", e.target.value)} />
              </div>
              <div>
                <label className={label}>Employment</label>
                <Select aria-label="Employment"
                  value={form.employmentType}
                  onChange={(e) => set("employmentType", e.target.value as EmploymentType)}
                >
                  {Object.entries(EMPLOYMENT_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className={label}>Status</label>
                <Select aria-label="Status" value={form.status} onChange={(e) => set("status", e.target.value as FacultyStatus)}>
                  {Object.entries(FACULTY_STATUS_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={next}>
              Next <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" disabled={pending} onClick={save}>
              <Check className="h-4 w-4" /> {faculty ? "Save changes" : "Add faculty"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
