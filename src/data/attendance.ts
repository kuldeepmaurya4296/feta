import { AttendanceRecord } from "./types";

const markedAttendance: AttendanceRecord[] = [
  // Dec 02
  { _id: "att_01", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-02", status: "present", dayNumber: 12, topicTitle: "Canva Fundamentals & Workspace", markedBy: "Admin", createdAt: "2026-12-02T11:10:00Z" },
  { _id: "att_02", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-02", status: "present", dayNumber: 12, topicTitle: "Canva Fundamentals & Workspace", markedBy: "Admin", createdAt: "2026-12-02T11:10:00Z" },
  { _id: "att_03", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-02", status: "present", dayNumber: 2, topicTitle: "Computer Fundamentals & Windows", markedBy: "Admin", createdAt: "2026-12-02T18:40:00Z" },
  { _id: "att_04", studentId: "stu_04", batchId: "batch_feta_02", date: "2026-12-02", status: "present", dayNumber: 2, topicTitle: "Computer Fundamentals & Windows", markedBy: "Admin", createdAt: "2026-12-02T18:40:00Z" },
  { _id: "att_05", studentId: "stu_05", batchId: "batch_feta_03", date: "2026-12-02", status: "present", dayNumber: 2, topicTitle: "Online vs Offline Business Models", markedBy: "Admin", createdAt: "2026-12-02T15:10:00Z" },

  // Dec 03
  { _id: "att_06", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-03", status: "present", dayNumber: 13, topicTitle: "Social Media Creatives with AI", markedBy: "Admin", createdAt: "2026-12-03T11:10:00Z" },
  { _id: "att_07", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-03", status: "present", dayNumber: 13, topicTitle: "Social Media Creatives with AI", markedBy: "Admin", createdAt: "2026-12-03T11:10:00Z" },
  { _id: "att_08", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-03", status: "late", dayNumber: 3, topicTitle: "Internet Safety & Cloud Storage", markedBy: "Admin", createdAt: "2026-12-03T18:40:00Z" },
  { _id: "att_09", studentId: "stu_04", batchId: "batch_feta_02", date: "2026-12-03", status: "present", dayNumber: 3, topicTitle: "Internet Safety & Cloud Storage", markedBy: "Admin", createdAt: "2026-12-03T18:40:00Z" },
  { _id: "att_10", studentId: "stu_05", batchId: "batch_feta_03", date: "2026-12-03", status: "present", dayNumber: 3, topicTitle: "GST Fundamentals & Trademark", markedBy: "Admin", createdAt: "2026-12-03T15:10:00Z" },

  // Dec 04
  { _id: "att_11", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-04", status: "present", dayNumber: 14, topicTitle: "eCommerce Product Creatives", markedBy: "Admin", createdAt: "2026-12-04T11:10:00Z" },
  { _id: "att_12", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-04", status: "present", dayNumber: 14, topicTitle: "eCommerce Product Creatives", markedBy: "Admin", createdAt: "2026-12-04T11:10:00Z" },
  { _id: "att_13", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-04", status: "absent", dayNumber: 4, topicTitle: "MS Word, Excel & Email Basics", markedBy: "Admin", createdAt: "2026-12-04T18:40:00Z" },
  { _id: "att_14", studentId: "stu_04", batchId: "batch_feta_02", date: "2026-12-04", status: "present", dayNumber: 4, topicTitle: "MS Word, Excel & Email Basics", markedBy: "Admin", createdAt: "2026-12-04T18:40:00Z" },
  { _id: "att_15", studentId: "stu_05", batchId: "batch_feta_03", date: "2026-12-04", status: "present", dayNumber: 4, topicTitle: "Amazon Marketplace Basics", markedBy: "Admin", createdAt: "2026-12-04T15:10:00Z" },

  // Dec 05
  { _id: "att_16", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-05", status: "present", dayNumber: 15, topicTitle: "A+ Content & Brand Story Design", markedBy: "Admin", createdAt: "2026-12-05T11:10:00Z" },
  { _id: "att_17", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-05", status: "present", dayNumber: 15, topicTitle: "A+ Content & Brand Story Design", markedBy: "Admin", createdAt: "2026-12-05T11:10:00Z" },
  { _id: "att_18", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-05", status: "present", dayNumber: 5, topicTitle: "Practical File Management", markedBy: "Admin", createdAt: "2026-12-05T18:40:00Z" },
  { _id: "att_19", studentId: "stu_05", batchId: "batch_feta_03", date: "2026-12-05", status: "late", dayNumber: 5, topicTitle: "Product Research & SEO Basics", markedBy: "Admin", createdAt: "2026-12-05T15:20:00Z" },

  // Dec 07
  { _id: "att_20", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-07", status: "present", dayNumber: 16, topicTitle: "Infographics & Brand Kit", markedBy: "Admin", createdAt: "2026-12-07T11:10:00Z" },
  { _id: "att_21", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-07", status: "absent", dayNumber: 16, topicTitle: "Infographics & Brand Kit", markedBy: "Admin", createdAt: "2026-12-07T11:10:00Z" },
  { _id: "att_22", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-07", status: "present", dayNumber: 6, topicTitle: "Google Drive & Cloud Workflows", markedBy: "Admin", createdAt: "2026-12-07T18:40:00Z" },
  { _id: "att_23", studentId: "stu_04", batchId: "batch_feta_02", date: "2026-12-07", status: "present", dayNumber: 6, topicTitle: "Google Drive & Cloud Workflows", markedBy: "Admin", createdAt: "2026-12-07T18:40:00Z" },
  { _id: "att_24", studentId: "stu_05", batchId: "batch_feta_03", date: "2026-12-07", status: "present", dayNumber: 6, topicTitle: "Policy, Guidelines & Pricing", markedBy: "Admin", createdAt: "2026-12-07T15:10:00Z" },
  { _id: "att_25", studentId: "stu_06", batchId: "batch_feta_01", date: "2026-10-15", status: "present", dayNumber: 1, topicTitle: "FETA Orientation", markedBy: "Admin", createdAt: "2026-10-15T11:10:00Z" },
];

/** Batch → the course it teaches, so every record knows its course. */
const BATCH_COURSE: Record<string, string> = {
  batch_feta_00: "course_03_expert",
  batch_feta_01: "course_03_expert",
  batch_feta_02: "course_02_professional",
  batch_feta_03: "course_01_launchpad",
  batch_feta_live_01: "course_02_professional_live",
};

export const initialAttendance: AttendanceRecord[] = [
  ...markedAttendance.map((a) => ({
    ...a,
    courseId: a.courseId || BATCH_COURSE[a.batchId],
    source: a.source || ("manual" as const),
  })),
  // Live class Day 1 (live_01) — auto: watched 80% → present
  {
    _id: "att_live_01",
    studentId: "stu_09",
    batchId: "batch_feta_live_01",
    courseId: "course_02_professional_live",
    date: "2026-12-08",
    status: "present",
    source: "auto_live",
    watchedPercent: 80,
    liveSessionId: "live_01",
    dayNumber: 1,
    topicTitle: "FETA Orientation & E-Commerce Introduction",
    markedBy: "Auto (live watch time)",
    createdAt: "2026-12-08T16:00:00Z",
  },
];

