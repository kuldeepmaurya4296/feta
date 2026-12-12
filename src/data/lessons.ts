import { courseSyllabi } from "./curriculum";
import { Lesson } from "./types";

const featuredLessons: Lesson[] = [
  // ============================================================================
  // COURSE 01: Amazon Business Launchpad (30 Days)
  // ============================================================================
  {
    _id: "les_c1_1",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_1",
    order: 1,
    dayNumber: 1,
    title: "FETA Orientation, Business Models & GST/Trademark Basics",
    methodologyTag: "theory",
    durationMinutes: 45,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-launchpad.svg",
    pdfUrl: "/syllabus/feta-course-01-amazon-business-launchpad.pdf",
    pdfTitle: "FETA_Course01_Launchpad_Foundation.pdf",
    content: `# FETA Course 01 — Theory Foundation (Days 1 – 4)

Welcome to **Amazon Business Launchpad (30 Days)** — *Learn Practically. Build Your E-Commerce Future.*

### What You Master in Days 1–4:
- **Day 1:** FETA orientation, training rules, digital commerce opportunity & career paths
- **Day 2:** Online vs Offline business models, D2C vs Marketplace ecosystems
- **Day 3:** GST registration fundamentals, HSN codes, invoicing & Trademark / Brand protection
- **Day 4:** Amazon Marketplace structure, Seller Central overview, Buy Box & fulfillment models (FBM vs FBA vs Easy Ship)`,
    preQuiz: {
      question: "What is the training split of FETA Course 01 — Amazon Business Launchpad?",
      options: [
        "7 Days Theory Foundation + 23 Days Amazon Practical",
        "30 Days Theory Only",
        "15 Days Theory + 15 Days Exams",
      ],
      correctIndex: 0,
    },
    resources: [
      { label: "Course 01 Official Syllabus PDF", url: "/syllabus/feta-course-01-amazon-business-launchpad.pdf", type: "pdf" },
    ],
    isFreePreview: true,
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "les_c1_2",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_1",
    order: 2,
    dayNumber: 5,
    title: "Product Research, SEO, Policies, Pricing & Amazon Ads Basics",
    methodologyTag: "theory",
    durationMinutes: 40,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-margin.svg",
    content: `# Product Research, SEO, Policies & Pricing (Days 5 – 7)

### Core Theory Pillars:
1. **Product Research & SEO:** Demand validation, BSR analysis, backend search terms, and high-converting titles.
2. **Policy & Pricing Fundamentals:** Amazon seller code of conduct, referral fees, closing fees, shipping slabs, and net margin calculation.
3. **Amazon Advertising Basics:** PPC fundamentals, ACOS vs ROAS, and keyword match types (Broad, Phrase, Exact).`,
    resources: [
      { label: "Amazon Margin & Pricing Sheet", url: "https://sellercentral.amazon.in", type: "link" },
    ],
    isFreePreview: true,
    createdAt: "2026-11-01T08:30:00Z",
  },
  {
    _id: "les_c1_3",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_2",
    order: 1,
    dayNumber: 8,
    title: "Real Amazon Seller Account Creation & Single/Bulk/Mapping Listings",
    methodologyTag: "practical",
    durationMinutes: 60,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-expert.svg",
    content: `# Phase 2: Amazon Practical Execution (Days 8 – 18)

In this hands-on lab, you navigate **Amazon Seller Central** live:
- **Seller Account Setup & Navigation:** GSTIN, bank verification, shipping templates, and dashboard walkthrough.
- **Single Listing, Bulk Flat-File Upload & Mapping:** Create parent-child variations, upload inventory via Excel templates, and map existing ASINs.`,
    practicalPrompt: "Submit your practice Amazon listing sheet URL or Seller Central screenshot link.",
    resources: [],
    createdAt: "2026-11-02T08:00:00Z",
  },
  {
    _id: "les_c1_4",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_2",
    order: 2,
    dayNumber: 23,
    title: "Sponsored Ads, A+ Content, Order Fulfillment & Certification",
    methodologyTag: "practical",
    durationMinutes: 55,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-canva.svg",
    content: `# Ads, A+ Content, Fulfillment & Final Presentation (Days 19 – 30)

- **Pricing & Inventory:** Automated pricing rules, restock alerts, and SKU health.
- **Amazon Advertising Lab:** Launch Automatic & Manual Sponsored Products campaigns.
- **A+ Content & Brand Story:** Build modular A+ comparison charts and Brand Story carousels.
- **Order Management & Reports:** Process Easy Ship/FBM orders, analyze Business Reports, and present your Launchpad capstone.`,
    practicalPrompt: "Submit your A+ Content layout or Launchpad project presentation link.",
    resources: [],
    createdAt: "2026-11-03T08:00:00Z",
  },

  // ============================================================================
  // COURSE 02: Amazon Professional (60 Days)
  // ============================================================================
  {
    _id: "les_c2_1",
    courseId: "course_02_professional",
    moduleId: "mod_c2_1",
    order: 1,
    dayNumber: 1,
    title: "Computer Fundamentals, Windows, Cloud Storage & MS Excel for Sellers",
    methodologyTag: "theory",
    durationMinutes: 45,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-professional.svg",
    pdfUrl: "/syllabus/feta-course-02-amazon-professional.pdf",
    pdfTitle: "FETA_Course02_Professional_Computer_Basics.pdf",
    content: `# Module 1: Computer Basics (Days 1 – 11)

Designed for aspiring professionals and entrepreneurs:
- **4 Theory Days:** Orientation, computer fundamentals, Windows & internet safety, MS Word, MS Excel, and email etiquette.
- **7 Practical Days:** Structured folder management, Google Drive cloud backups, formatting catalog sheets in MS Excel (VLOOKUP, SUM, IF), and writing professional vendor/client emails.`,
    practicalPrompt: "Upload or link your practice MS Excel product catalog & profit sheet.",
    resources: [
      { label: "Course 02 Syllabus PDF", url: "/syllabus/feta-course-02-amazon-professional.pdf", type: "pdf" },
    ],
    isFreePreview: true,
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "les_c2_2",
    courseId: "course_02_professional",
    moduleId: "mod_c2_2",
    order: 1,
    dayNumber: 12,
    title: "Canva Designing with AI: Product Creatives, A+ Banners & Brand Kit",
    methodologyTag: "practical",
    durationMinutes: 50,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-canva.svg",
    content: `# Module 2: Canva Designing with AI (Days 12 – 16)

1 Theory + 4 Practical Days:
- **Canva Fundamentals:** Grids, typography pairing, Magic Studio AI tools.
- **Social Media & Product Creatives:** Main image compliance, lifestyle mockups, and feature callout infographics.
- **A+ Content & Brand Story Design:** Export crisp 970x600 and 970x300 modules ready for Amazon Seller Central.`,
    practicalPrompt: "Submit your Canva Brand Kit & 3 Amazon product infographics public link.",
    resources: [],
    isFreePreview: true,
    createdAt: "2026-11-06T08:00:00Z",
  },
  {
    _id: "les_c2_3",
    courseId: "course_02_professional",
    moduleId: "mod_c2_3",
    order: 1,
    dayNumber: 17,
    title: "Amazon Marketplace Mastery: Listings, Ads, Account Health & POA",
    methodologyTag: "practical",
    durationMinutes: 65,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-expert.svg",
    content: `# Module 3: Amazon Marketplace (Days 17 – 56 · 10 Theory + 30 Practical)

- **Setup & Compliance:** GST, Trademark, Seller Account Creation, and Catalog Mapping.
- **Ads & Promotions:** Sponsored Products campaigns, negative keyword harvesting, and Ads Assessment.
- **Account Health & POA (Plan of Action):** Handle ODR, Late Dispatch Rate, IP complaints, and write winning Amazon POA appeals.`,
    practicalPrompt: "Submit your sample Amazon POA draft or campaign audit report link.",
    resources: [],
    createdAt: "2026-11-07T08:00:00Z",
  },
  {
    _id: "les_c2_4",
    courseId: "course_02_professional",
    moduleId: "mod_c2_4",
    order: 1,
    dayNumber: 57,
    title: "Personality Development, Communication Skills & Certification",
    methodologyTag: "live",
    durationMinutes: 45,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-campus.svg",
    content: `# Module 4: Personality Development & Certification (Days 57 – 60)

- **Days 57–59:** Client pitching, interview readiness, business communication, and confidence workshops.
- **Day 60:** Official FETA Amazon Professional Certification Ceremony.`,
    resources: [],
    createdAt: "2026-11-08T08:00:00Z",
  },

  // ============================================================================
  // COURSE 03: Digital Commerce & Business Entrepreneurship Expert (90 Days)
  // ============================================================================
  {
    _id: "les_c3_1",
    courseId: "course_03_expert",
    moduleId: "mod_c3_1",
    order: 1,
    dayNumber: 1,
    title: "Orientation, Computer Fundamentals, Cloud Storage & Excel Mastery",
    methodologyTag: "theory",
    durationMinutes: 45,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-expert.svg",
    pdfUrl: "/syllabus/feta-course-03-digital-commerce-expert.pdf",
    pdfTitle: "FETA_Course03_Expert_Curriculum.pdf",
    content: `# Module 1: Computer Basics (Days 1 – 11 · 4 Theory + 7 Practical)

Welcome to **FETA's Flagship 90-Day Expert Program** (*24 Theory + 58 Practical + 8 Extended Support Days*).

### Module Highlights:
- **Theory (Days 1–4):** FETA orientation, Windows & internet safety, MS Word, MS Excel & business email standards.
- **Practical (Days 5–11):** File management, Google Drive cloud collaboration, Excel inventory & margin formulas, and formal email drafting.`,
    preQuiz: {
      question: "How many total days and modules are in FETA Course 03 (Digital Commerce & Business Entrepreneurship Expert)?",
      options: [
        "90 Days across 6 Modules (24 Theory + 58 Practical + 8 Extended Support)",
        "15 Days across 1 Module",
        "30 Days across 2 Phases",
      ],
      correctIndex: 0,
    },
    resources: [
      { label: "Course 03 Expert Syllabus PDF", url: "/syllabus/feta-course-03-digital-commerce-expert.pdf", type: "pdf" },
    ],
    isFreePreview: true,
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "les_c3_2",
    courseId: "course_03_expert",
    moduleId: "mod_c3_2",
    order: 1,
    dayNumber: 12,
    title: "Canva Designing with AI: Social Creatives, Infographics & A+ Brand Kits",
    methodologyTag: "practical",
    durationMinutes: 50,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-canva.svg",
    content: `# Module 2: Canva Designing with AI (Days 12 – 16 · 1 Theory + 4 Practical)

Build agency-grade eCommerce creatives in 5 focused days:
1. Canva Workspace & AI Magic Studio
2. Social Media Creatives with AI Copy & Visuals
3. High-Converting Product Infographics
4. Amazon A+ Content & Brand Story Banners + Brand Kit`,
    practicalPrompt: "Submit your Canva Brand Kit & 3 Amazon A+ infographics link.",
    resources: [],
    isFreePreview: true,
    createdAt: "2026-11-11T08:00:00Z",
  },
  {
    _id: "les_c3_3",
    courseId: "course_03_expert",
    moduleId: "mod_c3_3",
    order: 1,
    dayNumber: 17,
    title: "Amazon Marketplace In-Depth: GST, Listings, APOB & FBA Shipments",
    methodologyTag: "practical",
    durationMinutes: 65,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/reel-margin.svg",
    content: `# Module 3: Amazon Marketplace — In Depth (Days 17 – 48)

- **Theory Foundation:** eCommerce ecosystem, GST & Brand Registry, product research, SEO, and seller policies.
- **Listings & Catalog:** Single, Bulk flat-file, variation families, and ASIN mapping.
- **APOB Process (Day 47) & FBA Shipment Creation (Day 48):** Register Additional Place of Business for FBA warehouses, generate FNSKU labels, box content plans, and book FBA pickups.`,
    practicalPrompt: "Submit your FBA shipment plan checklist or flat-file listing URL.",
    resources: [],
    createdAt: "2026-11-12T08:00:00Z",
  },
  {
    _id: "les_c3_4",
    courseId: "course_03_expert",
    moduleId: "mod_c3_3",
    order: 2,
    dayNumber: 59,
    title: "Sponsored Brands/Display, Promotions, POA & Live Marketplace Project",
    methodologyTag: "live",
    durationMinutes: 60,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-launch.svg",
    content: `# Advanced Ads, Account Health & Live Project (Days 49 – 72)

- **Sponsored Products, Brands & Display Ads:** Full-funnel ad architecture, coupons, lightning deals, and promotions.
- **Account Health & POA:** Policy violation resolution and appeal writing.
- **Live Marketplace Implementation Project (Days 68–70):** Execute a real marketplace catalog & ad launch audited by FETA mentors.`,
    practicalPrompt: "Submit your Live Marketplace Implementation Project report URL.",
    resources: [],
    createdAt: "2026-11-13T08:00:00Z",
  },
  {
    _id: "les_c3_5",
    courseId: "course_03_expert",
    moduleId: "mod_c3_4",
    order: 1,
    dayNumber: 73,
    title: "Digital Marketing Workshop: Social Media & Meta Ads Basics",
    methodologyTag: "practical",
    durationMinutes: 50,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/reel-ai.svg",
    content: `# Module 4: Digital Marketing Workshop (Days 73 – 75)

- **Day 73 (Theory):** Digital marketing funnel, organic vs paid growth, and audience targeting.
- **Day 74 (Practical):** Social media content calendar & reel/carousel creation.
- **Day 75 (Practical):** Meta Ads Manager setup, campaign objectives, pixel basics, and product ad creative launch.`,
    practicalPrompt: "Submit your Meta Ads campaign structure or social media calendar link.",
    resources: [],
    createdAt: "2026-11-14T08:00:00Z",
  },
  {
    _id: "les_c3_6",
    courseId: "course_03_expert",
    moduleId: "mod_c3_5",
    order: 1,
    dayNumber: 76,
    title: "4 Guest Lectures: Communication, Presence & Entrepreneurship",
    methodologyTag: "live",
    durationMinutes: 45,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/reel-campus.svg",
    content: `# Module 5: Personality Development & Communication (Days 76 – 79)

Four dedicated **Special Guest Lectures**:
1. Business & Client Communication Skills
2. Personality Development & Mindset
3. Professional Presence & Confidence
4. Career & Digital Entrepreneurship Guidance`,
    resources: [],
    createdAt: "2026-11-15T08:00:00Z",
  },
  {
    _id: "les_c3_7",
    courseId: "course_03_expert",
    moduleId: "mod_c3_6",
    order: 1,
    dayNumber: 80,
    title: "Freelancing, Scaling, 8-Day Extended Support & Certification",
    methodologyTag: "live",
    durationMinutes: 55,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-expert.svg",
    content: `# Module 6: Business Launch, Extended Support & Certification (Days 80 – 90)

- **Days 80–81:** Freelancing & account management agency opportunities, SOPs, and business scaling & automation.
- **Days 82–89 (8 Extended Support Days):** 1-on-1 guided mentor support for your live seller account, client onboarding, or D2C launch.
- **Day 90:** Official FETA Expert Certification Ceremony.`,
    practicalPrompt: "Submit your final Freelance Portfolio / Business Launch roadmap link.",
    resources: [],
    createdAt: "2026-11-16T08:00:00Z",
  },
];

