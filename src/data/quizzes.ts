import { Quiz } from "./types";

export const initialQuizzes: Quiz[] = [
  {
    _id: "quiz_feta_1",
    courseId: "course_feta_45",
    moduleId: "mod_feta_1",
    title: "Module 1 Assessment: eCommerce Fundamentals",
    description:
      "Score at least 60% to unlock Module 2 (Canva Design & Brand Creatives).",
    passingScore: 60,
    timeLimitMinutes: 10,
    questions: [
      {
        _id: "q_101",
        question: "What is FETA's signature 45-day training methodology split?",
        options: [
          "50% Theory, 30% Practical, 20% Exams",
          "30% Theory, 40% Practical, 30% Live Implementation",
          "70% Theory, 20% Practical, 10% Live",
          "100% Video Lectures",
        ],
        correctIndex: 1,
        explanation:
          "FETA combines 30% Theory, 40% Practical hands-on work, and 30% Live Implementation.",
      },
      {
        _id: "q_102",
        question:
          "Which metric directly measures whether a product remains profitable after ads and marketplace fees?",
        options: [
          "Gross Page Views",
          "Net Contribution Margin",
          "Bounce Rate",
          "Follower Count",
        ],
        correctIndex: 1,
        explanation:
          "Net Contribution Margin accounts for COGS, fees, shipping, and ad spend.",
      },
      {
        _id: "q_103",
        question:
          "Where should primary high-intent search keywords be placed in an Amazon product title?",
        options: [
          "At the very end after brand story",
          "Only in backend tags",
          "Within the first 80 characters",
          "Inside the invoice PDF",
        ],
        correctIndex: 2,
        explanation:
          "Mobile screens truncate titles early, so primary keywords belong in the first 80 characters.",
      },
    ],
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "quiz_feta_2",
    courseId: "course_feta_45",
    moduleId: "mod_feta_2",
    title: "Module 2 Assessment: Canva & Visual Branding",
    description:
      "Score 70% or above to unlock Module 3 (Website Development & Storefront Setup).",
    passingScore: 70,
    timeLimitMinutes: 10,
    questions: [
      {
        _id: "q_201",
        question: "What is the standard background requirement for a primary marketplace hero image?",
        options: [
          "Dark neon gradient",
          "Pure white background with clean product focus",
          "Collage of 5 lifestyle photos",
          "Text-heavy promotional banner",
        ],
        correctIndex: 1,
        explanation:
          "Primary marketplace hero images require a pure white background (#FFFFFF) without text overlays.",
      },
      {
        _id: "q_202",
        question: "Why do brands add Amazon A+ / EBC modules below the fold?",
        options: [
          "To slow down page load",
          "To build brand trust and boost conversion rates",
          "To hide product pricing",
          "To replace the Buy Box",
        ],
        correctIndex: 1,
        explanation:
          "A+ content visually answers buyer questions and typically improves conversion by 12–18%.",
      },
      {
        _id: "q_203",
        question: "Which Canva feature keeps colors, fonts, and logos consistent across all designs?",
        options: ["Magic Eraser", "Brand Kit", "Audio Sync", "Page Fade"],
        correctIndex: 1,
        explanation: "Canva Brand Kit centralizes your brand palette, typography, and logos.",
      },
    ],
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "quiz_feta_3",
    courseId: "course_feta_45",
    moduleId: "mod_feta_3",
    title: "Module 3 Assessment: Website & Storefront",
    description:
      "Score 70% or above to unlock Module 4 (AI Tools, Automation & Live Launch).",
    passingScore: 70,
    timeLimitMinutes: 10,
    questions: [
      {
        _id: "q_301",
        question: "Which element is most critical on a mobile product page?",
        options: [
          "Auto-playing background music",
          "Clear price, trust badges & sticky Add-to-Cart CTA",
          "10-paragraph company history at the top",
          "Hidden shipping info",
        ],
        correctIndex: 1,
        explanation:
          "Mobile buyers need instant clarity on price, delivery trust, and an accessible Add-to-Cart button.",
      },
      {
        _id: "q_302",
        question: "What does SSL (HTTPS) provide for an eCommerce checkout?",
        options: [
          "Free shipping",
          "Encrypted data transfer & browser trust",
          "Automatic GST filing",
          "Unlimited storage",
        ],
        correctIndex: 1,
        explanation: "SSL encrypts customer payment and personal data in transit.",
      },
    ],
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "quiz_ai_1",
    courseId: "course_ai_auto",
    moduleId: "mod_ai_1",
    title: "AI Prompting Checkpoint",
    description: "Pass with 60%+ to unlock Module 2 (Automated Store Workflows).",
    passingScore: 60,
    timeLimitMinutes: 8,
    questions: [
      {
        _id: "q_ai_101",
        question: "What does the R-C-T-F prompt framework stand for?",
        options: [
          "Run, Copy, Test, Finish",
          "Role, Context, Task, Format",
          "Reach, Click, Track, Funnel",
          "Read, Create, Translate, Fix",
        ],
        correctIndex: 1,
        explanation: "Defining Role, Context, Task, and Format yields structured, high-quality AI output.",
      },
    ],
    createdAt: "2026-11-05T08:00:00Z",
  },
];
