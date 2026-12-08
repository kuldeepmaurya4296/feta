"use client";

import { useState } from "react";
import { Calendar, LifeBuoy, MessageSquarePlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FieldError } from "@/components/shared/FieldError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { validateRequired } from "@/lib/validation";
import { toast } from "sonner";

export default function StudentSupportPage() {
  const { activeStudent, supportTickets, getStudentCourseIds, createSupportTicket } = useLMS();
  const primaryCourseId = getStudentCourseIds(activeStudent._id)[0] || "course_03_expert";
  const myTickets = supportTickets.filter((t) => t.studentId === activeStudent._id);

  const [form, setForm] = useState({
    type: "doubt" as "doubt" | "extended_support",
    topic: "",
    message: "",
    preferredDate: "",
  });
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
    <AppShell portal="student">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Extended Support &amp; Doubt Resolution
          </h1>
          <p className="text-sm text-slate-500">
            Ask a curriculum doubt or book your 1-on-1 Extended Support session (Course 03 Days 82–89).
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
                  <Select
                    value={form.type}
                    onChange={(e) =>
                      setForm({ ...form, type: e.target.value as "doubt" | "extended_support" })
                    }
                  >
                    <option value="doubt">Topic / Classroom Doubt</option>
                    <option value="extended_support">1-on-1 Extended Support Slot</option>
                  </Select>
                </div>

                <div>
                  <label className="text-xs font-semibold">Topic *</label>
                  <Input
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
                    <Input
                      type="date"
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
                  <Textarea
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
            <CardHeader>
              <CardTitle>My Support History ({myTickets.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {myTickets.length === 0 ? (
                <p className="text-xs text-slate-500">No support requests or doubts submitted yet.</p>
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
        onConfirm={() => {
          createSupportTicket({
            studentId: activeStudent._id,
            courseId: primaryCourseId,
            type: form.type,
            topic: form.topic.trim(),
            message: form.message.trim(),
            preferredDate: form.preferredDate || undefined,
          });
          setConfirmOpen(false);
          setForm({ type: "doubt", topic: "", message: "", preferredDate: "" });
          toast.success("Support request submitted! Mentors will respond shortly.");
        }}
      />
    </AppShell>
  );
}
