import { FAQItem, HeroConfig, RoadmapStep } from "./types";

export const initialHeroConfig: HeroConfig = {
  badgeText: "Fakhri e-Commerce Training Academy",
  headlinePrefix: "Launch Your Career in",
  headlineHighlight1: "eCommerce",
  headlineHighlight2: "30 / 60 / 90 Days",
  tagline: "Learn Practically. Build Your E-Commerce Future.",
  subheadline:
    "Master Amazon Seller Central, Canva Designing with AI, Digital Marketing, and Business Entrepreneurship through FETA's official 30-Day Launchpad (₹14,500), 60-Day Professional (₹17,500), and 90-Day Expert (₹19,500) programs.",
  helpline: "89826 75004",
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
