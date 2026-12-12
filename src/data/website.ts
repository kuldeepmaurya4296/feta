import { AcademySettings, FAQItem, HeroConfig, LandingContent, RoadmapStep } from "./types";

export const initialAcademy: AcademySettings = {
  name: "Fakhri eCommerce Training Academy",
  shortName: "FETA",
  city: "Bhopal",
  address: "Bhopal, Madhya Pradesh",
  helpline: "+91 89826 75004",
  email: "",
  certificateAttendancePercent: 75,
  livePresentPercent: 50,
  feeReminderTemplate:
    "Namaste {name}, this is a reminder from {academy}: {amount} is due for {course}. Pay online from the student portal (Fees) or at the centre. Thank you!",
  signatoryName: "Abdul Quadir",
  signatoryTitle: "Founder, Fakhri IT Services & FETA",
};

export const initialHeroConfig: HeroConfig = {
  badgeText: "Fakhri e-Commerce Training Academy",
  headlinePrefix: "Launch Your Career in",
  headlineHighlight1: "eCommerce",
  headlineHighlight2: "30 / 60 / 90 Days",
  tagline: "Learn Practically. Build Your E-Commerce Future.",
  subheadline:
    "Master Amazon Seller Central, Canva Designing with AI, Digital Marketing, and Business Entrepreneurship through FETA's official 30-Day Launchpad (₹14,500), 60-Day Professional (₹17,500), and 90-Day Expert (₹19,500) programs.",
  enrollmentBenefitTitle: "Up to 40% Inaugural Fee Benefit",
  enrollmentBenefitText: "Reserve your offline classroom seat with ₹0 registration fee today!",
  highlights: [
    "Course 01: Amazon Business Launchpad (30 Days · ₹14,500)",
    "Course 02: Amazon Professional (60 Days · ₹17,500)",
    "Course 03: Digital Commerce & Entrepreneurship Expert (90 Days · ₹19,500)",
    "Computer Basics & Canva Designing with AI",
    "Real Amazon Seller Account, APOB & FBA",
    "Digital Marketing Workshop & Meta Ads",
    "8-Day Extended Support & Certification",
  ],
};

export const initialFaqs: FAQItem[] = [
  {
    _id: "faq_1",
    question: "Which FETA program should I choose — 30, 60, or 90 Days?",
    answer:
      "Choose Course 01: Amazon Business Launchpad (30 Days · ₹14,500) if you want pure Amazon Seller Central mastery; Course 02: Amazon Professional (60 Days · ₹17,500) to add Computer Basics, Canva + AI & Account Health; or Course 03: Digital Commerce & Business Entrepreneurship Expert (90 Days · ₹19,500) for full APOB/FBA, Digital Marketing, Meta Ads, Guest Lectures & 8-Day Extended Support.",
    category: "Courses",
    order: 1,
    published: true,
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    _id: "faq_2",
    question: "Can I register for Offline Classroom Batches with ₹0 upfront fee?",
    answer:
      "Yes! For all FETA Offline Classroom programs (30-Day, 60-Day, and 90-Day), you can reserve your seat with ₹0 registration fee on /register and pay your course fees in installments when your batch starts.",
    category: "Admissions & Fees",
    order: 2,
    published: true,
    createdAt: "2026-12-02T10:00:00Z",
  },
  {
    _id: "faq_3",
    question: "How does the Module Lock/Unlock & Quiz system work?",
    answer:
      "Modules unlock sequentially as you complete lessons and pass each module's checkpoint quiz. Passing triggers a celebration and automatically unlocks the next module!",
    category: "LMS & Quizzes",
    order: 3,
    published: true,
    createdAt: "2026-12-03T10:00:00Z",
  },
  {
    _id: "faq_4",
    question: "What is required to earn the official FETA Certificate?",
    answer:
      "Students need 75%+ attendance, completed practicals & module quizzes, and cleared course fees. Both Admin and Students can preview and print the official certificate directly from the LMS.",
    category: "Certification",
    order: 4,
    published: true,
    createdAt: "2026-12-04T10:00:00Z",
  },
];

