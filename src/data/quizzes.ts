import { Quiz } from "./types";

export const initialQuizzes: Quiz[] = [
  // Course 01 Quizzes
  {
    _id: "quiz_c1_1",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_1",
    title: "Phase 1: Theory Foundation Checkpoint",
    passingScore: 60,
    questions: [
      {
        _id: "q_c1_1_1",
        question: "How many days of Theory Foundation and Amazon Practical are included in Course 01?",
        options: [
          "7 Days Theory Foundation + 23 Days Amazon Practical",
          "15 Days Theory + 15 Days Practical",
          "3 Days Theory + 27 Days Practical",
        ],
        correctIndex: 0,
        explanation: "Course 01 (30 Days) comprises 7 Days Theory Foundation and 23 Days Amazon Practical.",
      },
      {
        _id: "q_c1_1_2",
        question: "Which tax registration is required to sell taxable goods across India on Amazon?",
        options: ["GSTIN", "PAN only", "Passport"],
        correctIndex: 0,
        explanation: "A valid GSTIN is required for selling taxable categories on Amazon Seller Central.",
      },
    ],
    createdAt: "2026-11-01T08:00:00Z",
  },
  {
    _id: "quiz_c1_2",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_2",
    title: "Phase 2: Amazon Practical Final Assessment",
    passingScore: 70,
    questions: [
      {
        _id: "q_c1_2_1",
        question: "Which listing method allows uploading hundreds of SKUs at once using an Excel template?",
        options: ["Bulk Flat-File Upload", "Single Listing Only", "Manual Email"],
        correctIndex: 0,
        explanation: "Amazon Inventory Flat Files allow bulk SKU creation and updates via Excel.",
      },
      {
        _id: "q_c1_2_2",
        question: "What does A+ Content / Brand Story primarily improve on an Amazon product page?",
        options: [
          "Conversion rate, brand trust, and visual storytelling",
          "GST tax percentage",
          "Warehouse rent",
        ],
        correctIndex: 0,
        explanation: "A+ Content increases shopper confidence and conversion rates with rich modules.",
      },
    ],
    createdAt: "2026-11-01T08:00:00Z",
  },

  // Course 02 Quizzes
  {
    _id: "quiz_c2_1",
    courseId: "course_02_professional",
    moduleId: "mod_c2_1",
    title: "Module 1: Computer Basics Checkpoint",
    passingScore: 60,
    questions: [
      {
        _id: "q_c2_1_1",
        question: "Which tool in Module 1 is used for inventory sheets, pricing tables, and margin formulas?",
        options: ["MS Excel", "MS Paint", "Notepad"],
        correctIndex: 0,
        explanation: "MS Excel is essential for SKU pricing, profit calculation, and bulk flat-file editing.",
      },
      {
        _id: "q_c2_1_2",
        question: "Why is cloud storage (Google Drive) taught in Computer Basics?",
        options: [
          "To safely store, organize, and share product assets & reports anywhere",
          "To slow down the browser",
          "To replace GST registration",
        ],
        correctIndex: 0,
        explanation: "Cloud storage enables real-time team collaboration and asset backups.",
      },
    ],
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "quiz_c2_2",
    courseId: "course_02_professional",
    moduleId: "mod_c2_2",
    title: "Module 2: Canva Designing with AI Checkpoint",
    passingScore: 70,
    questions: [
      {
        _id: "q_c2_2_1",
        question: "What should an Amazon A+ infographic prioritize?",
        options: [
          "Clear customer benefits, readable typography, and clean visual hierarchy",
          "Tiny 6px paragraphs",
          "Random neon colors without contrast",
        ],
        correctIndex: 0,
        explanation: "High-converting infographics communicate key benefits cleanly on mobile and desktop.",
      },
    ],
    createdAt: "2026-11-05T08:00:00Z",
  },
  {
    _id: "quiz_c2_3",
    courseId: "course_02_professional",
    moduleId: "mod_c2_3",
    title: "Module 3: Amazon Marketplace Checkpoint",
    passingScore: 70,
    questions: [
      {
        _id: "q_c2_3_1",
        question: "What does POA stand for in Amazon Account Health management?",
        options: ["Plan of Action", "Point of Arrival", "Price of Article"],
        correctIndex: 0,
        explanation: "A structured Plan of Action (Root Cause, Corrective Actions, Preventive Steps) resolves account health issues.",
      },
    ],
    createdAt: "2026-11-05T08:00:00Z",
  },

  // Course 03 Quizzes (Flagship 90-Day Expert)
  {
    _id: "quiz_c3_1",
    courseId: "course_03_expert",
    moduleId: "mod_c3_1",
    title: "Module 1: Computer Basics Checkpoint",
    passingScore: 60,
    questions: [
      {
        _id: "q_c3_1_1",
        question: "What is the structure of FETA Course 03 (90 Days)?",
        options: [
          "24 Theory Days + 58 Practical Days + 8 Extended Support Days",
          "90 Theory Days only",
          "10 Theory Days + 10 Practical Days",
        ],
        correctIndex: 0,
        explanation: "Course 03 provides 24 Theory, 58 Practical, and 8 Extended Support days across 6 modules.",
      },
      {
        _id: "q_c3_1_2",
        question: "Which spreadsheet skill helps reconcile Amazon settlements and SKU margins?",
        options: ["MS Excel formulas & structured catalog tables", "Plain text notes", "Audio recordings"],
        correctIndex: 0,
        explanation: "MS Excel formulas allow fast margin, fee, and settlement reconciliation.",
      },
    ],
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "quiz_c3_2",
    courseId: "course_03_expert",
    moduleId: "mod_c3_2",
    title: "Module 2: Canva Designing with AI Checkpoint",
    passingScore: 70,
    questions: [
      {
        _id: "q_c3_2_1",
        question: "Why do we create a Canva Brand Kit before designing listings?",
        options: [
          "To keep fonts, colors, and logos consistent across every product and ad",
          "To delete product images",
          "To avoid using titles",
        ],
        correctIndex: 0,
        explanation: "Brand consistency builds buyer trust across main images, A+ Content, and social ads.",
      },
    ],
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "quiz_c3_3",
    courseId: "course_03_expert",
    moduleId: "mod_c3_3",
    title: "Module 3: Amazon Marketplace In-Depth Checkpoint",
    passingScore: 70,
    questions: [
      {
        _id: "q_c3_3_1",
        question: "Why is APOB (Additional Place of Business) required for FBA in India?",
        options: [
          "To legally add Amazon's fulfillment center address under your GST registration",
          "To change your Canva password",
          "To disable Sponsored Ads",
        ],
        correctIndex: 0,
        explanation: "GST rules require adding the FBA warehouse as an Additional Place of Business before inbound shipments.",
      },
      {
        _id: "q_c3_3_2",
        question: "Which ad types are covered in Module 3 of Course 03?",
        options: [
          "Sponsored Products, Sponsored Brands & Sponsored Display",
          "Newspaper print ads only",
          "Radio spots only",
        ],
        correctIndex: 0,
        explanation: "Module 3 covers the full Amazon Advertising suite: Sponsored Products, Brands, and Display.",
      },
    ],
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "quiz_c3_4",
    courseId: "course_03_expert",
    moduleId: "mod_c3_4",
    title: "Module 4: Digital Marketing Workshop Checkpoint",
    passingScore: 70,
    questions: [
      {
        _id: "q_c3_4_1",
        question: "Which ad platform is covered practically in Module 4 alongside social media content?",
        options: ["Meta Ads Basics", "Fax Marketing", "Print Flyers"],
        correctIndex: 0,
        explanation: "Module 4 includes Digital Marketing Fundamentals, Social Media Content, and Meta Ads Basics.",
      },
    ],
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "quiz_c3_5",
    courseId: "course_03_expert",
    moduleId: "mod_c3_5",
    title: "Module 5: Personality & Communication Checkpoint",
    passingScore: 75,
    questions: [
      {
        _id: "q_c3_5_1",
        question: "What is the focus of the 4 Special Guest Lectures in Module 5?",
        options: [
          "Communication Skills, Personality Development, Professional Presence & Entrepreneurship",
          "Only coding in C++",
          "Warehouse forklift driving",
        ],
        correctIndex: 0,
        explanation: "Module 5 builds leadership, communication, and entrepreneurial confidence.",
      },
    ],
    createdAt: "2026-11-10T08:00:00Z",
  },
  {
    _id: "quiz_c3_6",
    courseId: "course_03_expert",
    moduleId: "mod_c3_6",
    title: "Module 6: Business Launch & Extended Support Final Quiz",
    passingScore: 75,
    questions: [
      {
        _id: "q_c3_6_1",
        question: "What happens during Days 82 – 89 of Course 03?",
        options: [
          "8 Extended Support Days with mentor guidance for real business/freelance launch",
          "Unrelated holidays",
          "Zero mentor contact",
        ],
        correctIndex: 0,
        explanation: "Course 03 includes 8 dedicated Extended Support Days before the Day 90 Certification Ceremony.",
      },
    ],
    createdAt: "2026-11-10T08:00:00Z",
  },
];
