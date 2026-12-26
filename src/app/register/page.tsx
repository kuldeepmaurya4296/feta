"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RegistrationCodeDialog } from "@/components/shared/RegistrationCodeDialog";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Gift,
  GraduationCap,
  Laptop,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConsentCheckbox, makeConsent } from "@/components/shared/ConsentCheckbox";
import { IdProofPicker, type IdProofDraft } from "@/components/shared/IdProofPicker";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import {
  CURRENT_STATUS_OPTIONS,
  Course,
  CourseDeliveryMode,
  DEFAULT_CAREER_GOAL,
  FORMAT_LABEL,
  GENDER_OPTIONS,
  ONLINE_PAYMENT_MODES,
  PaymentMode,
  getCourseFormat,
  openBatchesForCourse,
  requiresAttendance,
  seatsTaken,
  isOfflineCourse,
} from "@/data";
import { formatDate, formatINR } from "@/lib/utils";
import { findDuplicateStudent, validateEmail, validateIndianPhone } from "@/lib/validation";

/** The register page groups courses as offline classroom or online (live and recorded). */
const courseMode = (c: Course): CourseDeliveryMode => (isOfflineCourse(c) ? "offline" : "online");


/** Waits for the saved browser data, so courses and batches edited by admin are the ones offered. */
function RegistrationGate() {
  const { hydrated } = useLMS();
  const program = useSearchParams().get("program") ?? "";
  if (!hydrated) {
    return (
      <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950" aria-busy="true">
        <PublicNavbar />
        <p className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500 sm:px-6">Loading registration form...</p>
      </div>
    );
  }
  return <DetailedStudentRegistrationContent key={program} programParam={program} />;
}

