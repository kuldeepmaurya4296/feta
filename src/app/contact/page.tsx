"use client";

import { useState } from "react";
import Link from "next/link";
import { MapPin, Phone, Send } from "lucide-react";
import { toast } from "sonner";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { FieldError } from "@/components/shared/FieldError";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { COUNSELLING_HOURS } from "@/data";
import { validateEmail, validateIndianPhone, validateRequired } from "@/lib/validation";

export default function ContactPage() {
  const { academy } = useLMS();
  const { people } = useServices();
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      name: validateRequired(form.name, "Full name"),
      phone: validateIndianPhone(form.phone),
      email: validateEmail(form.email, false),
      message: validateRequired(form.message, "Message"),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    const res = await people.submitEnquiry({
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      message: form.message.trim(),
    });
    if (!res.ok) return toast.error(res.error.message);
    setSent(true);
    setForm({ name: "", phone: "", email: "", message: "" });
    toast.success("Enquiry submitted! Our admissions counselor will reach out soon.");
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Contact {academy.shortName} Admissions
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Have a question about our courses, batches or fees? Reach out below.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-12">
          <Card className="md:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">{academy.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>{academy.city}, India</span>
              </div>
              {academy.helpline && (
                <div className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <a
                    href={`tel:${academy.helpline.replace(/[^\d+]/g, "")}`}
                    className="font-mono font-bold text-slate-900 hover:text-teal-600 dark:text-white"
                  >
                    {academy.helpline}
                  </a>
                </div>
              )}
              <p className="text-xs text-slate-500">
                Walk-in counselling is available {COUNSELLING_HOURS}.
              </p>
            </CardContent>
          </Card>

          <Card className="md:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Send an Enquiry</CardTitle>
            </CardHeader>
            <CardContent>
              {sent ? (
                <div className="space-y-3 py-4 text-center">
                  <p className="text-sm font-bold text-emerald-600">
                    Thank you! Your message has been received.
                  </p>
                  <Button size="sm" variant="outline" onClick={() => setSent(false)}>
                    Send Another Message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  <div>
                    <label htmlFor="c-name" className="text-xs font-semibold">Full Name *</label>
                    <Input
                      id="c-name"
                      value={form.name}
                      aria-invalid={errors.name ? true : undefined}
                      onChange={(e) => {
                        setForm({ ...form, name: e.target.value });
                        if (errors.name) setErrors({ ...errors, name: null });
                      }}
                      placeholder="Your full name"
                    />
                    <FieldError message={errors.name} />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="c-phone" className="text-xs font-semibold">Phone *</label>
                      <Input
                        id="c-phone"
                        type="tel"
                        inputMode="numeric"
                        value={form.phone}
                        aria-invalid={errors.phone ? true : undefined}
                        onChange={(e) => {
                          setForm({ ...form, phone: e.target.value });
                          if (errors.phone) setErrors({ ...errors, phone: null });
                        }}
                        placeholder="+91 98765 43210"
                      />
                      <FieldError message={errors.phone} />
                    </div>
                    <div>
                      <label htmlFor="c-email" className="text-xs font-semibold">Email</label>
                      <Input
                        id="c-email"
                        type="email"
                        value={form.email}
                        aria-invalid={errors.email ? true : undefined}
                        onChange={(e) => {
                          setForm({ ...form, email: e.target.value });
                          if (errors.email) setErrors({ ...errors, email: null });
                        }}
                        placeholder="you@example.com"
                      />
                      <FieldError message={errors.email} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="c-msg" className="text-xs font-semibold">Message *</label>
                    <Textarea
                      id="c-msg"
                      rows={4}
                      value={form.message}
                      aria-invalid={errors.message ? true : undefined}
                      onChange={(e) => {
                        setForm({ ...form, message: e.target.value });
                        if (errors.message) setErrors({ ...errors, message: null });
                      }}
                      placeholder="Which program or batch are you interested in?"
                    />
                    <FieldError message={errors.message} />
                  </div>
                  <Button type="submit" className="w-full">
                    <Send className="h-4 w-4" /> Submit Enquiry
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ← Back to Home
        </Link>
      </main>
    </div>
  );
}
