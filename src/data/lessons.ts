import { Lesson } from "./types";

export const initialLessons: Lesson[] = [
  // Module 1 Lessons
  {
    _id: "les_feta_101",
    courseId: "course_feta_45",
    moduleId: "mod_feta_1",
    order: 1,
    dayNumber: 1,
    title: "Welcome to FETA: 45-Day eCommerce Career Roadmap",
    methodologyTag: "theory",
    durationMinutes: 18,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/lesson-roadmap.svg",
    pdfUrl: "/feta-syllabus.pdf",
    pdfTitle: "FETA_45_Day_Curriculum_Handbook.pdf",
    isFreePreview: true,
    preQuiz: {
      question: "What is FETA's 45-Day practical training split?",
      options: [
        "30% Theory, 40% Practical, 30% Live Implementation",
        "80% Theory, 20% Practical",
        "100% Recorded Videos",
      ],
      correctIndex: 0,
    },
    content: `### Overview
Welcome to **Fakhri eCommerce Training Academy (FETA)**. Over the next 45 days, you will follow our proven **30% Theory · 40% Practical · 30% Live Implementation** framework.

### Key Takeaways
- **Week 1–2:** Business models (B2B, B2C, D2C, Marketplace) & product research.
- **Week 3:** Visual branding & high-converting Canva creatives.
- **Week 4–5:** Live website setup, payment gateways & SEO.
- **Week 6:** AI automation, ad campaigns & capstone launch.

### Action Checklist
1. Join the batch WhatsApp & Live Class room.
2. Download the 45-Day Workbook PDF attached in the PDF tab.
3. Complete your introductory profile in the Student Portal.`,
    practicalPrompt:
      "List 3 niche product ideas you would like to build a store around and share a Google Doc link.",
    resources: [
      { label: "45-Day FETA Syllabus PDF", url: "/feta-syllabus.pdf", type: "pdf" },
      { label: "Lesson Visual / Image", url: "/thumbnails/lesson-roadmap.svg", type: "link" },
      { label: "Product Research Sheet Template", url: "https://docs.google.com/spreadsheets", type: "sheet" },
    ],
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "les_feta_102",
    courseId: "course_feta_45",
    moduleId: "mod_feta_1",
    order: 2,
    dayNumber: 4,
    title: "Amazon vs D2C Store: Unit Economics & Pricing",
    methodologyTag: "practical",
    durationMinutes: 26,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    pdfUrl: "/feta-syllabus.pdf",
    pdfTitle: "Unit_Economics_Margin_Calculator.pdf",
    content: `### Why Unit Economics Matters
Before launching any product online, you must calculate **COGS, Marketplace Commission, Shipping/FBA Fees, Packaging, and ROAS**.

### Formula
\`Net Margin = Selling Price - (COGS + Referral Fee + Closing Fee + Shipping + GST + Ad Spend)\`

### Practical Exercise
Open the attached margin sheet and compute profitability for 2 sample SKUs at ₹499 and ₹1,299 price points.`,
    practicalPrompt:
      "Duplicate the Unit Economics Sheet, fill in 2 sample products with >= 22% net margin, and paste your sheet link.",
    resources: [
      { label: "Margin & Profit Calculator", url: "https://docs.google.com/spreadsheets", type: "sheet" },
      { label: "Marketplace Fee Structure Guide", url: "/feta-syllabus.pdf", type: "pdf" },
    ],
    createdAt: "2026-11-02T08:00:00Z",
  },
  {
    _id: "les_feta_103",
    courseId: "course_feta_45",
    moduleId: "mod_feta_1",
    order: 3,
    dayNumber: 8,
    title: "Live Market Research & Competitor Audit",
    methodologyTag: "live",
    durationMinutes: 35,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    content: `### Live Implementation Session
In this live walkthrough, we audit real category leaders on Amazon.in and top Indian D2C brands to spot review gaps, pricing opportunities, and bundle ideas.

### Audit Framework
- **Title & Keyword Density:** Are primary search terms in the first 80 characters?
- **Visual Story:** Does the 2nd image answer the #1 buyer objection?
- **Review Mining:** Extract top 5 negative complaints to improve your offer.`,
    practicalPrompt:
      "Submit a 1-page Competitor Audit URL (Google Doc / Notion) for any 1 product category.",
    resources: [
      { label: "Competitor Audit Checklist", url: "/feta-syllabus.pdf", type: "pdf" },
    ],
    createdAt: "2026-11-03T08:00:00Z",
  },

  // Module 2 Lessons
  {
    _id: "les_feta_201",
    courseId: "course_feta_45",
    moduleId: "mod_feta_2",
    order: 1,
    dayNumber: 12,
    title: "Canva Brand Kit & Product Infographic Mastery",
    methodologyTag: "practical",
    durationMinutes: 32,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    thumbnailUrl: "/thumbnails/lesson-canva.svg",
    pdfUrl: "/feta-syllabus.pdf",
    pdfTitle: "Canva_EBC_Design_Playbook.pdf",
    content: `### High-Converting Product Visuals
Shoppers scan images before reading descriptions. Learn how to structure a 6-image carousel:
1. Hero Studio Shot (Pure White / Clean Shadow)
2. Key Benefit Callout Infographic
3. Size & Dimensions Comparison
4. Lifestyle Usage Context
5. Before vs After / Quality Proof
6. Trust Badges & What's in the Box`,
    practicalPrompt:
      "Design 3 product infographic slides in Canva and submit the public view link.",
    resources: [
      { label: "Canva Starter Brand Kit", url: "https://www.canva.com", type: "template" },
    ],
    createdAt: "2026-11-04T08:00:00Z",
  },
  {
    _id: "les_feta_202",
    courseId: "course_feta_45",
    moduleId: "mod_feta_2",
    order: 2,
    dayNumber: 16,
    title: "Amazon A+ / EBC Banner Layout Workshop",
    methodologyTag: "live",
    durationMinutes: 40,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    content: `### Designing A+ Enhanced Brand Content
Create modular 970x300 and 970x600 banners that elevate brand trust and increase conversion rates by 12–18%.`,
    practicalPrompt:
      "Export a 3-module A+ layout in Canva and share the link.",
    resources: [
      { label: "A+ Safe Zone Grid", url: "https://www.canva.com", type: "template" },
    ],
    createdAt: "2026-11-05T08:00:00Z",
  },

  // Module 3 Lessons
  {
    _id: "les_feta_301",
    courseId: "course_feta_45",
    moduleId: "mod_feta_3",
    order: 1,
    dayNumber: 22,
    title: "Building Your Storefront: Pages, Collections & Mobile UX",
    methodologyTag: "practical",
    durationMinutes: 42,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    content: `### Storefront Architecture
Set up Home, Collection, Product, About, and Policy pages with fast mobile navigation and clear Add-to-Cart hierarchy.`,
    practicalPrompt: "Share your staging storefront URL with at least 4 products added.",
    resources: [
      { label: "Store Launch Checklist PDF", url: "/feta-syllabus.pdf", type: "pdf" },
    ],
    createdAt: "2026-11-06T08:00:00Z",
  },

  // Module 4 Lessons
  {
    _id: "les_feta_401",
    courseId: "course_feta_45",
    moduleId: "mod_feta_4",
    order: 1,
    dayNumber: 35,
    title: "AI Automation & Capstone Live Store Launch",
    methodologyTag: "live",
    durationMinutes: 50,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    content: `### Final Live Implementation
Connect AI-generated product copy, automated WhatsApp order alerts, and present your live eCommerce store for FETA Certification.`,
    practicalPrompt: "Submit your final live store URL + capstone deck.",
    resources: [
      { label: "AI Prompt Pack for Store Owners", url: "/feta-syllabus.pdf", type: "pdf" },
    ],
    createdAt: "2026-11-07T08:00:00Z",
  },

  // Additional courses sample lessons
  {
    _id: "les_ai_101",
    courseId: "course_ai_auto",
    moduleId: "mod_ai_1",
    order: 1,
    dayNumber: 1,
    title: "AI Prompt Frameworks for High-Converting Listings",
    methodologyTag: "theory",
    durationMinutes: 22,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    pdfUrl: "/feta-syllabus.pdf",
    pdfTitle: "50_eCommerce_AI_Prompts.pdf",
    isFreePreview: true,
    content: `### The R-C-T-F Prompt Formula
Role + Context + Task + Format = Consistent, marketplace-ready copy in seconds.`,
    practicalPrompt: "Generate 3 SEO product titles + 5 bullet points using R-C-T-F and paste your doc link.",
    resources: [
      { label: "50+ eCommerce Prompts PDF", url: "/feta-syllabus.pdf", type: "pdf" },
    ],
    createdAt: "2026-11-08T08:00:00Z",
  },
  {
    _id: "les_ai_102",
    courseId: "course_ai_auto",
    moduleId: "mod_ai_1",
    order: 2,
    dayNumber: 4,
    title: "AI Product Photography & Lifestyle Mockups",
    methodologyTag: "practical",
    durationMinutes: 28,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    content: `### Studio-Quality Images Without a Studio
Use AI background replacement and lighting prompts to produce clean marketplace images.`,
    practicalPrompt: "Create 2 AI lifestyle product mockups and share the Drive folder link.",
    resources: [],
    createdAt: "2026-11-08T10:00:00Z",
  },
  {
    _id: "les_ai_201",
    courseId: "course_ai_auto",
    moduleId: "mod_ai_2",
    order: 1,
    dayNumber: 8,
    title: "No-Code Order & WhatsApp Alert Automation",
    methodologyTag: "live",
    durationMinutes: 30,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    content: `### Automated Customer Notifications
Trigger instant WhatsApp confirmations whenever a new order row arrives in Google Sheets.`,
    resources: [],
    createdAt: "2026-11-09T08:00:00Z",
  },
  {
    _id: "les_canva_101",
    courseId: "course_canva_brand",
    moduleId: "mod_canva_1",
    order: 1,
    dayNumber: 1,
    title: "Color Psychology & Brand Kit Setup in Canva",
    methodologyTag: "practical",
    durationMinutes: 24,
    videoUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    pdfUrl: "/feta-syllabus.pdf",
    pdfTitle: "Canva_Brand_Kit_Checklist.pdf",
    isFreePreview: true,
    content: `### Building a Cohesive Brand Identity
Select 1 primary, 1 dark neutral, and 1 accent color with paired display/body fonts.`,
    practicalPrompt: "Share your Canva Brand Kit public link.",
    resources: [],
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "les_canva_102",
    courseId: "course_canva_brand",
    moduleId: "mod_canva_1",
    order: 2,
    dayNumber: 5,
    title: "Designing High-Converting Amazon A+ Banners",
    methodologyTag: "live",
    durationMinutes: 35,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    content: `### A+ EBC Banner Grids
Design 970x300 and 970x600 comparison charts and brand story modules.`,
    practicalPrompt: "Submit your 3-banner A+ Canva link.",
    resources: [],
    createdAt: "2026-11-10T10:00:00Z",
  },
  {
    _id: "les_web_101",
    courseId: "course_web_launch",
    moduleId: "mod_web_1",
    order: 1,
    dayNumber: 1,
    title: "Domain, SSL & Storefront Theme Configuration",
    methodologyTag: "practical",
    durationMinutes: 28,
    videoUrl: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    isFreePreview: true,
    content: `### Going Live with Confidence
Configure DNS records, SSL certificates, and mobile-first navigation menus.`,
    resources: [],
    createdAt: "2026-11-12T08:00:00Z",
  },
];