function DetailedStudentRegistrationContent({ programParam }: { programParam: string }) {
  const router = useRouter();
  const { academy, batches, courses, students, landing, enrollments } = useLMS();
  const { enrollment, auth, payments } = useServices();
  const [submitting, setSubmitting] = useState(false);
  // Offline classroom fee choices (text from Website CMS → Landing Text). Online payment is always
  // the full fee; part payments (installments) are taken at the centre only.
  const offlineFeePlans = [
    { id: "zero", amount: 0, title: landing.feePlans.payLaterTitle, desc: landing.feePlans.payLaterText, badge: landing.feePlans.payLaterBadge },
    { id: "full", amount: 0, title: "Full Course Fee", desc: landing.feePlans.fullText, badge: "" },
  ];
  const [confirmOpen, setConfirmOpen] = useState(false);

  const publishedCourses = courses.filter((c) => c.published);
  const matchedProgram = programParam
    ? publishedCourses.find((c) => c._id === programParam || c.slug === programParam)
    : undefined;
  const [deliveryMode, setDeliveryMode] = useState<CourseDeliveryMode>(
    matchedProgram ? courseMode(matchedProgram) : publishedCourses.some((c) => isOfflineCourse(c)) ? "offline" : "online"
  );

  const modeCourses = publishedCourses.filter(
    (c) => courseMode(c) === deliveryMode
  );
  // ?program=<id or slug> comes from the "Register" buttons on program pages.
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    matchedProgram?._id ||
      modeCourses[0]?._id ||
      publishedCourses[0]?._id ||
      ""
  );

  // Classroom and live courses meet in a batch; recorded courses have none.
  const batchesFor = (course?: Course) =>
    course && requiresAttendance(course) ? openBatchesForCourse(batches, course._id) : [];
  const seatsLeft = (batch: (typeof batches)[number]) =>
    Math.max(0, batch.capacity - seatsTaken(students, enrollments, batch._id));
  const firstOpenBatch = (course?: Course) => batchesFor(course).find((b) => seatsLeft(b) > 0)?._id ?? "";
  const [phoneError, setPhoneError] = useState("");
  const [guardianPhoneError, setGuardianPhoneError] = useState("");
  const [idProof, setIdProof] = useState<IdProofDraft | null>(null);
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState("");

  const selectedCourse =
    modeCourses.find((c) => c._id === selectedCourseId) ||
    modeCourses[0] ||
    publishedCourses[0];

  const totalCourseFee = selectedCourse?.offerPrice ?? 0;
  const needsBatch = Boolean(selectedCourse && requiresAttendance(selectedCourse));
  const courseBatches = batchesFor(selectedCourse);
  const [selectedPlan, setSelectedPlan] = useState("zero");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("UPI");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    dob: "",
    gender: GENDER_OPTIONS[GENDER_OPTIONS.length - 1],
    city: academy.city.split(",")[0],
    address: "",
    education: "",
    currentRole: CURRENT_STATUS_OPTIONS[0].value,
    careerGoal: DEFAULT_CAREER_GOAL,
    guardianName: "",
    guardianPhone: "",
    batchId: firstOpenBatch(selectedCourse),
  });

  const [celebration, setCelebration] = useState<{
    open: boolean;
    name: string;
    rollNo: string;
    paid: number;
    pending: number;
    mode: CourseDeliveryMode;
    courseTitle: string;
  }>({
    open: false,
    name: "",
    rollNo: "",
    paid: 0,
    pending: 0,
    mode: "offline",
    courseTitle: "",
  });

  const initialPayment =
    deliveryMode === "online"
      ? totalCourseFee
      : selectedPlan === "full"
      ? totalCourseFee
      : offlineFeePlans.find((p) => p.id === selectedPlan)?.amount ?? 0;

  const remainingDue = Math.max(0, totalCourseFee - initialPayment);
  const selectedBatch = needsBatch ? courseBatches.find((b) => b._id === form.batchId) : undefined;

  const chooseCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    setForm((f) => ({ ...f, batchId: firstOpenBatch(courses.find((c) => c._id === courseId)) }));
  };

  const handleModeChange = (mode: CourseDeliveryMode) => {
    setDeliveryMode(mode);
    const first = publishedCourses.find((c) => courseMode(c) === mode);
    if (first) chooseCourse(first._id);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !selectedCourse) {
      toast.error("Please fill in your name, phone number, and course.");
      return;
    }
    if (validateIndianPhone(form.phone)) {
      setPhoneError("Enter a 10-digit mobile number");
      toast.error("Please enter a valid 10-digit mobile number.");
      document.getElementById("reg-phone")?.focus();
      return;
    }
    // Email is required online: the registration code is sent to it.
    const emailError = validateEmail(form.email, true);
    if (emailError) {
      toast.error(emailError);
      document.getElementById("reg-email")?.focus();
      return;
    }
    if (form.guardianPhone.trim() && validateIndianPhone(form.guardianPhone)) {
      setGuardianPhoneError("Enter a 10-digit mobile number or leave it blank");
      toast.error("Please check the guardian phone number.");
      document.getElementById("reg-guardian-phone")?.focus();
      return;
    }
    const duplicate = findDuplicateStudent(students, form.phone, form.email);
    if (duplicate) {
      setPhoneError(`Already registered (${duplicate.rollNo})`);
      toast.error(`Already registered with Roll No ${duplicate.rollNo}. Please Sign In instead.`);
      return;
    }
    if (selectedBatch && seatsLeft(selectedBatch) === 0) {
      toast.error(`${selectedBatch.name} is currently full. Please select another batch.`);
      return;
    }
    if (!consent) {
      setConsentError("Please agree to the terms and privacy policy to register.");
      document.getElementById("reg-consent")?.focus();
      return;
    }
    setPhoneError("");
    setConfirmOpen(true);
  };

  /** Returns an error to show in the code dialog (wrong code), or null when the dialog can close. */
  const executeRegistration = async (contactCode: string): Promise<string | null> => {
    if (!selectedCourse || submitting) return null;
    setSubmitting(true);
    const res = await enrollment.register({
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      education: form.education.trim(),
      batchId: selectedBatch?._id ?? "",
      courseId: selectedCourse._id,
      totalFee: totalCourseFee,
      initialPayment,
      paymentMode,
      consent: makeConsent("self"),
      idProof: idProof ?? undefined,
      channel: "online",
      contactCode,
    });
    setSubmitting(false);
    if (!res.ok) {
      if (res.error.field === "code") return res.error.message;
      setConfirmOpen(false);
      if (res.error.field === "phone") setPhoneError(res.error.message);
      toast.error(res.error.message);
      return null;
    }
    const { student } = res.data;
    setConfirmOpen(false);
    await auth.signInAfterRegistration(student._id);
    toast.success(`Registration confirmed! Roll No: ${student.rollNo}`);
    // With payments on the API the fee is paid now through checkout, after the place is reserved.
    let paid = initialPayment;
    if (res.data.paymentPending) {
      const p = requiresAttendance(selectedCourse)
        ? await payments.payFullOnline({ courseId: selectedCourse._id, mode: paymentMode })
        : await payments.purchaseCourse({ courseId: selectedCourse._id, paymentMode });
      const payment = p.ok ? ("payment" in p.data ? p.data.payment : p.data) : null;
      paid = payment?.status === "success" ? payment.amount : 0;
      if (!paid) {
        toast.info(
          requiresAttendance(selectedCourse)
            ? "Your seat is reserved. Pay the fee from Fees & Payments when you're ready."
            : "You're registered. Buy the course from Explore Courses to start learning."
        );
      }
    }
    setCelebration({
      open: true,
      name: student.name,
      rollNo: student.rollNo,
      paid,
      pending: Math.max(0, totalCourseFee - paid),
      mode: deliveryMode,
      courseTitle: selectedCourse.title,
    });
    return null;
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950">
      <PublicNavbar />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-8">
          <Badge>
            <Sparkles className="h-3 w-3" /> FETA Student Admission Form
          </Badge>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Detailed Student Registration
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Choose <span className="font-bold text-teal-600">Offline Classroom</span> (₹0 initial fee, pay later when batch starts) or{" "}
            <span className="font-bold text-slate-900 dark:text-white">Online Course</span> (full fee upfront with instant access).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6">
            {/* Step 0: Course Type (Offline vs Online) */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  1. Select Course Mode & Program
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {publishedCourses.some((c) => isOfflineCourse(c)) && <button
                    type="button"
                    onClick={() => handleModeChange("offline")}
                    className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                      deliveryMode === "offline"
                        ? "border-teal-600 bg-teal-50/80 shadow-sm dark:bg-teal-950/40"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-800"
                    }`}
                  >
                    <div className="rounded-xl bg-teal-600 p-2.5 text-white shrink-0">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-bold text-sm">Offline Classroom Program</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Register with <strong className="text-teal-700 dark:text-teal-300">₹0 fee</strong> & pay course fees later when batch starts.
                      </p>
                    </div>
                  </button>}

                  {publishedCourses.some((c) => !isOfflineCourse(c)) && (
                    <button
                      type="button"
                      onClick={() => handleModeChange("online")}
                      className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                        deliveryMode === "online"
                          ? "border-teal-600 bg-teal-50/80 shadow-sm dark:bg-teal-950/40"
                          : "border-slate-200 hover:bg-slate-50 dark:border-slate-800"
                      }`}
                    >
                      <div className="rounded-xl bg-slate-900 p-2.5 text-white shrink-0 dark:bg-teal-500 dark:text-slate-950">
                        <Laptop className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm">Online Course</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Recorded or live online. Pay the complete fee upfront and start in your student portal right away.
                        </p>
                      </div>
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Select Course *</label>
                    <Select aria-label="Select Course"
                      value={selectedCourse?._id || ""}
                      onChange={(e) => chooseCourse(e.target.value)}
                    >
                      {modeCourses.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.title} — {c.offerPrice === 0 ? "Free" : formatINR(c.offerPrice)}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {needsBatch && (
                    <div>
                      <label className="text-xs font-semibold" htmlFor="reg-batch">
                        {selectedCourse && getCourseFormat(selectedCourse) === "live"
                          ? "Preferred Live Batch"
                          : "Preferred Classroom Batch"}
                      </label>
                      {courseBatches.length > 0 ? (
                        <Select
                          id="reg-batch"
                          value={form.batchId}
                          onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                        >
                          {!form.batchId && <option value="">All batches are full</option>}
                          {courseBatches.map((b) => (
                            <option key={b._id} value={b._id} disabled={seatsLeft(b) === 0}>
                              {b.name} ({formatDate(b.startDate)} · {seatsLeft(b) > 0 ? `${seatsLeft(b)} seats left` : "Full"})
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <p className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                          The next batch is being planned. We will call you to confirm your batch and timing.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Section 2: Personal Details */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <User className="h-4 w-4 text-teal-600" /> 2. Personal Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Full Name *</label>
                    <Input aria-label="Full Name"
                      required
                      placeholder="e.g. Mohd Zaid Khan"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="text-xs font-semibold">WhatsApp / Phone *</label>
                    <Input
                      id="reg-phone"
                      required
                      type="tel"
                      inputMode="numeric"
                      placeholder="+91 98765 43210"
                      value={form.phone}
                      onChange={(e) => {
                        setPhoneError("");
                        setForm({ ...form, phone: e.target.value });
                      }}
                      aria-invalid={phoneError ? true : undefined}
                    />
                    {phoneError && (
                      <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                        {phoneError}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="reg-email" className="text-xs font-semibold">Email Address *</label>
                    <Input
                      id="reg-email"
                      required
                      type="email"
                      placeholder="name@example.com"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Date of Birth</label>
                    <Input aria-label="Date of Birth"
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Gender</label>
                    <Select aria-label="Gender"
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
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">City / State</label>
                    <Input aria-label="City / State"
                      placeholder="Bhopal, MP"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Full Address</label>
                    <Input aria-label="Full Address"
                      placeholder="House/Street, Locality"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Section 3: Academic & Guardian */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GraduationCap className="h-4 w-4 text-teal-600" /> 3. Academic & Guardian Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Highest Qualification</label>
                    <Input aria-label="Highest Qualification"
                      placeholder="e.g. B.Com / BBA / 12th Pass"
                      value={form.education}
                      onChange={(e) => setForm({ ...form, education: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Current Status</label>
                    <Select aria-label="Current Status"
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
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Parent / Guardian Name</label>
                    <Input aria-label="Parent / Guardian Name"
                      placeholder="Guardian full name"
                      value={form.guardianName}
                      onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-guardian-phone" className="text-xs font-semibold">Guardian Phone</label>
                    <Input
                      id="reg-guardian-phone"
                      type="tel"
                      inputMode="numeric"
                      placeholder="+91 98..."
                      value={form.guardianPhone}
                      onChange={(e) => {
                        setGuardianPhoneError("");
                        setForm({ ...form, guardianPhone: e.target.value });
                      }}
                      aria-invalid={guardianPhoneError ? true : undefined}
                    />
                    {guardianPhoneError && (
                      <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                        {guardianPhoneError}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold">Learning Goal</label>
                  <Textarea aria-label="Learning Goal"
                    placeholder="What do you want to achieve?"
                    value={form.careerGoal}
                    onChange={(e) => setForm({ ...form, careerGoal: e.target.value })}
                  />
                </div>
                <IdProofPicker
                  idPrefix="reg-id"
                  value={idProof}
                  onChange={setIdProof}
                  hint="Optional now. A photo or PDF (under 700 KB) of the front side, or bring it to the centre."
                />
              </CardContent>
            </Card>

            {/* Section 4: Fee Plan */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CreditCard className="h-4 w-4 text-teal-600" /> 4. Fee Payment Option
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {deliveryMode === "offline" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {offlineFeePlans.map((plan) => {
                      const active = selectedPlan === plan.id;
                      const displayAmount =
                        plan.id === "full" ? totalCourseFee : plan.amount;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlan(plan.id)}
                          className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                            active
                              ? "border-teal-600 bg-teal-50/70 shadow-sm dark:bg-teal-950/40"
                              : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-slate-900 dark:text-white">
                              {plan.id === "full"
                                ? `${formatINR(displayAmount)} — Full Course Fee`
                                : plan.title}
                            </span>
                            {plan.badge && <Badge variant="default">{plan.badge}</Badge>}
                          </div>
                          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                            {plan.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 text-xs dark:border-teal-900 dark:bg-teal-950/40">
                    <p className="font-bold text-sm text-teal-800 dark:text-teal-200">
                      {totalCourseFee === 0
                        ? "This course is free"
                        : `Online Course — Complete Fee Required Upfront (${formatINR(totalCourseFee)})`}
                    </p>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      {totalCourseFee === 0
                        ? "Nothing to pay. The course opens as soon as you register."
                        : "Online courses need the full fee at registration. The course opens in your student portal right after."}
                    </p>
                  </div>
                )}

                {initialPayment > 0 && (
                  <div>
                    <label className="text-xs font-semibold">Payment Mode</label>
                    <Select aria-label="Payment Mode"
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                      className="mt-1"
                    >
                      {ONLINE_PAYMENT_MODES.map(({ mode }) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sticky Summary Card */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold">Admission Summary</h2>
                <Badge variant={deliveryMode === "offline" ? "default" : "navy"} className="uppercase">
                  {selectedCourse ? FORMAT_LABEL[getCourseFormat(selectedCourse)] : deliveryMode}
                </Badge>
              </div>

              <div className="space-y-2.5 text-xs border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Course</span>
                  <span className="font-bold text-right">{selectedCourse?.title}</span>
                </div>
                {needsBatch && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Batch</span>
                    <span className="font-bold">{selectedBatch?.code ?? "To be confirmed"}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Course Fee</span>
                  <span className="font-bold">{formatINR(totalCourseFee)}</span>
                </div>
                <div className="flex justify-between text-teal-600 font-bold">
                  <span>Payable Now</span>
                  <span>{formatINR(initialPayment)}</span>
                </div>
                <div className="flex justify-between text-slate-700 dark:text-slate-200 font-bold">
                  <span>Payable Later (Batch Start)</span>
                  <span>{formatINR(remainingDue)}</span>
                </div>
              </div>

              {deliveryMode === "offline" && (
                <div className="flex items-center gap-3 rounded-2xl bg-teal-50/80 p-3.5 text-xs dark:bg-teal-950/40">
                  <Gift className="h-5 w-5 shrink-0 text-teal-600" />
                  <span>
                    <strong className="text-teal-800 dark:text-teal-200">
                      Priority Classroom Seat & Study Kit
                    </strong>{" "}
                    included with your offline batch registration!
                  </span>
                </div>
              )}

              <div className="space-y-1.5 text-[11px] text-slate-500">
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" /> Instant Roll Number generated
                </p>
                <p className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />{" "}
                  {deliveryMode === "offline"
                    ? "Pay remaining course fee anytime from Student Portal"
                    : "Instant full course unlock after payment"}
                </p>
              </div>

              <ConsentCheckbox
                id="reg-consent"
                checked={consent}
                onChange={(v) => {
                  setConsent(v);
                  if (v) setConsentError("");
                }}
                error={consentError}
              />

              <Button type="submit" size="lg" className="w-full">
                {initialPayment === 0
                  ? "Complete ₹0 Registration"
                  : `Register & Pay ${formatINR(initialPayment)}`}
              </Button>
            </div>
          </div>
        </form>
      </main>

      <CelebrationModal
        open={celebration.open}
        onOpenChange={(v) => setCelebration((c) => ({ ...c, open: v }))}
        title={`Welcome to FETA, ${celebration.name}!`}
        subtitle={
          celebration.mode === "offline" && celebration.paid === 0
            ? "Your offline seat is reserved with ₹0 registration fee! Pay course fees later when the batch starts."
            : "Your enrollment is confirmed. Open your student portal to start."
        }
        badgeText={
          celebration.mode === "offline"
            ? "Offline Admission Confirmed"
            : "Online Course Unlocked"
        }
        details={[
          { label: "Roll Number", value: celebration.rollNo },
          { label: "Course", value: celebration.courseTitle },
          { label: "Paid Now", value: formatINR(celebration.paid) },
          { label: "Pay Later", value: formatINR(celebration.pending) },
        ]}
        ctaLabel="Open My Student Portal"
        onCtaClick={() => router.push("/student")}
      />

      <RegistrationCodeDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm FETA Admission?"
        description={`Enroll ${form.name || "student"} in ${selectedCourse?.title || "program"}${needsBatch ? ` (${selectedBatch?.name ?? "batch to be confirmed"})` : ""} — Paid Now: ${formatINR(initialPayment)}, Pay Later: ${formatINR(remainingDue)}.`}
        email={form.email}
        phone={form.phone}
        confirmLabel="Confirm & Generate Roll No"
        onConfirm={executeRegistration}
      />
    </div>
  );
}

export default function DetailedStudentRegistrationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading registration form...</div>}>
      <RegistrationGate />
    </Suspense>
  );
}
