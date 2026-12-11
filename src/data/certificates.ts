import { Certificate } from "./types";

/** Issued certificates — one per student per course. */
export const initialCertificates: Certificate[] = [
  {
    _id: "cert_01",
    certificateNo: "FETA-CERT-2026-006",
    studentId: "stu_06",
    courseId: "course_03_expert",
    enrollmentId: "enr_06",
    issuedAt: "2026-12-01",
    ceremonyDate: "2026-12-01",
    verifyCode: "7KQ-29D",
    grade: "Distinction",
    createdAt: "2026-12-01T12:00:00Z",
  },
];
