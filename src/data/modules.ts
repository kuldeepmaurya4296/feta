import { CourseModule } from "./types";

export const initialModules: CourseModule[] = [
  // ============================================================================
  // COURSE 01: Amazon Business Launchpad (30 Days — 2 Phases)
  // ============================================================================
  {
    _id: "mod_c1_1",
    courseId: "course_01_launchpad",
    order: 1,
    title: "Phase 1: Theory Foundation",
    description:
      "7-Day Theory Foundation covering FETA orientation, online vs offline business models, GST & trademark basics, Amazon Marketplace, product research, SEO, policies, pricing, and advertising fundamentals.",
    dayRange: "Days 1 – 7",
    unlockRule: "open",
    passingScore: 60,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "mod_c1_2",
    courseId: "course_01_launchpad",
    order: 2,
    title: "Phase 2: Amazon Practical",
    description:
      "23-Day hands-on Amazon Seller Central execution: real seller account creation, single/bulk/mapping listings, pricing, Sponsored Products ads, A+ Content, order fulfillment, reports, and certification.",
    dayRange: "Days 8 – 30",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c1_1",
    passingScore: 70,
    createdAt: "2026-11-01T08:00:00Z",
  },

  // ============================================================================
  // COURSE 02: Amazon Professional (60 Days — 4 Modules)
  // ============================================================================
  {
    _id: "mod_c2_1",
    courseId: "course_02_professional",
    order: 1,
    title: "Module 1: Computer Basics",
    description:
      "4 Theory + 7 Practical days covering computer fundamentals, Windows, file management, cloud storage, MS Word, MS Excel formulas, and professional email communication.",
    dayRange: "Days 1 – 11",
    unlockRule: "open",
    passingScore: 60,
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "mod_c2_2",
    courseId: "course_02_professional",
    order: 2,
    title: "Module 2: Canva Designing with AI",
    description:
      "1 Theory + 4 Practical days on Canva fundamentals, AI-assisted social media creatives, eCommerce product graphics, A+ Content & Brand Story banners, and brand kits.",
    dayRange: "Days 12 – 16",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c2_1",
    passingScore: 70,
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "mod_c2_3",
    courseId: "course_02_professional",
    order: 3,
    title: "Module 3: Amazon Marketplace",
    description:
      "10 Theory + 30 Practical days: eCommerce ecosystem, GST & trademark, product research & SEO, seller account creation, single/bulk/mapping listings, ads assessment, A+ Content, order management, and Account Health & POA.",
    dayRange: "Days 17 – 56",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c2_2",
    passingScore: 70,
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "mod_c2_4",
    courseId: "course_02_professional",
    order: 4,
    title: "Module 4: Personality Development & Certification",
    description:
      "Interactive personality development & communication skills workshops followed by the official FETA Certification Ceremony.",
    dayRange: "Days 57 – 60",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c2_3",
    passingScore: 75,
    createdAt: "2026-11-05T08:00:00Z",
  },

  // ============================================================================
  // COURSE 03: Digital Commerce & Business Entrepreneurship Expert (90 Days — 6 Modules)
  // ============================================================================
  {
    _id: "mod_c3_1",
    courseId: "course_03_expert",
    order: 1,
    title: "Module 1: Computer Basics",
    description:
      "4 Theory + 7 Practical days: FETA orientation, Windows & internet safety, file management, Google Drive cloud storage, MS Word, MS Excel, and professional email communication.",
    dayRange: "Days 1 – 11",
    unlockRule: "open",
    passingScore: 60,
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "mod_c3_2",
    courseId: "course_03_expert",
    order: 2,
    title: "Module 2: Canva Designing with AI",
    description:
      "1 Theory + 4 Practical days: Canva workspace, social media creatives with AI tools, eCommerce product creatives, A+ Content & Brand Story layouts, and Brand Kits.",
    dayRange: "Days 12 – 16",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c3_1",
    passingScore: 70,
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "mod_c3_3",
    courseId: "course_03_expert",
    order: 3,
    title: "Module 3: Amazon Marketplace — In Depth",
    description:
      "12 Theory + 44 Practical days: GST & Trademark, APOB process, FBA shipment creation, single/bulk/mapping listings, Sponsored Products/Brands/Display ads, promotions, Account Health & POA, and Live Marketplace Implementation Project.",
    dayRange: "Days 17 – 72",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c3_2",
    passingScore: 70,
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "mod_c3_4",
    courseId: "course_03_expert",
    order: 4,
    title: "Module 4: Digital Marketing Workshop",
    description:
      "1 Theory + 2 Practical days: Digital marketing fundamentals, social media content creation practical, and Meta Ads basics for product promotion.",
    dayRange: "Days 73 – 75",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c3_3",
    passingScore: 70,
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "mod_c3_5",
    courseId: "course_03_expert",
    order: 5,
    title: "Module 5: Personality Development & Communication",
    description:
      "4 Special Guest Lectures covering business communication skills, personality development, professional presence & confidence, and career & entrepreneurship guidance.",
    dayRange: "Days 76 – 79",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c3_4",
    passingScore: 75,
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "mod_c3_6",
    courseId: "course_03_expert",
    order: 6,
    title: "Module 6: Business Launch, Extended Support & Certification",
    description:
      "Freelancing & career opportunities, business scaling & automation, 8 days of Extended Support (one-on-one doubt solving, business guidance & e-commerce help), and the Certification Ceremony.",
    dayRange: "Days 80 – 90",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c3_5",
    passingScore: 75,
    createdAt: "2026-11-10T08:00:00Z",
  },

  // ============================================================================
  // COURSE 03 ONLINE: Digital Commerce Expert (Online Recorded Edition)
  // ============================================================================
  {
    _id: "mod_c3o_1",
    courseId: "course_03_expert_online",
    order: 1,
    title: "Module 1: Computer Basics & Canva Designing with AI",
    description:
      "Recorded video walkthroughs covering MS Excel catalog sheets, Canva Brand Kits, AI creatives, and Amazon A+ Content banners.",
    dayRange: "Days 1 – 16",
    unlockRule: "open",
    passingScore: 60,
    createdAt: "2026-11-15T08:00:00Z",
  },
  {
    _id: "mod_c3o_2",
    courseId: "course_03_expert_online",
    order: 2,
    title: "Module 2: Amazon Marketplace, FBA & Digital Marketing",
    description:
      "Recorded step-by-step labs on Seller Central, single/bulk listings, APOB & FBA shipments, Sponsored Ads, Account Health POA, and Meta Ads.",
    dayRange: "Days 17 – 90",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_c3o_1",
    passingScore: 70,
    createdAt: "2026-11-15T08:00:00Z",
  },
];
