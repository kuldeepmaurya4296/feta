"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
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
import { useLMS } from "@/context/LMSContext";
import { CourseDeliveryMode, PaymentMode } from "@/data";
import { formatDate, formatINR } from "@/lib/utils";

const offlineFeePlans = [
  {
    id: "zero",
    amount: 0,
    title: "₹0 — Register Now, Pay Later",
    desc: "Reserve your classroom seat with zero upfront fee. Pay course fees when your batch starts.",
    badge: "Recommended",
  },
  {
    id: "booking",
    amount: 1000,
    title: "₹1,000 — Seat Booking Deposit",
    desc: "Lock your seat & reserve your priority classroom study kit immediately.",
  },
  {
    id: "installment",
    amount: 5000,
    title: "₹5,000 — 1st Installment",
    desc: "Pay 1st installment now and remaining fee mid-course.",
  },
  {
    id: "full",
    amount: 19500,
    title: "Full Course Fee",
    desc: "Complete one-time payment for the entire program.",
  },
];

function DetailedStudentRegistrationContent() {
  const router = useRouter();
  const { batches, courses, students, registerStudent, setActiveStudentId } = useLMS();
  const searchParams = useSearchParams();
  const programParam = searchParams.get("program");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const publishedCourses = courses.filter((c) => c.published);
  const [deliveryMode, setDeliveryMode] = useState<CourseDeliveryMode>("offline");

  const modeCourses = publishedCourses.filter(
    (c) => c.deliveryMode === deliveryMode
  );
  // ?program=<id or slug> comes from the "Register" buttons on program pages.
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    publishedCourses.find((c) => c._id === programParam || c.slug === programParam)?._id ||
      modeCourses[0]?._id ||
      publishedCourses[0]?._id ||
      ""
  );

  // Only batches that teach the chosen program (and haven't finished) are offered.
  const batchesForCourse = (courseId: string) => {
    const open = batches.filter((b) => b.status !== "completed");
    const matching = open.filter((b) => (b.assignedCourseIds || []).includes(courseId));
    return matching.length ? matching : open;
  };
  const [phoneError, setPhoneError] = useState("");

  const selectedCourse =
    modeCourses.find((c) => c._id === selectedCourseId) ||
    modeCourses[0] ||
    publishedCourses[0];

  const totalCourseFee = selectedCourse?.offerPrice || 14500;
  const [selectedPlan, setSelectedPlan] = useState("zero");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("UPI");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    dob: "",
    gender: "Prefer not to say",
    city: "Bhopal",
    address: "",
    education: "",
    currentRole: "Student",
    careerGoal: "Start an eCommerce Business",
    guardianName: "",
    guardianPhone: "",
    batchId: batchesForCourse(selectedCourseId)[0]?._id || "",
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
  const selectedBatch = batches.find((b) => b._id === form.batchId) || batches[0];

  const chooseCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    setForm((f) => ({ ...f, batchId: batchesForCourse(courseId)[0]?._id || "" }));
  };

  const handleModeChange = (mode: CourseDeliveryMode) => {
    setDeliveryMode(mode);
    const first = publishedCourses.find((c) => c.deliveryMode === mode);
    if (first) chooseCourse(first._id);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !selectedCourse) {
      toast.error("Please fill in your name, phone number, and course.");
      return;
    }
    const digits = form.phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setPhoneError("Enter a 10-digit mobile number");
      toast.error("Please enter a valid 10-digit mobile number.");
      document.getElementById("reg-phone")?.focus();
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      toast.error("Please enter a valid email address.");
      return;
    }
    const duplicate = students.find(
      (s) =>
        s.phone.replace(/\D/g, "").slice(-10) === digits ||
        (form.email.trim() && s.email.toLowerCase() === form.email.trim().toLowerCase())
    );
    if (duplicate) {
      setPhoneError(`Already registered (${duplicate.rollNo})`);
      toast.error(`Already registered with Roll No ${duplicate.rollNo}. Please Sign In instead.`);
      return;
    }
    if (deliveryMode === "offline" && selectedBatch) {
      const enrolledCount = students.filter((s) => s.batchId === selectedBatch._id).length;
      if (enrolledCount >= selectedBatch.capacity) {
        toast.error(`${selectedBatch.name} is currently full. Please select another batch.`);
        return;
      }
    }
    setPhoneError("");
    setConfirmOpen(true);
  };

  const executeRegistration = () => {
    if (!selectedCourse) return;
    const { student } = registerStudent({
      ...form,
      name: form.name.trim(),
      email:
        form.email.trim() ||
        `${form.name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      education: form.education || "Graduate",
      courseId: selectedCourse._id,
      totalFee: totalCourseFee,
      initialPayment,
      paymentMode,
    });
    setConfirmOpen(false);
    setActiveStudentId(student._id);
    toast.success(`Registration confirmed! Roll No: ${student.rollNo}`);
    setCelebration({
      open: true,
      name: student.name,
      rollNo: student.rollNo,
      paid: initialPayment,
      pending: remainingDue,
      mode: deliveryMode,
      courseTitle: selectedCourse.title,
    });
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
                  <button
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
                  </button>

                  {publishedCourses.some((c) => c.deliveryMode === "online") && (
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
                        <p className="font-bold text-sm">Online Self-Paced Course</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Pay complete course fee upfront & unlock all videos, PDFs, and quizzes instantly.
                        </p>
                      </div>
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Select Course *</label>
                    <Select
                      value={selectedCourse?._id || ""}
                      onChange={(e) => chooseCourse(e.target.value)}
                    >
                      {modeCourses.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.title} — {formatINR(c.offerPrice)}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {deliveryMode === "offline" && (
                    <div>
                      <label className="text-xs font-semibold">Preferred Classroom Batch</label>
                      <Select
                        value={form.batchId}
                        onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                      >
                        {batchesForCourse(selectedCourse?._id || "").map((b) => {
                          const count = students.filter((s) => s.batchId === b._id).length;
                          const seatsLeft = Math.max(0, b.capacity - count);
                          return (
                            <option key={b._id} value={b._id} disabled={seatsLeft === 0}>
                              {b.name} ({formatDate(b.startDate)} · {seatsLeft > 0 ? `${seatsLeft} seats left` : "Full"})
                            </option>
                          );
                        })}
                      </Select>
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
                    <Input
                      required
                      placeholder="e.g. Mohd Zaid Khan"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">WhatsApp / Phone *</label>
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
                    <label className="text-xs font-semibold">Email Address</label>
                    <Input
                      type="email"
                      placeholder="name@example.com"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Date of Birth</label>
                    <Input
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Gender</label>
                    <Select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">City / State</label>
                    <Input
                      placeholder="Bhopal, MP"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Full Address</label>
                    <Input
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
                    <Input
                      placeholder="e.g. B.Com / BBA / 12th Pass"
                      value={form.education}
                      onChange={(e) => setForm({ ...form, education: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Current Status</label>
                    <Select
                      value={form.currentRole}
                      onChange={(e) => setForm({ ...form, currentRole: e.target.value })}
                    >
                      <option value="Student">College Student</option>
                      <option value="Job Seeker">Job Seeker / Fresher</option>
                      <option value="Working Professional">Working Professional</option>
                      <option value="Business Owner">Business Owner / Entrepreneur</option>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold">Parent / Guardian Name</label>
                    <Input
                      placeholder="Guardian full name"
                      value={form.guardianName}
                      onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">Guardian Phone</label>
                    <Input
                      placeholder="+91 98..."
                      value={form.guardianPhone}
                      onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold">Learning Goal</label>
                  <Textarea
                    placeholder="What do you want to achieve?"
                    value={form.careerGoal}
                    onChange={(e) => setForm({ ...form, careerGoal: e.target.value })}
                  />
                </div>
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
                      Online Course — Complete Fee Required Upfront ({formatINR(totalCourseFee)})
                    </p>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      Online self-paced courses require full payment at registration to immediately unlock all modules, videos, and quizzes.
                    </p>
                  </div>
                )}

                {initialPayment > 0 && (
                  <div>
                    <label className="text-xs font-semibold">Payment Mode</label>
                    <Select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                      className="mt-1"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      {deliveryMode === "offline" && (
                        <option value="Cash">Cash at Center</option>
                      )}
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
                  {deliveryMode}
                </Badge>
              </div>

              <div className="space-y-2.5 text-xs border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Course</span>
                  <span className="font-bold text-right">{selectedCourse?.title}</span>
                </div>
                {deliveryMode === "offline" && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Batch</span>
                    <span className="font-bold">{selectedBatch?.code}</span>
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

              <Button type="submit" size="lg" className="w-full">
                {initialPayment === 0
                  ? "Complete ₹0 Offline Registration"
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
            : `Your ${celebration.mode} enrollment is confirmed and unlocked!`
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

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm FETA Admission?"
        description={`Enroll ${form.name || "student"} in ${selectedCourse?.title || "program"} (${selectedBatch?.name || "batch"}) — Paid Now: ${formatINR(initialPayment)}, Pay Later: ${formatINR(remainingDue)}.`}
        confirmLabel="Confirm & Generate Roll No"
        onConfirm={executeRegistration}
      />
    </div>
  );
}

export default function DetailedStudentRegistrationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading registration form...</div>}>
      <DetailedStudentRegistrationContent />
    </Suspense>
  );
}