export const initialRoadmap: RoadmapStep[] = [
  {
    courseId: "course_03_expert",
    _id: "road_1",
    dayRange: "Days 1 – 11",
    title: "Computer Basics & Excel",
    description:
      "Windows, file management, Google Drive cloud storage, MS Word, MS Excel formulas, and business email.",
    tag: "4T + 7P",
    order: 1,
    published: true,
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    courseId: "course_03_expert",
    _id: "road_2",
    dayRange: "Days 12 – 16",
    title: "Canva Designing with AI",
    description:
      "Social media creatives, product infographics, Amazon A+ Content & Brand Story banners, and Brand Kits.",
    tag: "1T + 4P",
    order: 2,
    published: true,
    createdAt: "2026-12-02T10:00:00Z",
  },
  {
    courseId: "course_03_expert",
    _id: "road_3",
    dayRange: "Days 17 – 72",
    title: "Amazon Marketplace In-Depth",
    description:
      "GST, Seller Account, single/bulk/mapping listings, APOB & FBA shipments, Sponsored Ads, POA & Live Project.",
    tag: "12T + 44P",
    order: 3,
    published: true,
    createdAt: "2026-12-03T10:00:00Z",
  },
  {
    courseId: "course_03_expert",
    _id: "road_4",
    dayRange: "Days 73 – 75",
    title: "Digital Marketing Workshop",
    description:
      "Digital marketing fundamentals, social media content practical, and Meta Ads basics.",
    tag: "1T + 2P",
    order: 4,
    published: true,
    createdAt: "2026-12-04T10:00:00Z",
  },
  {
    courseId: "course_03_expert",
    _id: "road_5",
    dayRange: "Days 76 – 79",
    title: "Personality & Guest Lectures",
    description:
      "4 special guest lectures on communication skills, professional presence, and entrepreneurship.",
    tag: "4 Guest Sessions",
    order: 5,
    published: true,
    createdAt: "2026-12-05T10:00:00Z",
  },
  {
    courseId: "course_03_expert",
    _id: "road_6",
    dayRange: "Days 80 – 90",
    title: "Business Launch & Extended Support",
    description:
      "Freelancing & scaling, 8 days of 1-on-1 extended mentor support, and FETA Certification Ceremony.",
    tag: "8 Extended Days",
    order: 6,
    published: true,
    createdAt: "2026-12-06T10:00:00Z",
  },
];

