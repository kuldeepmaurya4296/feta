import { PracticalSubmission } from "./types";

export const initialSubmissions: PracticalSubmission[] = [
  {
    _id: "sub_01",
    studentId: "stu_01",
    lessonId: "les_feta_102",
    moduleId: "mod_feta_1",
    projectUrl: "https://docs.google.com/spreadsheets/d/demo-margin-sheet-aarav",
    notes: "Calculated 28% net margin on Home & Kitchen SKU.",
    status: "approved",
    adminFeedback: "Great breakdown on FBA closing fee & packaging!",
    submittedAt: "2026-12-02T15:00:00Z",
  },
  {
    _id: "sub_02",
    studentId: "stu_02",
    lessonId: "les_feta_201",
    moduleId: "mod_feta_2",
    projectUrl: "https://www.canva.com/design/demo-zoya-infographic",
    notes: "Created 3 product benefit infographic slides.",
    status: "pending",
    submittedAt: "2026-12-06T17:20:00Z",
  },
];
