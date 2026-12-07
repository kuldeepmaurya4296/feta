import { AttendanceRecord } from "./types";

export const initialAttendance: AttendanceRecord[] = [
  // Dec 03
  { _id: "att_01", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-03", status: "present", markedBy: "Admin", createdAt: "2026-12-03T11:10:00Z" },
  { _id: "att_02", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-03", status: "present", markedBy: "Admin", createdAt: "2026-12-03T11:10:00Z" },
  { _id: "att_03", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-03", status: "late", markedBy: "Admin", createdAt: "2026-12-03T18:40:00Z" },
  { _id: "att_04", studentId: "stu_06", batchId: "batch_feta_00", date: "2026-10-12", status: "present", markedBy: "Admin", createdAt: "2026-10-12T11:10:00Z" },

  // Dec 04
  { _id: "att_05", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-04", status: "present", markedBy: "Admin", createdAt: "2026-12-04T11:10:00Z" },
  { _id: "att_06", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-04", status: "present", markedBy: "Admin", createdAt: "2026-12-04T11:10:00Z" },
  { _id: "att_07", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-04", status: "absent", markedBy: "Admin", createdAt: "2026-12-04T18:40:00Z" },
  { _id: "att_08", studentId: "stu_06", batchId: "batch_feta_00", date: "2026-10-13", status: "present", markedBy: "Admin", createdAt: "2026-10-13T11:10:00Z" },

  // Dec 05
  { _id: "att_09", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-05", status: "present", markedBy: "Admin", createdAt: "2026-12-05T11:10:00Z" },
  { _id: "att_10", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-05", status: "present", markedBy: "Admin", createdAt: "2026-12-05T11:10:00Z" },
  { _id: "att_11", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-05", status: "present", markedBy: "Admin", createdAt: "2026-12-05T18:40:00Z" },
  { _id: "att_12", studentId: "stu_06", batchId: "batch_feta_00", date: "2026-10-14", status: "present", markedBy: "Admin", createdAt: "2026-10-14T11:10:00Z" },

  // Dec 06
  { _id: "att_13", studentId: "stu_01", batchId: "batch_feta_01", date: "2026-12-06", status: "present", markedBy: "Admin", createdAt: "2026-12-06T11:10:00Z" },
  { _id: "att_14", studentId: "stu_02", batchId: "batch_feta_01", date: "2026-12-06", status: "absent", markedBy: "Admin", createdAt: "2026-12-06T11:10:00Z" },
  { _id: "att_15", studentId: "stu_03", batchId: "batch_feta_02", date: "2026-12-06", status: "present", markedBy: "Admin", createdAt: "2026-12-06T18:40:00Z" },
  { _id: "att_16", studentId: "stu_06", batchId: "batch_feta_00", date: "2026-10-15", status: "present", markedBy: "Admin", createdAt: "2026-10-15T11:10:00Z" },

  // Batch 02
  { _id: "att_17", studentId: "stu_04", batchId: "batch_feta_02", date: "2026-12-06", status: "present", markedBy: "Admin", createdAt: "2026-12-06T18:40:00Z" },
  { _id: "att_18", studentId: "stu_05", batchId: "batch_feta_02", date: "2026-12-06", status: "late", markedBy: "Admin", createdAt: "2026-12-06T18:40:00Z" },
];
