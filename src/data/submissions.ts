import { PracticalSubmission } from "./types";

export const initialSubmissions: PracticalSubmission[] = [
  {
    _id: "sub_01",
    studentId: "stu_01",
    lessonId: "les_c3_1",
    moduleId: "mod_c3_1",
    projectUrl: "https://docs.google.com/spreadsheets/d/demo-margin-sheet-aarav",
    notes: "Created MS Excel SKU pricing & Amazon margin reconciliation sheet.",
    status: "approved",
    adminFeedback: "Clean Excel formulas & accurate FBA closing fee calculation!",
    submittedAt: "2026-12-02T15:00:00Z",
  },
  {
    _id: "sub_02",
    studentId: "stu_02",
    lessonId: "les_c3_2",
    moduleId: "mod_c3_2",
    projectUrl: "https://www.canva.com/design/demo-zoya-infographic",
    notes: "Created Canva Brand Kit & 3 Amazon A+ product infographics.",
    status: "pending",
    submittedAt: "2026-12-06T17:20:00Z",
  },
];
