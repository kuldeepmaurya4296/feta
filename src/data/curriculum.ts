import { CourseSyllabus } from "./types";

/**
 * Official FETA day-by-day curriculum, transcribed from the three course PDFs
 * (public/syllabus/*.pdf). Day numbers are program days (Day 1 … Day N); for
 * Course 01 the PDF numbers Phase 2 as its own Day 1–23, which is Day 8–30 here.
 *
 * Static, read-only reference data: it is not stored in localStorage, so it is
 * always fresh and costs nothing to hydrate. Look it up through ./lookup.ts.
 */
const classroomSyllabi: CourseSyllabus[] = [
  // ==========================================================================
  // COURSE 01 — Amazon Business Launchpad (30 days: 7 theory + 23 practical)
  // ==========================================================================
  {
    courseId: "course_01_launchpad",
    courseNo: "01",
    tagline:
      "Learn the basics. Explore products. Start your online business — with a full 23 days of hands-on Amazon marketplace practice.",
    syllabusPdfUrl: "/syllabus/feta-course-01-amazon-business-launchpad.pdf",
    format: "Offline Classroom + Guided Practical",
    durationLabel: "1 Month · 4 Weeks",
    totalDays: 30,
    theoryDays: 7,
    practicalDays: 23,
    supportDays: 0,
    mrp: 18125,
    offerPrice: 14500,
    discountPercent: 20,
    outcomes: [
      "Understand GST, trademark & business models",
      "Navigate Amazon Seller Central with confidence",
      "Create single, bulk & mapped Amazon listings",
      "Run basic Amazon ad campaigns",
      "Prepare a pricing, margin & inventory worksheet",
      "Upload A+ Content & read Amazon reports",
    ],
    portfolio: [
      { title: "Amazon Listings", detail: "Single, bulk & mapped" },
      { title: "Ad Campaign Setup", detail: "Targeting, bids, budget" },
      { title: "Final Project", detail: "Reviewed by FETA faculty" },
      { title: "FETA Certificate", detail: "Awarded at ceremony" },
    ],
    eligibilityNote:
      "Live account creation and platform features are demonstrated as per Amazon eligibility and access available at the time of training. A+ Content and Brand Story require brand eligibility. Website development and advanced business implementation are covered in Courses 02 & 03.",
    days: [
      // Phase 1 — Theory Foundation
      { day: 1, moduleId: "mod_c1_1", kind: "theory", title: "FETA Orientation & E-Commerce Introduction", summary: "Academy introduction, course roadmap, e-commerce career opportunities and introduction to online selling." },
      { day: 2, moduleId: "mod_c1_1", kind: "theory", title: "Business Models, Online vs Offline Business & E-Commerce Ecosystem", summary: "B2B, B2C, D2C & dropshipping; online vs offline business; seller, buyer & logistics roles; order journey." },
      { day: 3, moduleId: "mod_c1_1", kind: "theory", title: "GST Fundamentals & Trademark", summary: "GSTIN; CGST, SGST & IGST; registration & invoices; trademark concept, classes & brand protection." },
      { day: 4, moduleId: "mod_c1_1", kind: "theory", title: "Amazon Marketplace Basics", summary: "How Amazon works for sellers; FBA, FBM & Easy Ship; Buy Box and Amazon fees overview." },
      { day: 5, moduleId: "mod_c1_1", kind: "theory", title: "Product Research & SEO Basics", summary: "Demand, competition and product selection; keywords and how buyers find products on Amazon." },
      { day: 6, moduleId: "mod_c1_1", kind: "theory", title: "Policy & Guidelines, Pricing Fundamentals", summary: "Amazon policies and compliance; product costing, fees, margin and simple profit calculation." },
      { day: 7, moduleId: "mod_c1_1", kind: "theory", title: "Amazon Advertising Basics", summary: "Sponsored Products, Brands & Display overview; budget, bids and key advertising terms." },
      // Phase 2 — Amazon Practical (PDF Day 1–23 → program Day 8–30)
      { day: 8, moduleId: "mod_c1_2", kind: "practical", title: "Real Amazon Seller Account Creation", summary: "Create a real Amazon seller account — registration steps, documents and verification." },
      { day: 9, moduleId: "mod_c1_2", kind: "practical", title: "Amazon Navigation & Interface", summary: "Seller Central dashboard, menus, settings, notifications and key sections." },
      { day: 10, dayEnd: 15, moduleId: "mod_c1_2", kind: "practical", title: "Listings — Single, Bulk & Mapping", summary: "Single listing; mapping with ASIN/EAN; bulk listing via flat files; SKUs, variations, titles & keywords." },
      { day: 16, moduleId: "mod_c1_2", kind: "practical", label: "Assessment", title: "Listing Assessment", summary: "Review listing quality, keywords and images; fix errors using the faculty checklist." },
      { day: 17, dayEnd: 18, moduleId: "mod_c1_2", kind: "practical", title: "Pricing & Inventory Management", summary: "Set selling price with fees and margin; stock tracking, replenishment and inventory records." },
      { day: 19, dayEnd: 22, moduleId: "mod_c1_2", kind: "practical", title: "Amazon Advertising", summary: "Sponsored Products auto & manual campaigns; targeting, bids & budgets; Brands, Display & ad reports." },
      { day: 23, dayEnd: 24, moduleId: "mod_c1_2", kind: "practical", title: "A+ Content & Brand Story", summary: "Create A+ Content and upload it to your listing; upload Brand Story." },
      { day: 25, dayEnd: 26, moduleId: "mod_c1_2", kind: "practical", title: "Order Management & Fulfilment Workflow", summary: "Mainly theory: order processing, dispatch, shipping and tracking; FBA vs FBM; returns, refunds and customer service." },
      { day: 27, moduleId: "mod_c1_2", kind: "practical", title: "Amazon Reports Overview", summary: "Understand business, sales & traffic, inventory and advertising reports." },
      { day: 28, dayEnd: 29, moduleId: "mod_c1_2", kind: "practical", label: "Project", title: "Doubt Clearing, Project Review & Presentation", summary: "Final doubt-clearing sessions; present your project; faculty review and feedback." },
      { day: 30, moduleId: "mod_c1_2", kind: "practical", label: "Ceremony", title: "Certification Ceremony", summary: "Celebrate your progress and receive your FETA course certificate." },
    ],
  },

  // ==========================================================================
  // COURSE 02 — Amazon Professional (60 days: 18 theory + 42 practical)
  // ==========================================================================
  {
    courseId: "course_02_professional",
    courseNo: "02",
    tagline:
      "Master computer skills, design with Canva & AI, and learn to run an Amazon business — with 42 days of hands-on practical.",
    syllabusPdfUrl: "/syllabus/feta-course-02-amazon-professional.pdf",
    format: "Offline Classroom + Guided Practical",
    durationLabel: "60 Days · 2 Months",
    totalDays: 60,
    theoryDays: 18,
    practicalDays: 42,
    supportDays: 0,
    mrp: 25000,
    offerPrice: 17500,
    discountPercent: 30,
    outcomes: [],
    portfolio: [],
    eligibilityNote:
      "Live account creation and platform features are demonstrated as per Amazon eligibility and access available at the time of training. A+ Content and Brand Story require brand eligibility.",
    days: [
      // Module 1 — Computer Basics (4 theory + 7 practical)
      { day: 1, moduleId: "mod_c2_1", kind: "theory", title: "FETA Orientation & E-Commerce Introduction", summary: "Academy introduction, course roadmap, e-commerce careers and online selling." },
      { day: 2, moduleId: "mod_c2_1", kind: "theory", title: "Computer Fundamentals", summary: "Hardware & software; input, output & storage devices; OS basics." },
      { day: 3, moduleId: "mod_c2_1", kind: "theory", title: "Windows, Files & Internet", summary: "Desktop, files & folders, shortcuts; internet, browser & safe use." },
      { day: 4, moduleId: "mod_c2_1", kind: "theory", title: "MS Word, Excel & Email Concepts", summary: "Word documents, Excel sheets & formulas; email structure & etiquette." },
      { day: 5, moduleId: "mod_c2_1", kind: "practical", title: "Computer Operation & File Management", summary: "Hands-on desktop use, creating & organising files and folders, typing practice." },
      { day: 6, moduleId: "mod_c2_1", kind: "practical", title: "Internet, Browser & Cloud Storage", summary: "Smart searching, downloads, Google Drive, sharing files & online safety." },
      { day: 7, moduleId: "mod_c2_1", kind: "practical", title: "MS Word Practice", summary: "Create & format documents, page setup, tables, business letters & printing." },
      { day: 8, dayEnd: 10, moduleId: "mod_c2_1", kind: "practical", title: "MS Excel Practice", summary: "Data entry, formatting, formulas, SUM/AVERAGE, sorting, filtering & a product/inventory sheet." },
      { day: 11, moduleId: "mod_c2_1", kind: "practical", title: "Professional Email Practice", summary: "Draft emails, subject lines, attachments, CC/BCC, enquiries & follow-ups." },
      // Module 2 — Canva Designing with AI (1 theory + 4 practical)
      { day: 12, moduleId: "mod_c2_2", kind: "theory", title: "Canva Design Fundamentals", summary: "Colour, typography, layout & hierarchy; Canva workspace & AI tools." },
      { day: 13, moduleId: "mod_c2_2", kind: "practical", title: "Social Media Creatives with AI", summary: "Templates, text, elements & Magic tools; posts, stories & promotional banners." },
      { day: 14, moduleId: "mod_c2_2", kind: "practical", title: "E-Commerce Product Creatives", summary: "Product & lifestyle images, offer banners and marketplace image guidelines." },
      { day: 15, moduleId: "mod_c2_2", kind: "practical", title: "A+ Content & Brand Story Design", summary: "Design A+ modules and Brand Story graphics in the right sizes for Amazon." },
      { day: 16, moduleId: "mod_c2_2", kind: "practical", title: "Infographics & Brand Kit", summary: "Product infographics, comparison charts, a simple brand kit, resizing & export." },
      // Module 3 — Amazon Marketplace (10 theory + 30 practical)
      { day: 17, moduleId: "mod_c2_3", kind: "theory", title: "E-Commerce Fundamentals", summary: "Online vs offline, order journey & career opportunities." },
      { day: 18, moduleId: "mod_c2_3", kind: "theory", title: "Business Models, Online vs Offline & E-Commerce Ecosystem", summary: "B2B, B2C, D2C, dropshipping; online vs offline; roles & order journey." },
      { day: 19, dayEnd: 20, moduleId: "mod_c2_3", kind: "theory", title: "GST Fundamentals & Trademark", summary: "GSTIN; CGST, SGST & IGST; invoices; trademark classes & protection." },
      { day: 21, moduleId: "mod_c2_3", kind: "theory", title: "Product Research & SEO Optimisation", summary: "Demand, competition, selection; keywords & ranking." },
      { day: 22, moduleId: "mod_c2_3", kind: "theory", title: "Amazon Policy Guidelines & Compliance", summary: "Seller policies, restricted products, compliance." },
      { day: 23, moduleId: "mod_c2_3", kind: "theory", title: "Pricing Calculations on Amazon", summary: "Cost, Amazon fees, shipping, GST, margin & profit." },
      { day: 24, moduleId: "mod_c2_3", kind: "theory", title: "Amazon Advertising", summary: "Sponsored Products, Brands & Display; bids, ACoS." },
      { day: 25, moduleId: "mod_c2_3", kind: "theory", label: "Activity", title: "Business Plan Creation Activity", summary: "Build a simple business plan for your own Amazon business." },
      { day: 26, moduleId: "mod_c2_3", kind: "theory", label: "Doubt Clearing", title: "Doubt Clearing Session", summary: "Theory revision and open doubts before practicals." },
      { day: 27, moduleId: "mod_c2_3", kind: "practical", title: "Real Amazon Seller Account Creation", summary: "Create a real seller account — registration, documents & verification." },
      { day: 28, moduleId: "mod_c2_3", kind: "practical", title: "Seller Central Navigation & Settings", summary: "Dashboard, menus, settings, permissions & notifications." },
      { day: 29, dayEnd: 36, moduleId: "mod_c2_3", kind: "practical", title: "Listings — Single, Bulk & Mapping", summary: "Single listing, ASIN/EAN mapping, flat-file bulk listing, SKUs & variations." },
      { day: 37, moduleId: "mod_c2_3", kind: "practical", label: "Assessment", title: "Listing Assessment", summary: "Quality, keyword & image review with faculty checklist." },
      { day: 38, dayEnd: 39, moduleId: "mod_c2_3", kind: "practical", title: "Pricing & Inventory Management", summary: "Pricing with fees & margin; stock tracking & replenishment." },
      { day: 40, dayEnd: 44, moduleId: "mod_c2_3", kind: "practical", title: "Amazon Advertising", summary: "Sponsored Products, Brands & Display; targeting, bids, budgets." },
      { day: 45, moduleId: "mod_c2_3", kind: "practical", label: "Doubt Clearing", title: "Advertising Doubt Clearing", summary: "Revise campaign setup and clear all ad doubts." },
      { day: 46, moduleId: "mod_c2_3", kind: "practical", label: "Assessment", title: "Live Ads Practical Assessment", summary: "Build & review a live campaign under faculty observation." },
      { day: 47, dayEnd: 48, moduleId: "mod_c2_3", kind: "practical", title: "A+ Content & Brand Story", summary: "Create & upload A+ Content; upload Brand Story." },
      { day: 49, dayEnd: 50, moduleId: "mod_c2_3", kind: "practical", title: "Order Management & Fulfilment", summary: "Partial theory, partial practical: processing, dispatch, tracking; FBA vs FBM; returns & refunds." },
      { day: 51, dayEnd: 52, moduleId: "mod_c2_3", kind: "practical", title: "Account Health & Policy Compliance", summary: "Mainly theory: health metrics, notifications, appeals & Plan of Action." },
      { day: 53, dayEnd: 54, moduleId: "mod_c2_3", kind: "practical", title: "Amazon Reports & Analysis", summary: "Business, sales & traffic, inventory & ad reports." },
      { day: 55, dayEnd: 56, moduleId: "mod_c2_3", kind: "practical", label: "Project", title: "Doubt Clearing & Project Presentation", summary: "Final doubts; present your project; faculty feedback." },
      // Module 4 — Personality Development & Certification
      { day: 57, dayEnd: 59, moduleId: "mod_c2_4", kind: "theory", title: "PD & Communication Skills", summary: "Communication, body language, professional behaviour & interview confidence." },
      { day: 60, moduleId: "mod_c2_4", kind: "practical", label: "Ceremony", title: "Certification Ceremony", summary: "Celebrate your progress and receive your FETA certificate." },
    ],
  },

  // ==========================================================================
  // COURSE 03 — Digital Commerce & Business Entrepreneurship Expert
  // (90 days: 24 theory + 58 practical + 8 extended support)
  // ==========================================================================
  {
    courseId: "course_03_expert",
    courseNo: "03",
    tagline:
      "Computers, Canva & AI, in-depth Amazon marketplace mastery, digital marketing and entrepreneurship — build, launch and grow your digital business.",
    syllabusPdfUrl: "/syllabus/feta-course-03-digital-commerce-expert.pdf",
    format: "Offline Classroom + Intensive Practical",
    durationLabel: "90 Days · 12 Weeks",
    totalDays: 90,
    theoryDays: 24,
    practicalDays: 58,
    supportDays: 8,
    mrp: 32500,
    offerPrice: 19500,
    discountPercent: 40,
    outcomes: [
      "Use Word, Excel & email for business",
      "Design creatives, A+ & infographics in Canva with AI",
      "Create single, bulk & mapped Amazon listings",
      "Run & optimise all 3 Amazon ad types",
      "Manage inventory, FBA shipments, orders & account health",
      "Plan social content & basic Meta Ads",
      "Read Amazon reports and act on the numbers",
      "Build a business plan & plan for growth",
    ],
    portfolio: [],
    eligibilityNote:
      "Live account creation, platform features and advertising formats are demonstrated as per Amazon eligibility and access available at the time of training. A+ Content, Brand Story and Sponsored Brands require brand eligibility.",
    days: [
      // Module 1 — Computer Basics (4 theory + 7 practical)
      { day: 1, moduleId: "mod_c3_1", kind: "theory", title: "FETA Orientation & E-Commerce Introduction", summary: "Academy introduction, course roadmap, e-commerce careers and online selling." },
      { day: 2, moduleId: "mod_c3_1", kind: "theory", title: "Computer Fundamentals", summary: "Hardware & software; input, output & storage devices; OS basics." },
      { day: 3, moduleId: "mod_c3_1", kind: "theory", title: "Windows, Files & Internet", summary: "Desktop, files & folders, shortcuts; internet, browser & safe use." },
      { day: 4, moduleId: "mod_c3_1", kind: "theory", title: "MS Word, Excel & Email Concepts", summary: "Word documents, Excel sheets & formulas; email structure & etiquette." },
      { day: 5, moduleId: "mod_c3_1", kind: "practical", title: "Computer Operation & File Management", summary: "Hands-on desktop use, creating & organising files and folders, typing practice." },
      { day: 6, moduleId: "mod_c3_1", kind: "practical", title: "Internet, Browser & Cloud Storage", summary: "Smart searching, downloads, Google Drive, sharing files & online safety." },
      { day: 7, moduleId: "mod_c3_1", kind: "practical", title: "MS Word Practice", summary: "Create & format documents, page setup, tables, business letters & printing." },
      { day: 8, dayEnd: 10, moduleId: "mod_c3_1", kind: "practical", title: "MS Excel Practice", summary: "Data entry, formatting, formulas, SUM/AVERAGE, sorting, filtering & a product/inventory sheet." },
      { day: 11, moduleId: "mod_c3_1", kind: "practical", title: "Professional Email Practice", summary: "Draft emails, subject lines, attachments, CC/BCC, enquiries & follow-ups." },
      // Module 2 — Canva Designing with AI (1 theory + 4 practical)
      { day: 12, moduleId: "mod_c3_2", kind: "theory", title: "Canva Design Fundamentals", summary: "Colour, typography, layout & hierarchy; Canva workspace & AI tools." },
      { day: 13, moduleId: "mod_c3_2", kind: "practical", title: "Social Media Creatives with AI", summary: "Templates, text, elements & Magic tools; posts, stories & promotional banners." },
      { day: 14, moduleId: "mod_c3_2", kind: "practical", title: "E-Commerce Product Creatives", summary: "Product & lifestyle images, offer banners and marketplace image guidelines." },
      { day: 15, moduleId: "mod_c3_2", kind: "practical", title: "A+ Content & Brand Story Design", summary: "Design A+ modules and Brand Story graphics in the right sizes for Amazon." },
      { day: 16, moduleId: "mod_c3_2", kind: "practical", title: "Infographics & Brand Kit", summary: "Product infographics, comparison charts, a simple brand kit, resizing & export." },
      // Module 3 — Amazon Marketplace In Depth (12 theory + 44 practical)
      { day: 17, moduleId: "mod_c3_3", kind: "theory", title: "E-Commerce Fundamentals", summary: "Online vs offline, order journey & careers." },
      { day: 18, moduleId: "mod_c3_3", kind: "theory", title: "Business Models, Online vs Offline & Ecosystem", summary: "B2B, B2C, D2C, dropshipping; roles & order journey." },
      { day: 19, moduleId: "mod_c3_3", kind: "theory", title: "GST Fundamentals", summary: "GSTIN; CGST, SGST & IGST; registration & invoices." },
      { day: 20, moduleId: "mod_c3_3", kind: "theory", title: "Trademark", summary: "Classes, brand identity & brand protection." },
      { day: 21, moduleId: "mod_c3_3", kind: "theory", title: "Product Research", summary: "Demand, competition & product selection." },
      { day: 22, moduleId: "mod_c3_3", kind: "theory", title: "SEO Optimisation", summary: "Keywords, titles & search ranking basics." },
      { day: 23, moduleId: "mod_c3_3", kind: "theory", title: "Amazon Policy Guidelines & Compliance", summary: "Seller policies, restricted products & compliance." },
      { day: 24, moduleId: "mod_c3_3", kind: "theory", title: "Pricing Calculations on Amazon", summary: "Cost, Amazon fees, shipping, GST & profit." },
      { day: 25, moduleId: "mod_c3_3", kind: "theory", title: "Amazon Advertising", summary: "Sponsored Products, Brands & Display; bids, ACoS." },
      { day: 26, moduleId: "mod_c3_3", kind: "theory", label: "Activity", title: "Business Plan Creation Activity", summary: "Build a simple plan for your own Amazon business." },
      { day: 27, dayEnd: 28, moduleId: "mod_c3_3", kind: "theory", label: "Doubt Clearing", title: "Doubt Clearing Session", summary: "Theory revision and open doubts before practicals." },
      { day: 29, moduleId: "mod_c3_3", kind: "practical", title: "Real Seller Account Creation", summary: "Create a real account — documents & verification." },
      { day: 30, moduleId: "mod_c3_3", kind: "practical", title: "Seller Central Navigation & Settings", summary: "Dashboard, settings, permissions & notifications." },
      { day: 31, dayEnd: 33, moduleId: "mod_c3_3", kind: "practical", title: "Single Listing Creation", summary: "Category, title, bullets, images & attributes." },
      { day: 34, dayEnd: 35, moduleId: "mod_c3_3", kind: "practical", title: "Listing Mapping", summary: "Match products using ASIN, UPC/EAN & offers." },
      { day: 36, dayEnd: 39, moduleId: "mod_c3_3", kind: "practical", title: "Bulk Listings & Variations", summary: "Flat files, category templates, SKUs & parent-child." },
      { day: 40, moduleId: "mod_c3_3", kind: "practical", title: "Listing Optimisation", summary: "Titles, bullets, backend keywords & image quality." },
      { day: 41, dayEnd: 42, moduleId: "mod_c3_3", kind: "practical", label: "Assessment", title: "Listing Assessment", summary: "Quality and keyword review with faculty checklist." },
      { day: 43, dayEnd: 44, moduleId: "mod_c3_3", kind: "practical", title: "Costing, Fees & Profitability", summary: "Fee calculator, shipping, GST, margin & profit sheets." },
      { day: 45, moduleId: "mod_c3_3", kind: "practical", title: "Inventory & Pricing Management", summary: "Stock tracking, replenishment & price updates." },
      { day: 46, moduleId: "mod_c3_3", kind: "practical", title: "FBA & FBM Fulfilment", summary: "Compare fulfilment models and when to use each." },
      { day: 47, moduleId: "mod_c3_3", kind: "practical", title: "APOB Process", summary: "Add FBA warehouses as Additional Place of Business." },
      { day: 48, moduleId: "mod_c3_3", kind: "practical", title: "FBA Shipment Creation", summary: "Create a shipment, labels, packing & send to FC." },
      { day: 49, moduleId: "mod_c3_3", kind: "practical", title: "Order Management", summary: "Order processing, dispatch, shipping & tracking." },
      { day: 50, moduleId: "mod_c3_3", kind: "practical", title: "Returns, Refunds & Customer Experience", summary: "Return handling, refunds & buyer messages." },
      { day: 51, dayEnd: 52, moduleId: "mod_c3_3", kind: "practical", title: "Account Health & Policy Compliance", summary: "Health metrics, notifications, appeals & Plan of Action." },
      { day: 53, dayEnd: 55, moduleId: "mod_c3_3", kind: "practical", title: "Infographics, A+ Content & Brand Story", summary: "Create infographics & A+; upload A+ & Brand Story." },
      { day: 56, dayEnd: 57, moduleId: "mod_c3_3", kind: "practical", title: "Sponsored Products Campaigns", summary: "Auto & manual campaigns, ad groups, budgets." },
      { day: 58, moduleId: "mod_c3_3", kind: "practical", title: "Targeting, Match Types & Bids", summary: "Keyword & product targeting, bid strategy." },
      { day: 59, moduleId: "mod_c3_3", kind: "practical", title: "Sponsored Brands", summary: "Eligibility, formats, Store page & creatives." },
      { day: 60, moduleId: "mod_c3_3", kind: "practical", title: "Sponsored Display", summary: "Audience & contextual targeting, setup, metrics." },
      { day: 61, moduleId: "mod_c3_3", kind: "practical", title: "Promotions, Deals & Coupons", summary: "Create offers that support sales and ads." },
      { day: 62, moduleId: "mod_c3_3", kind: "practical", title: "Campaign Optimisation", summary: "Search-term review, negatives, bids & ACoS." },
      { day: 63, moduleId: "mod_c3_3", kind: "practical", label: "Doubt Clearing", title: "Advertising Doubt Clearing", summary: "Revise all ad types and clear doubts." },
      { day: 64, dayEnd: 65, moduleId: "mod_c3_3", kind: "practical", label: "Assessment", title: "Live Ads Practical Assessment", summary: "Build and review a live campaign under faculty." },
      { day: 66, dayEnd: 67, moduleId: "mod_c3_3", kind: "practical", title: "Amazon & Advertising Reports", summary: "Business, sales & traffic, inventory & ad reports." },
      { day: 68, dayEnd: 70, moduleId: "mod_c3_3", kind: "practical", label: "Project", title: "Live Marketplace Implementation Project", summary: "One product end-to-end: listing, pricing & ads." },
      { day: 71, dayEnd: 72, moduleId: "mod_c3_3", kind: "practical", label: "Project", title: "Doubt Clearing & Project Presentation", summary: "Final doubts; present project; faculty feedback." },
      // Module 4 — Digital Marketing Workshop (1 theory + 2 practical)
      { day: 73, moduleId: "mod_c3_4", kind: "theory", title: "Digital Marketing Fundamentals", summary: "Ecosystem, customer journey, organic vs paid & content pillars." },
      { day: 74, moduleId: "mod_c3_4", kind: "practical", title: "Social Media Content Practical", summary: "Instagram & Facebook posts, reels & content calendar." },
      { day: 75, moduleId: "mod_c3_4", kind: "practical", title: "Meta Ads Basics Practical", summary: "Objectives, audience, budget, creatives & reporting." },
      // Module 5 — Personality Development & Communication (4 guest lectures)
      { day: 76, moduleId: "mod_c3_5", kind: "theory", label: "Guest Lecture", title: "Guest Lecture 1 — Communication Skills", summary: "Verbal & non-verbal communication, active listening." },
      { day: 77, moduleId: "mod_c3_5", kind: "theory", label: "Guest Lecture", title: "Guest Lecture 2 — Personality Development", summary: "Confidence, attitude, grooming & self-presentation." },
      { day: 78, moduleId: "mod_c3_5", kind: "theory", label: "Guest Lecture", title: "Guest Lecture 3 — Professional Presence", summary: "Body language, workplace behaviour & etiquette." },
      { day: 79, moduleId: "mod_c3_5", kind: "theory", label: "Guest Lecture", title: "Guest Lecture 4 — Career & Entrepreneurship", summary: "Interviews, career planning & the entrepreneur mindset." },
      // Module 6 — Business Launch, Extended Support & Certification
      { day: 80, moduleId: "mod_c3_6", kind: "theory", title: "Freelancing & Career Opportunities", summary: "Freelance services, pricing, portfolio & job opportunities." },
      { day: 81, moduleId: "mod_c3_6", kind: "theory", title: "Business Scaling & Automation", summary: "Growth strategies, new channels & tools to automate operations." },
      { day: 82, dayEnd: 89, moduleId: "mod_c3_6", kind: "support", title: "Extended Support Days", summary: "8 extra days for one-on-one doubt solving, business guidance & e-commerce help." },
      { day: 90, moduleId: "mod_c3_6", kind: "practical", label: "Ceremony", title: "Certification Ceremony", summary: "Celebrate your journey and receive your FETA Expert certificate." },
    ],
  },
];

