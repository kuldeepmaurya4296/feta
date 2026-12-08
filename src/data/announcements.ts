import { Announcement } from "./types";

export const initialAnnouncements: Announcement[] = [
  {
    _id: "ann_01",
    batchId: "all",
    title: "Live Workshop: Amazon FBA Shipment & Sponsored Ads",
    message:
      "Join today's hands-on classroom session at 11:00 AM IST. Keep your Seller Central practice checklist & Canva Brand Kit ready.",
    liveLink: "https://meet.google.com/feta-live-class",
    type: "live_class",
    createdAt: "2026-12-07T08:30:00Z",
  },
  {
    _id: "ann_02",
    batchId: "batch_feta_01",
    title: "Module 2 Quiz Deadline Reminder",
    message:
      "Complete Module 1 (Computer Basics) & pass the checkpoint quiz (60%+) to unlock Module 2 (Canva Designing with AI).",
    type: "notice",
    createdAt: "2026-12-06T10:00:00Z",
  },
  {
    _id: "ann_03",
    batchId: "batch_feta_02",
    title: "Listing Assessment Scheduled",
    message:
      "Prepare 1 single listing, 1 variation flat-file, and 1 mapped ASIN for the faculty Listing Assessment.",
    type: "assessment",
    createdAt: "2026-12-07T12:00:00Z",
  },
  {
    _id: "ann_04",
    batchId: "batch_feta_03",
    title: "Phase 2 Practical Assignment: Seller Central Navigation",
    message:
      "Submit your Seller Central shipping template & tax setup screenshot in the Lesson Practical tab.",
    type: "assignment",
    createdAt: "2026-12-07T15:00:00Z",
  },
];
