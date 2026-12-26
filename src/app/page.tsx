"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowRight, CheckCircle2, PlayCircle } from "lucide-react";
import { ConsentCheckbox, makeConsent } from "@/components/shared/ConsentCheckbox";
import { useLMS } from "@/context/LMSContext";
import { useServices } from "@/services";
import { Course, openBatchesForCourse, seatsTaken, isOfflineCourse } from "@/data";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { RegistrationCodeDialog } from "@/components/shared/RegistrationCodeDialog";
import { toast } from "sonner";
import { ReelsCarousel } from "@/components/landing/ReelsCarousel";
import { AcademyBanner } from "@/components/landing/AcademyBanner";
import { LANDING_ICONS } from "@/components/landing/landingIcons";
import {
  InteractiveFaqSection,
  InteractiveMethodologySection,
} from "@/components/landing/InteractiveShowcase";
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn, formatDate, formatINR } from "@/lib/utils";
import { findDuplicateStudent, validateEmail, validateIndianPhone } from "@/lib/validation";
import { useCategoryName } from "@/hooks/useCategoryName";

export default function LandingPage() {
  const router = useRouter();
  const {
    courses,
    modules,
    batches,
    students,
    roadmap,
    academy,
    landing,
    getSyllabus,
    isStudentEnrolledInCourse,
    activeStudent,
    role,
    getStudentBatch,
    enrollments,
  } = useLMS();
  const { enrollment, auth } = useServices();
  const heroConfig = landing.hero;
  const categoryOf = useCategoryName();
  const [roadmapCourseId, setRoadmapCourseId] = useState("");
  const [confirmEnrollOpen, setConfirmEnrollOpen] = useState(false);
  const publishedCourses = courses.filter((c) => c.published);
  const fillLanding = (text: string) =>
    text.replaceAll("{count}", String(publishedCourses.length)).replaceAll("{academy}", academy.shortName);
  // Roadmap shows the picked course, else the flagship, else the first published course.
  const roadmapCourse =
    publishedCourses.find((c) => c._id === roadmapCourseId) ??
    publishedCourses.find((c) => c.isFlagship) ??
    publishedCourses[0];
  const prefersReducedMotion = useReducedMotion();
  const brandTitle = heroConfig.badgeText || academy.name;
  const brandWords = brandTitle.split(" ");
  const taglineWords = (
    heroConfig.tagline || "Learn Practically. Build Your E-Commerce Future."
  ).split(" ");
  const liveRoadmap = [...roadmap]
    .filter((r) => r.published)
    .sort((a, b) => a.order - b.order);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroBgY = useTransform(heroScroll, [0, 1], ["0%", "22%"]);
  const heroBgScale = useTransform(heroScroll, [0, 1], [1.05, 1.15]);
  const heroContentY = useTransform(heroScroll, [0, 1], ["0%", "14%"]);
  const heroContentOpacity = useTransform(heroScroll, [0, 0.85], [1, 0.15]);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [checkoutCourse, setCheckoutCourse] = useState<Course | null>(null);
  const [celebration, setCelebration] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    badge: string;
    details: { label: string; value: string }[];
  }>({
    open: false,
    title: "",
    subtitle: "",
    badge: "",
    details: [],
  });

  // Quick enrol only reserves a classroom seat with ₹0. Paying the full fee and online courses use /register.
  const seatCourses = publishedCourses.filter((c) => isOfflineCourse(c));
  const seatsLeft = (batch: (typeof batches)[number]) => batch.capacity - seatsTaken(students, enrollments, batch._id);
  const firstOpenBatch = (courseId: string) =>
    openBatchesForCourse(batches, courseId).find((b) => seatsLeft(b) > 0)?._id ?? "";
  const emptyForm = () => {
    const courseId = seatCourses[0]?._id || "";
    return {
      name: "",
      email: "",
      phone: "",
      city: academy.city.split(",")[0],
      courseId,
      batchId: firstOpenBatch(courseId),
    };
  };
  const [form, setForm] = useState(emptyForm);
  // Reads courses and batches when it opens, so admin changes saved in this browser are included.
  const openEnroll = () => {
    if (seatCourses.length === 0) {
      router.push("/register");
      return;
    }
    setForm(emptyForm());
    setPhoneError("");
    setConsent(false);
    setConsentError("");
    setEnrollOpen(true);
  };
  const [phoneError, setPhoneError] = useState("");
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState("");
  const formCourse = seatCourses.find((c) => c._id === form.courseId) || seatCourses[0];
  const formBatches = openBatchesForCourse(batches, formCourse?._id ?? "");

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !formCourse) {
      toast.error("Please fill all required fields.");
      return;
    }
    if (validateIndianPhone(form.phone)) {
      setPhoneError("Enter a 10-digit mobile number");
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    // Email is required: the registration code is sent to it.
    const emailError = validateEmail(form.email, true);
    if (emailError) {
      toast.error(emailError);
      return;
    }
    const duplicate = findDuplicateStudent(students, form.phone, form.email);
    if (duplicate) {
      setPhoneError(`Already registered (${duplicate.rollNo})`);
      toast.error(`Student already registered with Roll No ${duplicate.rollNo}.`);
      return;
    }
    const batchObj = batches.find((b) => b._id === form.batchId);
    if (batchObj && seatsLeft(batchObj) <= 0) {
      toast.error(`${batchObj.name} is full (${batchObj.capacity}/${batchObj.capacity} seats).`);
      return;
    }
    if (!consent) {
      setConsentError("Please agree to the terms and privacy policy to register.");
      return;
    }
    setPhoneError("");
    setConfirmEnrollOpen(true);
  };

  /** Returns an error to show in the code dialog (wrong code), or null when the dialog can close. */
  const executeQuickEnroll = async (contactCode: string): Promise<string | null> => {
    if (!formCourse) return null;
    const res = await enrollment.register({
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      city: form.city.trim(),
      education: "",
      batchId: form.batchId,
      courseId: formCourse._id,
      totalFee: formCourse.offerPrice,
      initialPayment: 0,
      paymentMode: "UPI",
      consent: makeConsent("self"),
      channel: "online",
      contactCode,
    });
    if (!res.ok) {
      if (res.error.field === "code") return res.error.message;
      setConfirmEnrollOpen(false);
      if (res.error.field === "phone") setPhoneError(res.error.message);
      toast.error(res.error.message);
      return null;
    }
    const { student } = res.data;
    await auth.signInAfterRegistration(student._id);
    setConfirmEnrollOpen(false);
    setEnrollOpen(false);
    toast.success(`Admission confirmed! Roll No: ${student.rollNo}`);
    setCelebration({
      open: true,
      title: `Welcome to FETA, ${student.name}!`,
      subtitle: "Your registration is complete & your classroom seat is reserved.",
      badge: "Admission Confirmed",
      details: [
        { label: "Roll Number", value: student.rollNo },
        { label: "Program", value: formCourse.title },
        { label: "Batch", value: getStudentBatch(student._id)?.code || "To be confirmed" },
        { label: "Pay Later", value: formatINR(formCourse.offerPrice) },
      ],
    });
    return null;
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 z-50 h-1 origin-left bg-gradient-to-r from-teal-500 via-emerald-500 to-cyan-400"
      />
      <PublicNavbar transparentOverHero />

      <section ref={heroRef} className="relative flex min-h-[88vh] lg:min-h-screen w-full items-center justify-center overflow-hidden rounded-b-[20px]">
        <motion.div
          aria-hidden="true"
          style={prefersReducedMotion ? undefined : { y: heroBgY, scale: heroBgScale }}
          className="absolute inset-0 will-change-transform"
        >
          <Image
            src="/hero-academy.jpg"
            alt="Fakhri e-Commerce Training Academy studio"
            fill
            priority
            className="object-cover object-center"
          />
        </motion.div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/70 via-slate-950/60 to-slate-950/80"
        />

        <motion.div
          style={prefersReducedMotion ? undefined : { y: heroContentY, opacity: heroContentOpacity }}
          className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 pt-24 pb-16 text-center text-white will-change-transform sm:px-6"
        >
          {heroConfig.enrollmentBenefitTitle && (
            <span className="mb-5 rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-teal-200 backdrop-blur-md">
              {heroConfig.enrollmentBenefitTitle}
            </span>
          )}
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl lg:text-7xl leading-[1.12] drop-shadow-sm">
            {brandWords.map((word, idx) => (
              <motion.span
                key={`${word}-${idx}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.45,
                  delay: prefersReducedMotion ? 0 : idx * 0.08,
                  ease: "easeOut",
                }}
                className={cn(
                  "inline-block mr-[0.26em] last:mr-0",
                  /commerce/i.test(word) && "text-teal-300"
                )}
              >
                {word}
              </motion.span>
            ))}
          </h1>

          <p className="mt-5 max-w-2xl text-lg font-medium text-white/90 sm:text-2xl leading-relaxed">
            {taglineWords.map((word, idx) => (
              <motion.span
                key={`${word}-${idx}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  delay: prefersReducedMotion ? 0 : 0.35 + idx * 0.05,
                  ease: "easeOut",
                }}
                className="inline-block mr-[0.28em] last:mr-0"
              >
                {word}
              </motion.span>
            ))}
          </p>

          {(heroConfig.headlinePrefix || heroConfig.headlineHighlight1) && (
            <p className="mt-4 max-w-2xl text-base font-semibold text-white/85 sm:text-lg">
              {heroConfig.headlinePrefix}{" "}
              <span className="text-teal-300">{heroConfig.headlineHighlight1}</span>
              {heroConfig.headlineHighlight2 && <> · {heroConfig.headlineHighlight2}</>}
            </p>
          )}

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.45,
              delay: prefersReducedMotion ? 0 : 0.65,
              ease: "easeOut",
            }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3.5"
          >
            <Link
              href="/register"
              className={cn(
                buttonVariants({ size: "lg" }),
                "shadow-lg shadow-teal-950/40"
              )}
            >
              {landing.heroPrimaryCta} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/student"
              className={cn(
                buttonVariants({ size: "lg", variant: "ghost" }),
                "border border-white/30 bg-white/20 text-white backdrop-blur-md hover:bg-white/30 hover:text-white shadow-lg shadow-black/20"
              )}
            >
              <PlayCircle className="h-4 w-4 text-teal-300" /> {landing.heroSecondaryCta}
            </Link>
          </motion.div>
          {academy.helpline && (
            <a
              href={`tel:${academy.helpline.replace(/[^\d+]/g, "")}`}
              className="mt-5 text-sm font-medium text-white/80 hover:text-white"
            >
              Admissions helpline: <span className="font-bold">{academy.helpline}</span>
            </a>
          )}
        </motion.div>
      </section>

      <section id="methodology" className="border-t border-slate-200/80 bg-slate-50/70 py-16 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-14">
          <InteractiveMethodologySection />

          <div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Badge>{fillLanding(landing.programsBadge)}</Badge>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
                {fillLanding(landing.programsTitle)}
              </h2>
              {heroConfig.subheadline && (
                <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{heroConfig.subheadline}</p>
              )}
              {heroConfig.highlights.length > 0 && (
                <ul className="mt-3 flex max-w-4xl flex-wrap gap-2">
                  {heroConfig.highlights.map((h) => (
                    <li
                      key={h}
                      className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-teal-900 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" /> {h}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link
              href="/courses"
              className={buttonVariants({ variant: "outline" })}
            >
              View All Courses <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {publishedCourses
              .slice(0, 3)
              .map((course, i) => {
                const isEnrolled =
                  role === "student" && isStudentEnrolledInCourse(activeStudent._id, course._id);
                return (
                  <motion.div
                    key={course._id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.07 }}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div
                        className={`relative h-32 overflow-hidden bg-gradient-to-br ${course.thumbnailGradient} p-4 text-white flex flex-col justify-between`}
                      >
                        {course.thumbnailUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={course.thumbnailUrl}
                            alt={course.title}
                            className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                        <div className="relative z-10 flex items-center justify-between">
                          <span className="rounded-full bg-slate-950/45 px-2.5 py-0.5 text-[10px] font-bold uppercase backdrop-blur-sm">
                            {course.badgeText}
                          </span>
                          <span className="rounded-full bg-slate-950/45 px-2 py-0.5 text-xs font-semibold text-teal-100 backdrop-blur-sm">
                            {course.duration}
                          </span>
                        </div>
                        <p className="relative z-10 text-xs font-bold uppercase tracking-wider text-teal-200">
                          {categoryOf(course)}
                        </p>
                      </div>

                      <div className="p-5">
                        <h3 className="font-bold text-slate-900 dark:text-white line-clamp-2">
                          {course.title}
                        </h3>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {course.subtitle}
                        </p>
                        <div className="mt-4 flex items-baseline gap-2">
                          <span className="text-lg font-extrabold text-teal-600 dark:text-teal-400">
                            {formatINR(course.offerPrice)}
                          </span>
                          {course.price > course.offerPrice && (
                            <span className="text-xs line-through text-slate-400">
                              {formatINR(course.price)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                      <Link
                        href={`/courses/${course._id}`}
                        className={`${buttonVariants({ variant: "outline", size: "sm" })} flex-1`}
                      >
                        View Syllabus
                      </Link>
                      {isEnrolled ? (
                        <Link
                          href={`/student/learn/${course._id}`}
                          className={`${buttonVariants({ size: "sm", variant: "mint" })} flex-1`}
                        >
                          Open Course
                        </Link>
                      ) : isOfflineCourse(course) || role !== "student" ? (
                        <Link
                          href={`/register?program=${course._id}`}
                          className={`${buttonVariants({ size: "sm" })} flex-1`}
                        >
                          {isOfflineCourse(course) ? landing.offlineCardCta : "Buy Now"}
                        </Link>
                      ) : (
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() => setCheckoutCourse(course)}
                        >
                          Buy Now
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
          </div>
          </div>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-16">
          <ReelsCarousel />
        </div>
      </section>

      <section id="features" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <Badge>{landing.features.badge}</Badge>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
              {landing.features.title}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {landing.features.text}
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {landing.features.items.map((f, idx) => {
              const Icon = LANDING_ICONS[f.icon]?.icon ?? LANDING_ICONS.sparkles.icon;
              return (
                <motion.div
                  key={`${idx}-${f.title}`}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.05 }}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="inline-flex rounded-xl bg-teal-50 p-3 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-bold text-slate-900 dark:text-white">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {f.text}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="roadmap" className="border-t border-slate-200/80 bg-slate-900 py-16 text-white dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="rounded-full bg-teal-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-300">
                {landing.roadmapBadge}
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight">
                {landing.roadmapTitle}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {publishedCourses.map((c) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => setRoadmapCourseId(c._id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    roadmapCourse?._id === c._id
                      ? "bg-teal-500 text-slate-950 shadow-sm"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {c.duration}
                </button>
              ))}
              <Button onClick={openEnroll}>
                {landing.roadmapCta} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(() => {
              const courseId = roadmapCourse?._id ?? "";
              const selectedSyllabus = getSyllabus(courseId);
              const cmsSteps = liveRoadmap.filter((r) => r.courseId === courseId);
              const courseMods = modules
                .filter((m) => m.courseId === courseId)
                .sort((a, b) => a.order - b.order);
              // Website CMS steps for this course win; otherwise its modules are the roadmap.
              return cmsSteps.length
                ? cmsSteps
                : courseMods.map((m) => ({
                    _id: m._id,
                    dayRange: m.dayRange,
                    title: m.title.replace(/^(Module \d+|Phase \d+):\s*/i, ""),
                    description: m.description,
                    tag: selectedSyllabus ? `${selectedSyllabus.totalDays}-Day Track` : "Official Track",
                  }));
            })().map((step, i) => (
              <motion.div
                key={step._id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="rounded-2xl border border-slate-800 bg-slate-800/50 p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-400">{step.dayRange}</span>
                  <span className="rounded-full bg-slate-700 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
                    {step.tag}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold">{step.title}</h3>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  {step.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-slate-50/70 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center mb-8">
            <Badge>{landing.faqBadge}</Badge>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
              {landing.faqTitle}
            </h2>
          </div>
          <InteractiveFaqSection />
        </div>
      </section>

      <AcademyBanner onEnrollClick={openEnroll} />

      <footer className="border-t border-slate-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
          <FetaLogo size="sm" />
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Link href="/verify" className="hover:text-teal-600">Verify Certificate</Link>
            <Link href="/contact" className="hover:text-teal-600">Contact</Link>
            <Link href="/privacy" className="hover:text-teal-600">Privacy</Link>
            <Link href="/terms" className="hover:text-teal-600">Terms</Link>
            <Link href="/refund-policy" className="hover:text-teal-600">Refund Policy</Link>
          </nav>
          <p className="text-xs text-slate-500">
            {academy.name} ({academy.shortName}){landing.footerNote ? ` · ${landing.footerNote}` : ""} · {academy.city}
            {academy.helpline ? ` · ${academy.helpline}` : ""}
          </p>
        </div>
      </footer>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Enroll in {academy.shortName} Program</DialogTitle>
            <DialogDescription>
              {heroConfig.enrollmentBenefitText ||
                "Complete registration to generate your Roll Number & reserve your classroom seat."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Full Name *</label>
                <Input aria-label="Full Name"
                  required
                  placeholder="e.g. Ayesha Siddiqui"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Phone Number *</label>
                <Input aria-label="Phone Number"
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
                {phoneError && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{phoneError}</p>}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="quick-email" className="text-xs font-semibold">Email *</label>
                <Input
                  id="quick-email"
                  required
                  type="email"
                  placeholder="ayesha@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <Input aria-label="City"
                  placeholder="Your city"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Program *</label>
              <Select aria-label="Program"
                value={form.courseId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    courseId: e.target.value,
                    batchId: firstOpenBatch(e.target.value),
                  })
                }
              >
                {seatCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title} — {c.duration} · {formatINR(c.offerPrice)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold" htmlFor="qe-batch">Select Batch</label>
              {formBatches.length > 0 ? (
                <Select
                  id="qe-batch"
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                >
                  {!form.batchId && <option value="">All batches are full</option>}
                  {formBatches.map((b) => (
                    <option key={b._id} value={b._id} disabled={seatsLeft(b) <= 0}>
                      {b.name} ({formatDate(b.startDate)}{seatsLeft(b) <= 0 ? " · Full" : ""})
                    </option>
                  ))}
                </Select>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  The next batch is being planned. We will call you to confirm it.
                </p>
              )}
            </div>
            <p className="text-xs text-slate-500">
              You pay ₹0 today. To pay the full fee now or join an online course,{" "}
              <Link href={`/register?program=${formCourse?._id ?? ""}`} className="font-semibold text-teal-600 hover:underline">
                use the full form
              </Link>
              .
            </p>
            <ConsentCheckbox
              id="qe-consent"
              checked={consent}
              onChange={(v) => {
                setConsent(v);
                if (v) setConsentError("");
              }}
              error={consentError}
            />
            <Button type="submit" size="lg" className="w-full">
              Confirm Registration
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <CheckoutModal
        open={!!checkoutCourse}
        onOpenChange={(v) => !v && setCheckoutCourse(null)}
        course={checkoutCourse}
        onSuccess={(receiptNo) => {
          setCelebration({
            open: true,
            title: "Course Unlocked!",
            subtitle: "You now have full access to all modules, videos, PDFs, and quizzes.",
            badge: "Purchase Successful",
            details: [
              { label: "Student", value: activeStudent.name },
              { label: "Receipt No", value: receiptNo },
            ],
          });
        }}
      />

      <CelebrationModal
        open={celebration.open}
        onOpenChange={(v) => setCelebration((c) => ({ ...c, open: v }))}
        title={celebration.title}
        subtitle={celebration.subtitle}
        badgeText={celebration.badge}
        details={celebration.details}
        ctaLabel="Go to Student Portal"
        onCtaClick={() => router.push("/student")}
      />

      <RegistrationCodeDialog
        open={confirmEnrollOpen}
        onOpenChange={setConfirmEnrollOpen}
        title="Confirm FETA Registration?"
        description={`Register ${form.name || "student"} in ${formCourse?.title || "FETA"} with ₹0 today. The course fee is paid later at the centre or in the student portal.`}
        email={form.email}
        phone={form.phone}
        confirmLabel="Confirm Admission"
        onConfirm={executeQuickEnroll}
      />
    </div>
  );
}