/** Hand-written lessons for the recorded edition (merged onto its Day 1 and Day 17). */
const recordedFeatured: Lesson[] = [
  {
    _id: "les_c3o_1",
    courseId: "course_03_expert_online",
    moduleId: "mod_c3o_1",
    order: 1,
    dayNumber: 1,
    title: "Recorded Lab 1: Orientation, Computer Basics & Excel Pricing",
    methodologyTag: "theory",
    durationMinutes: 45,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/course-expert.svg",
    pdfUrl: "/syllabus/feta-course-03-digital-commerce-expert.pdf",
    pdfTitle: "FETA_Course_03_Online_Workbook.pdf",
    content: `# Online Recorded Edition — Module 1\n\nWatch the recorded walkthrough on MS Excel SKU margin formulas and set up your folders for the course.`,
    practicalPrompt: "Submit your Excel pricing sheet link.",
    resources: [
      { label: "Official Course 03 Syllabus PDF", url: "/syllabus/feta-course-03-digital-commerce-expert.pdf", type: "pdf" },
      { label: "SKU Pricing & Margin Sheet (template)", url: "https://docs.google.com/spreadsheets/", type: "sheet" },
    ],
    isFreePreview: true,
    createdAt: "2026-11-15T08:00:00Z",
  },
  {
    _id: "les_c3o_2",
    courseId: "course_03_expert_online",
    moduleId: "mod_c3o_3",
    order: 1,
    dayNumber: 17,
    title: "Recorded Lab 2: Amazon Seller Central, FBA & Sponsored Ads Overview",
    methodologyTag: "practical",
    durationMinutes: 60,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    thumbnailUrl: "/thumbnails/course-expert.svg",
    pdfUrl: "/syllabus/feta-course-03-digital-commerce-expert.pdf",
    pdfTitle: "FETA_Course_03_Online_Marketplace_Guide.pdf",
    content: `# Online Recorded Edition — Amazon Marketplace\n\nRecorded walkthrough of Seller Central, APOB & FBA shipments and Sponsored Ads.`,
    practicalPrompt: "Submit your Amazon listing flat-file draft URL.",
    resources: [
      { label: "Flat-file Listing Template", url: "https://sellercentral.amazon.in", type: "template" },
    ],
    createdAt: "2026-11-15T08:00:00Z",
  },
];

