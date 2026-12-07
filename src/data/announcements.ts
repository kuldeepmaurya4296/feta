import { Announcement } from "./types";

export const initialAnnouncements: Announcement[] = [
  {
    _id: "ann_01",
    batchId: "all",
    title: "Live Implementation Workshop: AI Product Photography & Ads",
    message:
      "Join today's hands-on session at 11:00 AM IST. Keep your Canva Brand Kit & 2 product photos ready.",
    liveLink: "https://meet.google.com/feta-live-class",
    type: "live_class",
    createdAt: "2026-12-07T08:30:00Z",
  },
  {
    _id: "ann_02",
    batchId: "batch_feta_01",
    title: "Module 2 Quiz Deadline Reminder",
    message:
      "Complete Module 1 & pass the Module 1 Quiz (60%+) to unlock Module 2 (Canva Design & Brand Creatives).",
    type: "notice",
    createdAt: "2026-12-06T10:00:00Z",
  },
];
