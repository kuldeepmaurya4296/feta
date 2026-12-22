"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calendar, LifeBuoy, MessageSquarePlus } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FieldError } from "@/components/shared/FieldError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { toISODate } from "@/data";
import { validateRequired } from "@/lib/validation";
import { toast } from "sonner";

/** Restarts the form when another student is picked or a new "Ask a doubt" link opens. */
function StudentSupportKeyed() {
  const { activeStudent } = useLMS();
  const searchParams = useSearchParams();
  return <StudentSupportContent key={`${activeStudent._id}-${searchParams.toString()}`} />;
}

function StudentSupportContent() {
  const { activeStudent, supportTickets, courses, lessons, getStudentCourseIds } = useLMS();
  const { learning } = useServices();
  const searchParams = useSearchParams();
  const myCourseIds = getStudentCourseIds(activeStudent._id);
  const myCourses = courses.filter((c) => myCourseIds.includes(c._id));
  // "Ask a doubt" inside a lesson opens this page with ?course=&lesson= so the doubt is linked to it.
  const fromLesson = lessons.find(
    (l) => l._id === searchParams.get("lesson") && myCourseIds.includes(l.courseId)
  );
  const [statusTab, setStatusTab] = useState<"all" | "open" | "resolved">("all");
  const allMyTickets = supportTickets.filter((t) => t.studentId === activeStudent._id);
  const myTickets = allMyTickets
    .filter((t) => statusTab === "all" || (statusTab === "resolved" ? t.status === "resolved" : t.status !== "resolved"));

  const [form, setForm] = useState({
    type: "doubt" as "doubt" | "extended_support",
    courseId: fromLesson?.courseId ?? (myCourseIds.includes(searchParams.get("course") ?? "") ? searchParams.get("course")! : myCourseIds[0] ?? ""),
    lessonId: fromLesson?._id ?? "",
    topic: fromLesson ? `Day ${fromLesson.dayNumber} · ${fromLesson.title}` : "",
    message: "",
    preferredDate: "",
  });
  const formLessons = lessons
    .filter((l) => l.courseId === form.courseId)
    .sort((a, b) => a.dayNumber - b.dayNumber || a.order - b.order);
  const today = toISODate(new Date());
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      topic: validateRequired(form.topic, "Topic"),
      message: validateRequired(form.message, "Description"),
      preferredDate:
        form.type === "extended_support" && !form.preferredDate
          ? "Preferred date is required for Extended Support booking."
          : form.type === "extended_support" && form.preferredDate < today
          ? "Choose today or a later date."
          : null,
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
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Extended Support &amp; Doubt Resolution
          </h1>
          <p className="text-sm text-slate-500">
            Ask a curriculum doubt or book a 1-on-1 Extended Support session with your trainer.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-teal-600" /> New Request
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold">Request Type</label>
                  <Select aria-label="Request Type"
                    value={form.type}
                    onChange={(e) =>
                      setForm({ ...form, type: e.target.value as "doubt" | "extended_support" })
                    }
                  >
                    <option value="doubt">Topic / Classroom Doubt</option>
                    <option value="extended_support">1-on-1 Extended Support Slot</option>
                  </Select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sup-course" className="text-xs font-semibold">Course</label>
                    <Select
                      id="sup-course"
                      value={form.courseId}
                      onChange={(e) => setForm({ ...form, courseId: e.target.value, lessonId: "" })}
                    >
                      {myCourses.length === 0 && <option value="">General / No course</option>}
                      {myCourses.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.title}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label htmlFor="sup-lesson" className="text-xs font-semibold">Lesson (optional)</label>
                    <Select
                      id="sup-lesson"
                      value={form.lessonId}
                      onChange={(e) => {
                        const l = formLessons.find((x) => x._id === e.target.value);
                        setForm({
                          ...form,
                          lessonId: e.target.value,
                          topic: form.topic || (l ? `Day ${l.dayNumber} · ${l.title}` : ""),
                        });
                      }}
                    >
                      <option value="">General question</option>
                      {formLessons.map((l) => (
                        <option key={l._id} value={l._id}>
                          Day {l.dayNumber} · {l.title}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold">Topic *</label>
                  <Input aria-label="Topic"
                    placeholder="e.g. Amazon FBA Shipment Box Labels"
                    value={form.topic}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, topic: null }));
                      setForm({ ...form, topic: e.target.value });
                    }}
                    aria-invalid={errors.topic ? true : undefined}
                  />
                  <FieldError message={errors.topic} />
                </div>

                {form.type === "extended_support" && (
                  <div>
                    <label className="text-xs font-semibold">Preferred Date *</label>
                    <Input aria-label="Preferred Date"
                      type="date"
                      min={today}
                      value={form.preferredDate}
                      onChange={(e) => {
                        setErrors((prev) => ({ ...prev, preferredDate: null }));
                        setForm({ ...form, preferredDate: e.target.value });
                      }}
                      aria-invalid={errors.preferredDate ? true : undefined}
                    />
                    <FieldError message={errors.preferredDate} />
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold">Details / Question *</label>
                  <Textarea aria-label="Details / Question"
                    rows={4}
                    placeholder="Describe your doubt or what you want to review..."
                    value={form.message}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, message: null }));
                      setForm({ ...form, message: e.target.value });
                    }}
                    aria-invalid={errors.message ? true : undefined}
                  />
                  <FieldError message={errors.message} />
                </div>

                <Button type="submit" className="w-full">
                  <LifeBuoy className="h-4 w-4" /> Submit Support Request
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>My Doubts &amp; Requests ({allMyTickets.length})</CardTitle>
              <div className="flex gap-1" role="tablist" aria-label="Request status">
                {(["all", "open", "resolved"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={statusTab === t}
                    onClick={() => setStatusTab(t)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize cursor-pointer ${
                      statusTab === t ? "bg-teal-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {myTickets.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {allMyTickets.length === 0 ? "No support requests or doubts submitted yet." : `No ${statusTab} requests.`}
                </p>
              ) : (
                myTickets.map((t) => (
                  <div
                    key={t._id}
                    className="rounded-xl border border-slate-200 p-4 text-xs space-y-2 dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{t.topic}</span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary">
                          {t.type === "extended_support" ? "Extended Support" : "Doubt"}
                        </Badge>
                        <Badge
                          variant={
                            t.status === "resolved"
                              ? "success"
                              : t.status === "scheduled"
                              ? "default"
                              : "warning"
                          }
                        >
                          {t.status}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-slate-500">
                      {courses.find((c) => c._id === t.courseId)?.title ?? "General"}
                      {t.lessonId && (
                        <>
                          {" · "}
                          <Link
                            href={`/student/learn/${t.courseId}?lesson=${t.lessonId}`}
                            className="font-semibold text-teal-700 hover:underline dark:text-teal-300"
                          >
                            Open lesson
                          </Link>
                        </>
                      )}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{t.message}</p>
                    {t.preferredDate && (
                      <p className="flex items-center gap-1 text-slate-500">
                        <Calendar className="h-3.5 w-3.5" /> Preferred Slot: {t.preferredDate}
                      </p>
                    )}
                    {t.adminReply && (
                      <div className="rounded-lg bg-teal-50/70 p-2.5 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                        <span className="font-bold">Mentor Reply: </span>
                        {t.adminReply}
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Submit Support Request?"
        description={`Send your ${form.type === "extended_support" ? "Extended Support booking" : "doubt"} on "${form.topic}" to FETA mentors.`}
        confirmLabel="Submit Request"
        destructive={false}
        onConfirm={async () => {
          const res = await learning.createSupportTicket({
            courseId: form.courseId,
            lessonId: form.lessonId || undefined,
            type: form.type,
            topic: form.topic.trim(),
            message: form.message.trim(),
            preferredDate: (form.type === "extended_support" && form.preferredDate) || undefined,
          });
          setConfirmOpen(false);
          if (!res.ok) return toast.error(res.error.message);
          setForm({ ...form, type: "doubt", lessonId: "", topic: "", message: "", preferredDate: "" });
          toast.success("Support request submitted! Mentors will respond shortly.");
        }}
      />
    </>
  );
}

export default function StudentSupportPage() {
  // Content renders inside AppShell, i.e. only after the saved browser state has loaded.
  return (
    <>
      <Suspense fallback={null}>
        <StudentSupportKeyed />
      </Suspense>
    </>
  );
}
