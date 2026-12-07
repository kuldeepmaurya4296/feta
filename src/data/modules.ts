import { CourseModule } from "./types";

export const initialModules: CourseModule[] = [
  // Flagship FETA 45-Day Course Modules
  {
    _id: "mod_feta_1",
    courseId: "course_feta_45",
    order: 1,
    title: "Module 1: eCommerce & Business Fundamentals",
    description:
      "Understand online business models, Amazon & D2C ecosystems, product research, and pricing strategy.",
    dayRange: "Days 1 – 10",
    unlockRule: "open",
    passingScore: 60,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "mod_feta_2",
    courseId: "course_feta_45",
    order: 2,
    title: "Module 2: Canva Design & Brand Creatives",
    description:
      "Design professional product listings, A+ EBC banners, logos, and social media creatives using Canva.",
    dayRange: "Days 11 – 20",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_feta_1",
    passingScore: 70,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "mod_feta_3",
    courseId: "course_feta_45",
    order: 3,
    title: "Module 3: Website Development & Storefront Setup",
    description:
      "Build responsive business websites and eCommerce storefronts with checkout, catalog, and mobile UX.",
    dayRange: "Days 21 – 32",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_feta_2",
    passingScore: 70,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "mod_feta_4",
    courseId: "course_feta_45",
    order: 4,
    title: "Module 4: AI Tools, Automation & Live Launch",
    description:
      "Deploy AI workflows for marketing, automate customer journeys, and present your live capstone project.",
    dayRange: "Days 33 – 45",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_feta_3",
    passingScore: 75,
    createdAt: "2026-11-01T08:00:00Z",
  },

  // AI Automation Course Modules
  {
    _id: "mod_ai_1",
    courseId: "course_ai_auto",
    order: 1,
    title: "Module 1: Prompt Engineering for eCommerce",
    description: "Write high-converting product titles, bullet points, and SEO descriptions with AI.",
    dayRange: "Days 1 – 7",
    unlockRule: "open",
    passingScore: 60,
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "mod_ai_2",
    courseId: "course_ai_auto",
    order: 2,
    title: "Module 2: Automated Store Workflows",
    description: "Connect Google Sheets, WhatsApp, and CRM triggers with zero-code automation.",
    dayRange: "Days 8 – 14",
    unlockRule: "quiz_gated",
    prerequisiteModuleId: "mod_ai_1",
    passingScore: 70,
    createdAt: "2026-11-05T08:00:00Z",
  },

  // Canva Bootcamp Modules
  {
    _id: "mod_canva_1",
    courseId: "course_canva_brand",
    order: 1,
    title: "Module 1: Visual Hierarchy & Brand Kit",
    description: "Master layout grids, color psychology, and reusable Canva brand kits.",
    dayRange: "Days 1 – 10",
    unlockRule: "open",
    passingScore: 70,
    createdAt: "2026-11-10T08:00:00Z",
  },

  // Website Launch Modules
  {
    _id: "mod_web_1",
    courseId: "course_web_launch",
    order: 1,
    title: "Module 1: Store Architecture & Live Deployment",
    description: "Set up products, collections, payments, and launch your live D2C storefront.",
    dayRange: "Days 1 – 21",
    unlockRule: "open",
    passingScore: 70,
    createdAt: "2026-11-12T08:00:00Z",
  },
];
