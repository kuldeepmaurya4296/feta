import {
  Assessment,
  AssessmentResult,
  GuestLecture,
  SupportTicket,
} from "./types";

export const initialAssessments: Assessment[] = [
  {
    _id: "asmt_c1_listing",
    courseId: "course_01_launchpad",
    moduleId: "mod_c1_2",
    dayNumber: 16,
    title: "Listing Assessment (Single, Bulk & Mapping)",
    rubricItems: [
      "Accurate product title, bullet points & backend search terms",
      "Valid HSN/GST & pricing margin calculation",
      "Clean bulk flat-file upload without feed errors",
    ],
    passingScore: 70,
    createdAt: "2026-11-15T09:00:00Z",
  },
  {
    _id: "asmt_c2_ads",
    courseId: "course_02_professional",
    moduleId: "mod_c2_3",
    dayNumber: 46,
    title: "Live Ads Practical Assessment",
    rubricItems: [
      "Auto + Manual Sponsored Products campaign structure",
      "Keyword match types & negative keyword harvesting",
      "ACOS & daily budget optimization rationale",
    ],
    passingScore: 70,
    createdAt: "2026-11-15T09:00:00Z",
  },
  {
    _id: "asmt_c3_project",
    courseId: "course_03_expert",
    moduleId: "mod_c3_3",
    dayNumber: 68,
    title: "Live Marketplace Implementation Project",
    rubricItems: [
      "Complete Seller Central catalog + A+ Content layout",
      "APOB & FBA shipment plan readiness",
      "Sponsored Ads & Account Health POA readiness",
    ],
    passingScore: 75,
    createdAt: "2026-11-15T09:00:00Z",
  },
];

export const initialAssessmentResults: AssessmentResult[] = [
  {
    _id: "ares_01",
    assessmentId: "asmt_c3_project",
    studentId: "stu_06",
    score: 92,
    passed: true,
    remarks: "Excellent live catalog, FBA plan, and ad structure.",
    checkedItems: [
      "Complete Seller Central catalog + A+ Content layout",
      "APOB & FBA shipment plan readiness",
      "Sponsored Ads & Account Health POA readiness",
    ],
    gradedAt: "2026-11-28T16:00:00Z",
  },
];

export const initialGuestLectures: GuestLecture[] = [
  {
    _id: "gl_01",
    courseId: "course_03_expert",
    batchId: "batch_feta_01",
    dayNumber: 76,
    title: "Business & Client Communication Skills",
    speakerName: "Abdul Quadir",
    speakerRole: "Lead eCommerce Mentor, Fakhri IT Services",
    scheduledDate: "2027-02-10",
    attendedStudentIds: ["stu_06"],
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    _id: "gl_02",
    courseId: "course_03_expert",
    batchId: "batch_feta_01",
    dayNumber: 77,
    title: "Personality Development & Professional Confidence",
    speakerName: "FETA Guest Faculty",
    speakerRole: "Corporate Soft Skills Coach",
    scheduledDate: "2027-02-11",
    attendedStudentIds: ["stu_06"],
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    _id: "gl_03",
    courseId: "course_03_expert",
    batchId: "batch_feta_01",
    dayNumber: 78,
    title: "Professional Presence & Client Pitching",
    speakerName: "Fakhri Senior Strategist",
    speakerRole: "Marketplace Growth Lead",
    scheduledDate: "2027-02-12",
    attendedStudentIds: [],
    createdAt: "2026-12-01T10:00:00Z",
  },
  {
    _id: "gl_04",
    courseId: "course_03_expert",
    batchId: "batch_feta_01",
    dayNumber: 79,
    title: "Career, Agency & Entrepreneurship Roadmap",
    speakerName: "Abdul Quadir",
    speakerRole: "Founder & Mentor",
    scheduledDate: "2027-02-13",
    attendedStudentIds: [],
    createdAt: "2026-12-01T10:00:00Z",
  },
];

export const initialSupportTickets: SupportTicket[] = [
  {
    _id: "sup_01",
    studentId: "stu_01",
    courseId: "course_03_expert",
    type: "doubt",
    topic: "Amazon FBA FNSKU Barcode Label Size",
    message: "Should we print 40-up A4 stickers or thermal 50x25mm labels for FBA inbound boxes?",
    status: "resolved",
    adminReply: "Use thermal 50x25mm labels or 24/40-up A4 sheets — ensure barcode & title are crisp.",
    createdAt: "2026-12-05T11:30:00Z",
  },
  {
    _id: "sup_02",
    studentId: "stu_02",
    courseId: "course_03_expert",
    type: "extended_support",
    topic: "1-on-1 Seller Account Launch Review",
    message: "Want to schedule a 30-min Extended Support session to verify GST & brand approval docs.",
    preferredDate: "2026-12-12",
    status: "open",
    createdAt: "2026-12-07T09:15:00Z",
  },
];
