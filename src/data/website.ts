import { FAQItem, HeroConfig, RoadmapStep } from "./types";

export const initialHeroConfig: HeroConfig = {
  badgeText: "Fakhri e-Commerce Training Academy",
  headlinePrefix: "Build Your Career in",
  headlineHighlight1: "eCommerce",
  headlineHighlight2: "45 Days",
  tagline: "Learn. Build. Launch.",
  subheadline:
    "Transform your future with our 45-Day Career & Entrepreneurship Certification Course. Master practical, job-ready skills in eCommerce, AI automation, Canva design, and live store building.",
  helpline: "89826 75004",
  enrollmentBenefitTitle: "Special Enrollment Benefit",
  enrollmentBenefitText: "Get a Free Bag Pack with registrations open today!",
  highlights: [
    "45 Days Practical Training",
    "Live Project Experience",
    "AI Tools & Automation",
    "Canva Design Training",
    "Website Development",
    "Certification",
    "Business & Marketing Fundamentals",
  ],
};

export const initialFaqs: FAQItem[] = [
  {
    _id: "faq_1",
    question: "Can I register for the Offline 45-Day Batch with ₹0 upfront fee?",
    answer:
      "Yes! For FETA Offline Classroom programs, you can reserve your seat with ₹0 registration fee on the /register page and pay your course fees later when your batch starts.",
    category: "Admissions & Fees",
    order: 1,
    published: true,
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    _id: "faq_2",
    question: "What is the difference between Offline and Online courses?",
    answer:
      "Offline classroom programs support ₹0 initial registration + pay-later installments and include a Free Bag Pack. Online self-paced courses require full fee payment upfront and unlock all videos, PDFs, and quizzes immediately.",
    category: "Courses",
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
    question: "What is required to earn the FETA 45-Day Certificate?",
    answer:
      "Students need 75%+ attendance, completed module quizzes, and cleared course fees. Both Admin and Students can preview and print the official certificate directly from the LMS.",
    category: "Certification",
    order: 4,
    published: true,
    createdAt: "2026-12-04T10:00:00Z",
  },
];

export const initialRoadmap: RoadmapStep[] = [
  {
    _id: "road_1",
    dayRange: "Days 1 – 10",
    title: "eCommerce & Unit Economics",
    description:
      "Business models, product research, marketplace fees, and competitor audits.",
    tag: "30% Theory",
    order: 1,
    published: true,
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    _id: "road_2",
    dayRange: "Days 11 – 20",
    title: "Canva & Brand Creatives",
    description:
      "Product infographics, Amazon A+ EBC banners, and brand kits.",
    tag: "40% Practical",
    order: 2,
    published: true,
    createdAt: "2026-12-02T10:00:00Z",
  },
  {
    _id: "road_3",
    dayRange: "Days 21 – 32",
    title: "Website & Storefront Setup",
    description:
      "Responsive D2C store, payment gateway, SEO, and mobile UX.",
    tag: "40% Practical",
    order: 3,
    published: true,
    createdAt: "2026-12-03T10:00:00Z",
  },
  {
    _id: "road_4",
    dayRange: "Days 33 – 45",
    title: "AI Automation & Live Launch",
    description:
      "AI workflows, ad creatives, live capstone store launch & FETA certification.",
    tag: "30% Live",
    order: 4,
    published: true,
    createdAt: "2026-12-04T10:00:00Z",
  },
];
