"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from "framer-motion";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Lock,
  Phone,
  PlayCircle,
  Sparkles,
  Unlock,
} from "lucide-react";
import { useLMS } from "@/context/LMSContext";
import { Course, courseSyllabi } from "@/data";
import { FetaLogo } from "@/components/shared/FetaLogo";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { toast } from "sonner";
import { LenisWrapper } from "@/components/landing/LenisWrapper";
import { ReelsCarousel } from "@/components/landing/ReelsCarousel";
import { AcademyBanner } from "@/components/landing/AcademyBanner";
import {
  InteractiveFaqSection,
  InteractiveMethodologySection,
  InteractiveQuizUnlockDemo,
} from "@/components/landing/InteractiveShowcase";
const Hero3DCanvas = dynamic(
  () => import("@/components/shared/Hero3DCanvas").then((m) => m.Hero3DCanvas),
  { ssr: false, loading: () => <div className="h-52 w-full rounded-2xl bg-teal-50/40 animate-pulse" /> }
);
import { CelebrationModal } from "@/components/shared/CelebrationModal";
import { CheckoutModal } from "@/components/shared/CheckoutModal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatINR } from "@/lib/utils";

const roadmapSteps = [
  {
    day: "Days 1 – 11",
    title: "Computer Basics & Excel",
    desc: "Windows, file management, cloud storage, MS Word, MS Excel formulas, and business email.",
    tag: "4T + 7P",
  },
  {
    day: "Days 12 – 16",
    title: "Canva Designing with AI",
    desc: "Social media creatives, product infographics, A+ Content & Brand Story banners, and Brand Kits.",
    tag: "1T + 4P",
  },
  {
    day: "Days 17 – 72",
    title: "Amazon Marketplace In-Depth",
    desc: "GST, Seller Account, single/bulk/mapping listings, APOB & FBA, Sponsored Ads, POA & Live Project.",
    tag: "12T + 44P",
  },
  {
    day: "Days 73 – 90",
    title: "Digital Marketing, PD & Extended Support",
    desc: "Meta Ads basics, 4 Guest Lectures, freelancing/scaling, 8-Day Extended Support & Certification.",
    tag: "8 Extended Days",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const {
    courses,
    modules,
    batches,
    students,
    heroConfig,
    roadmap,
    registerStudent,
    isStudentEnrolledInCourse,
    activeStudent,
    setActiveStudentId,
    role,
  } = useLMS();
  const [roadmapCourseId, setRoadmapCourseId] = useState("course_03_expert");
  const [confirmEnrollOpen, setConfirmEnrollOpen] = useState(false);
  const publishedCourses = courses.filter((c) => c.published);
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  // Auto-rotation stops for good once the visitor picks a program, pauses while
  // the card is hovered or focused, and never runs with reduced motion (WCAG 2.2.2).
  const [heroAutoPlay, setHeroAutoPlay] = useState(true);
  const [heroPaused, setHeroPaused] = useState(false);

  useEffect(() => {
    if (publishedCourses.length <= 1 || !heroAutoPlay || heroPaused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setActiveHeroIndex((prev) => (prev + 1) % publishedCourses.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [publishedCourses.length, heroAutoPlay, heroPaused]);

  const activeHeroCourse =
    publishedCourses[activeHeroIndex % Math.max(publishedCourses.length, 1)] ||
    courses[0];
  const activeCourseModulesCount = activeHeroCourse
    ? modules.filter((m) => m.courseId === activeHeroCourse._id).length
    : 0;
  const activeHeroSyllabus = activeHeroCourse
    ? courseSyllabi.find((s) => s.courseId === activeHeroCourse._id)
    : undefined;
  const heroSplitMetrics = activeHeroSyllabus
    ? [
        { val: `${activeHeroSyllabus.theoryDays} Days`, label: "Theory Sessions" },
        { val: `${activeHeroSyllabus.practicalDays} Days`, label: "Practical Labs" },
        activeHeroSyllabus.supportDays > 0
          ? { val: `${activeHeroSyllabus.supportDays} Days`, label: "Extended Support" }
          : { val: `${activeCourseModulesCount || 2} Modules`, label: "Structured Track" },
      ]
    : [
        { val: `${activeHeroCourse?.methodologySplit.theory ?? 30}%`, label: "Theory" },
        { val: `${activeHeroCourse?.methodologySplit.practical ?? 50}%`, label: "Practical" },
        { val: `${activeHeroCourse?.methodologySplit.live ?? 20}%`, label: "Live / Support" },
      ];
  const liveRoadmap = [...roadmap]
    .filter((r) => r.published)
    .sort((a, b) => a.order - b.order);
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll();
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });
  const heroBlobY = useTransform(heroScroll, [0, 1], [0, 180]);
  const heroCardY = useTransform(heroScroll, [0, 1], [0, -90]);
  const heroCardScale = useTransform(heroScroll, [0, 1], [1, 0.94]);
  const heroTextY = useTransform(heroScroll, [0, 1], [0, 75]);
  const heroTextOpacity = useTransform(heroScroll, [0, 0.85], [1, 0.25]);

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

  const batchesForCourse = (courseId: string) => {
    const open = batches.filter((b) => b.status !== "completed");
    const matching = open.filter((b) => (b.assignedCourseIds || []).includes(courseId));
    return matching.length ? matching : open;
  };
  const emptyForm = () => {
    const courseId = publishedCourses[0]?._id || "";
    return {
      name: "",
      email: "",
      phone: "",
      city: "Bhopal",
      education: "",
      courseId,
      batchId: batchesForCourse(courseId)[0]?._id || "",
      initialPayment: 0,
    };
  };
  const [form, setForm] = useState(emptyForm);
  const [phoneError, setPhoneError] = useState("");
  const formCourse = courses.find((c) => c._id === form.courseId) || publishedCourses[0];
  const formFee = formCourse?.offerPrice || 0;

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !formCourse) {
      toast.error("Please fill all required fields.");
      return;
    }
    const digits = form.phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setPhoneError("Enter a 10-digit mobile number");
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    const duplicate = students.find(
      (s) =>
        s.phone.replace(/\D/g, "").slice(-10) === digits ||
        (form.email.trim() && s.email.toLowerCase() === form.email.trim().toLowerCase())
    );
    if (duplicate) {
      setPhoneError(`Already registered (${duplicate.rollNo})`);
      toast.error(`Student already registered with Roll No ${duplicate.rollNo}.`);
      return;
    }
    const batchObj = batches.find((b) => b._id === form.batchId);
    const enrolledInBatch = students.filter((s) => s.batchId === form.batchId).length;
    if (batchObj && enrolledInBatch >= batchObj.capacity) {
      toast.error(`${batchObj.name} is full (${batchObj.capacity}/${batchObj.capacity} seats).`);
      return;
    }
    setPhoneError("");
    setConfirmEnrollOpen(true);
  };

  const executeQuickEnroll = () => {
    if (!formCourse) return;
    const { student, receiptNo } = registerStudent({
      name: form.name.trim(),
      email: form.email.trim() || `${form.name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      phone: form.phone.trim(),
      city: form.city || "Bhopal",
      education: form.education || "Graduate",
      batchId: form.batchId,
      courseId: formCourse._id,
      totalFee: formFee,
      initialPayment: Math.min(formFee, Math.max(0, Number(form.initialPayment) || 0)),
      paymentMode: "UPI",
    });
    setActiveStudentId(student._id);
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
        { label: "Batch", value: batches.find((b) => b._id === student.batchId)?.code || "FETA-2026" },
        { label: "Receipt No", value: receiptNo || "Pending Payment" },
      ],
    });
    setForm(emptyForm());
  };

  return (
    <LenisWrapper>
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 z-50 h-1 origin-left bg-gradient-to-r from-teal-500 via-emerald-500 to-cyan-400"
      />
      <PublicNavbar />

      <section ref={heroRef} className="relative overflow-hidden py-12 sm:py-20">
        <motion.div
          style={{ y: heroBlobY }}
          className="pointer-events-none absolute -top-24 left-1/2 h-96 w-full max-w-2xl -translate-x-1/2 rounded-full bg-teal-400/15 blur-3xl dark:bg-teal-500/10"
        />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <motion.div
            style={{ y: heroTextY, opacity: heroTextOpacity }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/90 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
              <Sparkles className="h-3.5 w-3.5" />
              {heroConfig.badgeText}
            </div>

            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white leading-[1.08]">
              {heroConfig.headlinePrefix}{" "}
              <span className="bg-gradient-to-r from-teal-600 to-emerald-500 bg-clip-text text-transparent">
                {heroConfig.headlineHighlight1}
              </span>
            </h1>

            {/* Clean Inline Animated Course Switcher */}
            {activeHeroCourse && (
              <div className="mt-4 min-h-[36px] flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Program:
                </span>
                <AnimatePresence mode="wait">
                  <motion.span
                    key={activeHeroCourse._id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="inline-flex flex-wrap items-center gap-2 text-lg sm:text-xl font-extrabold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent dark:from-teal-400 dark:to-cyan-300"
                  >
                    {activeHeroCourse.title}
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800">
                      {activeHeroCourse.duration} · {formatINR(activeHeroCourse.offerPrice)}
                    </span>
                  </motion.span>
                </AnimatePresence>
              </div>
            )}

            <p className="mt-4 max-w-lg text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              <span className="font-bold text-slate-900 dark:text-white">
                {heroConfig.tagline}
              </span>{" "}
              Hands-on training in Amazon Seller Central, Canva + AI, Digital Marketing &amp; Business Entrepreneurship.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 max-w-lg">
              {[
                "30 / 60 / 90-Day Official Programs",
                "Real Amazon Account, APOB & FBA",
                "Canva Designing with AI & Meta Ads",
                "8-Day Extended Support & Certification",
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/register">
                <Button size="lg">
                  Register Now (₹0 Fee) <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/student">
                <Button size="lg" variant="navy">
                  <PlayCircle className="h-4 w-4 text-teal-400" /> Launch Student LMS
                </Button>
              </Link>
              <a
                href={`tel:+91${heroConfig.helpline.replace(/\s+/g, "")}`}
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <Phone className="h-4 w-4 text-teal-600" /> {heroConfig.helpline}
              </a>
            </div>
          </motion.div>

          <motion.div
            style={{ y: heroCardY, scale: heroCardScale }}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              onFocusCapture={() => setHeroPaused(true)}
              onBlurCapture={() => setHeroPaused(false)}
              className="relative rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl shadow-teal-900/10 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mb-3 flex items-center justify-center gap-1.5" role="group" aria-label="Choose a program">
                {publishedCourses.map((c, idx) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => {
                      setHeroAutoPlay(false);
                      setActiveHeroIndex(idx);
                    }}
                    aria-pressed={idx === activeHeroIndex % publishedCourses.length}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                      idx === activeHeroIndex % publishedCourses.length
                        ? "bg-teal-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-teal-50 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {c.duration}
                  </button>
                ))}
              </div>
              <div className="flex flex-col items-center text-center">
                <div className="relative h-44 w-full">
                  <Hero3DCanvas className="h-full w-full cursor-grab" />
                  <motion.div
                    animate={{ y: [0, -6, 0] }}
                    transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                    className="pointer-events-none absolute left-2 top-3 rounded-full border border-teal-200 bg-white/90 px-2.5 py-1 text-[10px] font-bold text-teal-700 shadow-sm backdrop-blur-sm dark:border-teal-800 dark:bg-slate-950/90 dark:text-teal-300"
                  >
                    ₹0 Offline Reg
                  </motion.div>
                  <motion.div
                    animate={{ y: [0, 6, 0] }}
                    transition={{ repeat: Infinity, duration: 3.4, ease: "easeInOut" }}
                    className="pointer-events-none absolute right-2 bottom-3 rounded-full border border-emerald-200 bg-white/90 px-2.5 py-1 text-[10px] font-bold text-emerald-700 shadow-sm backdrop-blur-sm dark:border-emerald-800 dark:bg-slate-950/90 dark:text-emerald-300"
                  >
                    {activeHeroCourse?.badgeText || "Official Certification"}
                  </motion.div>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="rounded-full bg-white/80 p-2 backdrop-blur-sm shadow-md dark:bg-slate-950/80">
                      <FetaLogo size="sm" showSubtitle={false} />
                    </div>
                  </div>
                </div>

                <h2 className="mt-2 text-lg font-extrabold tracking-tight line-clamp-1">
                  {activeHeroCourse?.title || "FETA"}
                </h2>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">
                  {activeHeroCourse?.category || "eCommerce Training Academy"}
                </p>

                <div className="mt-5 w-full border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Program Breakdown ({activeHeroCourse?.duration || "90 Days"})
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {heroSplitMetrics.map((m) => (
                      <div
                        key={m.label}
                        className="rounded-2xl bg-teal-50/80 p-3 dark:bg-teal-950/50"
                      >
                        <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                          {m.val}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                          {m.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 w-full rounded-2xl bg-slate-900 p-4 text-left text-xs text-white dark:bg-slate-950">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Duration & Fee:</span>
                    <span className="font-bold text-teal-400">
                      {activeHeroCourse?.duration || "90 Days"} · {formatINR(activeHeroCourse?.offerPrice || 19500)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-slate-400">Admission Helpline:</span>
                    <span className="font-mono font-bold">{heroConfig.helpline}</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="methodology" className="border-t border-slate-200/80 bg-slate-50/70 py-16 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-14">
          <InteractiveMethodologySection />

          <div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Badge>3 Official FETA Programs</Badge>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
                Explore FETA Programs
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Choose from our 30-Day Launchpad, 60-Day Amazon Professional, or 90-Day Digital Commerce &amp; Entrepreneurship Expert track.
              </p>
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
                          {course.category}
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
                          <span className="text-xs line-through text-slate-400">
                            {formatINR(course.price)}
                          </span>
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
                      ) : course.deliveryMode === "offline" ? (
                        <Link
                          href={`/register?program=${course._id}`}
                          className={`${buttonVariants({ size: "sm" })} flex-1`}
                        >
                          Register (₹0 Fee)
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
          <InteractiveQuizUnlockDemo />
        </div>
      </section>

      <section id="features" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <Badge>Industry-Level LMS</Badge>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
              Built for Both Admin & Students
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Complete student lifecycle, one-click attendance toggles, fee receipts,
              multi-format lessons, and quiz-gated module unlocks.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: CalendarCheck,
                title: "One-Click Attendance Toggles",
                desc: "Batch-wise Present / Late / Absent animated switches with auto-calculated certification eligibility.",
              },
              {
                icon: Lock,
                title: "Quiz-Gated Module Unlocking",
                desc: "Modules stay locked until students pass the checkpoint quiz — triggering confetti & instant unlock!",
              },
              {
                icon: BookOpen,
                title: "Video, PDF & Notes Viewer",
                desc: "Universal YouTube/Drive/Loom player, embedded PDF workbook viewer, and practical task submission.",
              },
              {
                icon: CreditCard,
                title: "Fees Ledger & Instant Receipts",
                desc: "Track installments, pending dues, course purchases, coupons, and print official FETA receipts.",
              },
              {
                icon: Unlock,
                title: "Admin Overrides & CMS",
                desc: "Add unlimited courses, modules, lessons, and manually lock/unlock modules per student.",
              },
              {
                icon: Award,
                title: "360° Student Profiles",
                desc: "View every student's attendance %, fee balance, quiz scores, and certificate readiness in one view.",
              },
            ].map((f, idx) => {
              const Icon = f.icon;
              return (
                <motion.div
                  key={f.title}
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
                    {f.desc}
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
                30 / 60 / 90-Day Journey
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight">
                From Beginner to Digital Commerce Expert
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {publishedCourses.map((c) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => setRoadmapCourseId(c._id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    roadmapCourseId === c._id
                      ? "bg-teal-500 text-slate-950 shadow-sm"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {c.duration}
                </button>
              ))}
              <Button onClick={() => setEnrollOpen(true)}>
                Start Your FETA Journey <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(() => {
              const selectedSyllabus = courseSyllabi.find((s) => s.courseId === roadmapCourseId);
              const courseMods = modules
                .filter((m) => m.courseId === roadmapCourseId)
                .sort((a, b) => a.order - b.order);
              const items =
                roadmapCourseId === "course_03_expert" && liveRoadmap.length
                  ? liveRoadmap
                  : courseMods.length
                  ? courseMods.map((m) => ({
                      _id: m._id,
                      dayRange: m.dayRange,
                      title: m.title.replace(/^(Module \d+|Phase \d+):\s*/i, ""),
                      description: m.description,
                      tag: selectedSyllabus
                        ? `${selectedSyllabus.totalDays}-Day Track`
                        : "Official Track",
                    }))
                  : roadmapSteps.map((s, i) => ({
                      _id: `fallback_${i}`,
                      dayRange: s.day,
                      title: s.title,
                      description: s.desc,
                      tag: s.tag,
                    }));
              return items;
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
            <Badge>Got Questions?</Badge>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">
              Frequently Asked Questions
            </h2>
          </div>
          <InteractiveFaqSection />
        </div>
      </section>

      <AcademyBanner onEnrollClick={() => setEnrollOpen(true)} />

      <footer className="border-t border-slate-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <FetaLogo size="sm" />
          <p className="text-xs text-slate-500">
            Fakhri eCommerce Training Academy (FETA) · An Initiative by Fakhri IT Services · Bhopal
          </p>
        </div>
      </footer>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Enroll in FETA Program</DialogTitle>
            <DialogDescription>
              Complete registration to generate your Roll Number &amp; reserve your classroom seat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Full Name *</label>
                <Input
                  required
                  placeholder="e.g. Ayesha Siddiqui"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Phone Number *</label>
                <Input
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
                <label className="text-xs font-semibold">Email</label>
                <Input
                  type="email"
                  placeholder="ayesha@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <Input
                  placeholder="Bhopal"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Program *</label>
              <Select
                value={form.courseId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    courseId: e.target.value,
                    batchId: batchesForCourse(e.target.value)[0]?._id || "",
                    initialPayment: 0,
                  })
                }
              >
                {publishedCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title} — {c.duration} · {formatINR(c.offerPrice)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Select Batch</label>
                <Select
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                >
                  {batchesForCourse(form.courseId).map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold">Pay now (₹0 to reserve)</label>
                <Input
                  type="number"
                  min={0}
                  max={formFee}
                  value={form.initialPayment}
                  onChange={(e) =>
                    setForm({ ...form, initialPayment: Number(e.target.value) })
                  }
                />
              </div>
            </div>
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

      <ConfirmDialog
        open={confirmEnrollOpen}
        onOpenChange={setConfirmEnrollOpen}
        title="Confirm FETA Registration?"
        description={`Register ${form.name || "student"} in ${formCourse?.title || "FETA"} with ₹${Number(form.initialPayment || 0).toLocaleString("en-IN")} booking payment.`}
        confirmLabel="Confirm Admission"
        onConfirm={executeQuickEnroll}
      />
    </div>
    </LenisWrapper>
  );
}