/** Re-use a classroom syllabus for another edition of the same program (new course + module ids). */
function editionOf(
  baseCourseId: string,
  courseId: string,
  moduleFrom: string,
  moduleTo: string,
  patch: Partial<CourseSyllabus>
): CourseSyllabus {
  const base = classroomSyllabi.find((s) => s.courseId === baseCourseId)!;
  return {
    ...base,
    ...patch,
    courseId,
    days: base.days.map((d) => ({
      ...d,
      moduleId: d.moduleId.replace(moduleFrom, moduleTo),
      ...(d.label === "Ceremony" && patch.format?.includes("Recorded")
        ? { title: "Final Review & Online Certificate", summary: "Final project review and your FETA online certificate." }
        : {}),
    })),
  };
}

export const courseSyllabi: CourseSyllabus[] = [
  ...classroomSyllabi,
  editionOf("course_02_professional", "course_02_professional_live", "mod_c2_", "mod_c2l_", {
    format: "Live Online Classes",
    durationLabel: "60 Days · Live evening classes",
    mrp: 25000,
    offerPrice: 15999,
    discountPercent: 36,
  }),
  editionOf("course_03_expert", "course_03_expert_online", "mod_c3_", "mod_c3o_", {
    format: "Online Recorded · Self-paced",
    durationLabel: "Self-paced · 90-day curriculum",
    mrp: 24999,
    offerPrice: 12999,
    discountPercent: 48,
  }),
];