export const initialLanding: LandingContent = {
  heroPrimaryCta: "Register Now (₹0 Fee)",
  heroSecondaryCta: "Launch Student LMS",
  programsBadge: "{count} Official {academy} Programs",
  programsTitle: "Explore {academy} Programs",
  offlineCardCta: "Register (₹0 Fee)",
  reelsBadge: "FETA Reels & Shorts",
  reelsTitle: "Quick Skill Shots & Student Wins",
  reelsText: "Hover any reel to preview, or click to watch with sound.",
  methodology: {
    badge: "Interactive 30 / 40 / 30 Model",
    title: "Click Each Pillar to Explore How You Learn",
    pillars: [
      {
        phase: "Phase 1",
        label: "Theory Foundation",
        title: "Structured eCommerce, GST & Marketplace Foundations",
        text: "Build rock-solid fundamentals across business models, GST & Trademark compliance, product research, SEO, and Amazon pricing & ad rules.",
        points: [
          "Online vs Offline Models & Amazon Ecosystem",
          "GSTIN, HSN Codes & Trademark / Brand Protection",
          "Product Research, SEO, Policies & Pricing Formulas",
        ],
      },
      {
        phase: "Phase 2",
        label: "Hands-On Practical",
        title: "Computer Basics, Canva + AI & Amazon Seller Central Labs",
        text: "Work directly on MS Excel, Canva AI Brand Kits, and real Amazon Seller Central accounts — listings, Sponsored Ads, APOB, FBA & POA.",
        points: [
          "Canva Designing with AI: Product Infographics & A+ Content",
          "Single, Bulk Flat-File & ASIN Mapping Listings",
          "Sponsored Products/Brands/Display Ads, APOB & FBA Shipments",
        ],
      },
      {
        phase: "Phase 3",
        label: "Marketing & Support",
        title: "Digital Marketing, Guest Lectures & 8-Day Extended Support",
        text: "Go beyond marketplaces with Meta Ads, 4 personality & communication guest lectures, freelancing/scaling SOPs, and 8 days of 1-on-1 extended support.",
        points: [
          "Digital Marketing Workshop & Meta Ads Basics",
          "4 Guest Lectures on Communication & Entrepreneurship",
          "8-Day Extended Mentor Support & FETA Certification",
        ],
      },
    ],
  },
  demoQuiz: {
    badge: "Try Live Unlock Demo",
    title: "Answer 1 Quick Question to Unlock Module 2",
    question: "What is the structure of FETA's 90-Day Flagship Expert Program?",
    options: [
      "100% Theory Lectures Only",
      "24 Theory + 58 Practical + 8 Extended Support Days",
      "10 Days Self-Study",
    ],
    correctIndex: 1,
    moduleName: "Module 2: Canva Designing with AI",
  },
  portals: {
    label: "Dual-Portal Experience",
    studentTitle: "Student Portal: Sequential & Guided",
    studentPoints: [
      "Dynamic Sub-Sidebar (Pre-Quiz, Video, PDF, Notes, Practical)",
      "Timed Quiz Arena with Answer Explanations & Confetti",
      "Pay-Later Fee Portal, Official Receipts & Printable Certificate",
    ],
    studentCta: "Explore Student Portal",
    adminTitle: "Admin Studio: Complete Academy Control",
    adminPoints: [
      "360° Student Profiles, Batch Content Manager & CSV Exports",
      "One-Click Attendance Toggles & Pending Dues Collection",
      "Course Studio: Offline/Online Modes, Quiz Builder & Lock Rules",
    ],
    adminCta: "Open Admin Panel",
  },
  features: {
    badge: "Industry-Level LMS",
    title: "Built for Both Admin & Students",
    text: "Complete student lifecycle, one-click attendance toggles, fee receipts, multi-format lessons, and quiz-gated module unlocks.",
    items: [
      {
        icon: "attendance",
        title: "One-Click Attendance Toggles",
        text: "Batch-wise Present / Late / Absent animated switches with auto-calculated certification eligibility.",
      },
      {
        icon: "lock",
        title: "Quiz-Gated Module Unlocking",
        text: "Modules stay locked until students pass the checkpoint quiz — triggering confetti & instant unlock!",
      },
      {
        icon: "book",
        title: "Video, PDF & Notes Viewer",
        text: "Universal YouTube/Drive/Loom player, embedded PDF workbook viewer, and practical task submission.",
      },
      {
        icon: "fees",
        title: "Fees Ledger & Instant Receipts",
        text: "Track installments, pending dues, course purchases, coupons, and print official FETA receipts.",
      },
      {
        icon: "unlock",
        title: "Admin Overrides & CMS",
        text: "Add unlimited courses, modules, lessons, and manually lock/unlock modules per student.",
      },
      {
        icon: "award",
        title: "360° Student Profiles",
        text: "View every student's attendance %, fee balance, quiz scores, and certificate readiness in one view.",
      },
    ],
  },
  roadmapBadge: "30 / 60 / 90-Day Journey",
  roadmapTitle: "From Beginner to Digital Commerce Expert",
  roadmapCta: "Start Your FETA Journey",
  faqBadge: "Got Questions?",
  faqTitle: "Frequently Asked Questions",
  banner: {
    badge: "Next Cohort Admissions Open",
    title: "Ready to launch & scale your Amazon seller career?",
    text: "Join Fakhri eCommerce Training Academy (FETA) for hands-on seller account labs, live ad optimization, and guided certification in Bhopal or hybrid mode.",
    points: ["Live Seller Central Practice", "Verified FETA Certification"],
    primaryCta: "Apply for Next Batch",
    secondaryCta: "Compare All Programs",
  },
  footerNote: "An Initiative by Fakhri IT Services",
  navLinks: [
    { label: "Courses", href: "/courses" },
    { label: "Methodology", href: "/#methodology" },
    { label: "LMS Features", href: "/#features" },
    { label: "Roadmap", href: "/#roadmap" },
  ],
  feePlans: {
    payLaterTitle: "₹0 — Register Now, Pay Later",
    payLaterText: "Reserve your classroom seat with zero upfront fee. Pay course fees when your batch starts.",
    payLaterBadge: "Recommended",
    fullText: "Pay the complete fee online now. Want to pay in parts? Pick ₹0 and pay at the centre.",
  },
};
