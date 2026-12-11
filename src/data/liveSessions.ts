import { LiveSession, LiveWatchLog } from "./types";

/**
 * Live online classes for the live batch. Attendance for these is automatic:
 * a student who watched at least 50% of the class while it was live is present.
 * Session 1 is already finalized; session 2 is waiting for admin to finalize.
 */
export const initialLiveSessions: LiveSession[] = [
  {
    _id: "live_01",
    courseId: "course_02_professional_live",
    batchId: "batch_feta_live_01",
    title: "Day 1 · FETA Orientation & E-Commerce Introduction",
    dayNumber: 1,
    startAt: "2026-12-08T13:30:00Z",
    endAt: "2026-12-08T15:30:00Z",
    joinUrl: "https://meet.google.com/feta-live-pro",
    finalizedAt: "2026-12-08T16:00:00Z",
    createdAt: "2026-12-05T09:00:00Z",
  },
  {
    _id: "live_02",
    courseId: "course_02_professional_live",
    batchId: "batch_feta_live_01",
    title: "Day 2 · Computer Fundamentals",
    dayNumber: 2,
    startAt: "2026-12-09T13:30:00Z",
    endAt: "2026-12-09T15:30:00Z",
    joinUrl: "https://meet.google.com/feta-live-pro",
    createdAt: "2026-12-05T09:00:00Z",
  },
  {
    _id: "live_03",
    courseId: "course_02_professional_live",
    batchId: "batch_feta_live_01",
    title: "Day 3 · Windows, Files & Internet",
    dayNumber: 3,
    startAt: "2026-12-10T13:30:00Z",
    endAt: "2026-12-10T15:30:00Z",
    joinUrl: "https://meet.google.com/feta-live-pro",
    createdAt: "2026-12-05T09:00:00Z",
  },
  {
    _id: "live_04",
    courseId: "course_02_professional_live",
    batchId: "batch_feta_live_01",
    title: "Day 4 · MS Word, Excel & Email Concepts",
    dayNumber: 4,
    startAt: "2026-12-11T13:30:00Z",
    endAt: "2026-12-11T15:30:00Z",
    joinUrl: "https://meet.google.com/feta-live-pro",
    createdAt: "2026-12-05T09:00:00Z",
  },
  {
    _id: "live_05",
    courseId: "course_02_professional_live",
    batchId: "batch_feta_live_01",
    title: "Day 5 · Computer Operation & File Management",
    dayNumber: 5,
    startAt: "2026-12-12T13:30:00Z",
    endAt: "2026-12-12T15:30:00Z",
    joinUrl: "https://meet.google.com/feta-live-pro",
    createdAt: "2026-12-05T09:00:00Z",
  },
];

export const initialLiveWatchLogs: LiveWatchLog[] = [
  // Session 1: watched 96 of 120 minutes (80%) → present (already finalized)
  { _id: "lw_01", sessionId: "live_01", studentId: "stu_09", joinedAt: "2026-12-08T13:30:00Z", leftAt: "2026-12-08T15:06:00Z" },
  // Session 2: two short visits, 36 of 120 minutes (30%) → absent when finalized
  { _id: "lw_02", sessionId: "live_02", studentId: "stu_09", joinedAt: "2026-12-09T13:40:00Z", leftAt: "2026-12-09T14:00:00Z" },
  { _id: "lw_03", sessionId: "live_02", studentId: "stu_09", joinedAt: "2026-12-09T15:10:00Z", leftAt: "2026-12-09T15:26:00Z" },
  // Session 3: 70 of 120 minutes (58%) → present when finalized
  { _id: "lw_04", sessionId: "live_03", studentId: "stu_09", joinedAt: "2026-12-10T13:35:00Z", leftAt: "2026-12-10T14:45:00Z" },
];