const featuredByCourseDay = new Map<string, Lesson>(
  [...featuredLessons, ...recordedFeatured].map((l) => [`${l.courseId}:${l.dayNumber}`, l])
);

const courseThumbnailMap: Record<string, string> = {
  course_01_launchpad: "/thumbnails/course-launchpad.svg",
  course_02_professional: "/thumbnails/course-professional.svg",
  course_02_professional_live: "/thumbnails/course-professional.svg",
  course_03_expert: "/thumbnails/course-expert.svg",
  course_03_expert_online: "/thumbnails/course-expert.svg",
};

/** Placeholder recordings until FETA uploads its own lesson videos. */
const RECORDED_VIDEOS = [
  "https://www.youtube.com/watch?v=M7lc1UVf-VE",
  "https://www.youtube.com/watch?v=jNQXAC9IVRw",
];
/** Editions whose lessons are videos (recorded course, or recordings of live classes). */
const VIDEO_COURSES = new Set(["course_03_expert_online", "course_02_professional_live"]);

/**
 * One lesson per curriculum topic for every course, generated from the official
 * syllabus. Hand-written lessons replace the generated one for their day.
 */
export const initialLessons: Lesson[] = courseSyllabi.flatMap((syllabus) => {
  const orderByModule = new Map<string, number>();
  const hasVideo = VIDEO_COURSES.has(syllabus.courseId);
  return syllabus.days.map((entry, idx) => {
    const nextOrder = (orderByModule.get(entry.moduleId) || 0) + 1;
    orderByModule.set(entry.moduleId, nextOrder);
    const video = hasVideo ? RECORDED_VIDEOS[idx % RECORDED_VIDEOS.length] : "";

    const existing = featuredByCourseDay.get(`${syllabus.courseId}:${entry.day}`);
    if (existing) {
      return {
        ...existing,
        moduleId: entry.moduleId,
        videoUrl: hasVideo ? existing.videoUrl || video : "",
        order: nextOrder,
        pdfUrl: existing.pdfUrl || syllabus.syllabusPdfUrl,
      };
    }

    const dayLabel =
      entry.dayEnd && entry.dayEnd !== entry.day
        ? `Days ${entry.day}–${entry.dayEnd}`
        : `Day ${entry.day}`;
    const practicalSub =
      syllabus.courseId === "course_01_launchpad" && entry.day >= 8
        ? ` (Practical Day ${entry.day - 7})`
        : "";
    const tag: Lesson["methodologyTag"] =
      entry.kind === "support" ? "live" : entry.kind;
    const recorded = syllabus.courseId === "course_03_expert_online";

    return {
      _id: `les_${syllabus.courseId}_d${entry.day}`,
      courseId: syllabus.courseId,
      moduleId: entry.moduleId,
      order: nextOrder,
      dayNumber: entry.day,
      title: `${entry.title}${practicalSub}`,
      methodologyTag: tag,
      durationMinutes: entry.kind === "theory" ? 40 : 55,
      videoUrl: video,
      thumbnailUrl: courseThumbnailMap[syllabus.courseId] || "/thumbnails/course-expert.svg",
      pdfUrl: syllabus.syllabusPdfUrl,
      pdfTitle: `FETA_Course_${syllabus.courseNo}_Syllabus.pdf`,
      content: `# ${entry.title}\n\n**Schedule:** ${dayLabel}${practicalSub}${
        entry.label ? ` · **${entry.label}**` : ""
      }\n\n### Session Focus\n${entry.summary}\n\n### Action Checklist\n- ${
        recorded ? "Watch the recorded lesson and pause to practise each step." : "Review the attached official FETA Course " + syllabus.courseNo + " syllabus PDF."
      }\n- Complete the exercise and note your questions for mentor review.`,
      practicalPrompt:
        entry.kind !== "theory"
          ? `Submit your ${entry.title} practice sheet, screenshot, or Canva/Seller Central link.`
          : undefined,
      resources: [
        {
          label: `Official Course ${syllabus.courseNo} Syllabus PDF`,
          url: syllabus.syllabusPdfUrl,
          type: "pdf" as const,
        },
      ],
      isFreePreview: entry.day <= 2,
      createdAt: "2026-11-10T08:00:00Z",
    };
  });
});
