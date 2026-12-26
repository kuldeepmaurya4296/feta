import "server-only";
import { fail, ok, type Result } from "@/lib/result";
import { col } from "../db/collections";

import { NO_CERTIFICATE, normaliseVerifyCode, VERIFY_CODE, type VerifiedCertificate } from "@/types/certificates";

/** Public certificate check (`/verify`); see src/types/certificates.ts. Not cached, so a revoked certificate stops verifying at once. */
export async function verifyCertificate(rawCode: string): Promise<Result<VerifiedCertificate>> {
  const code = normaliseVerifyCode(rawCode);
  const notFound = fail("not_found", NO_CERTIFICATE);
  if (!VERIFY_CODE.test(code)) return notFound;
  const cert = await col("certificates").findOne({ verifyCode: code });
  if (!cert) return notFound;
  const [student, course] = await Promise.all([
    col("students").findOne({ _id: cert.studentId }, { projection: { name: 1 } }),
    col("courses").findOne({ _id: cert.courseId }, { projection: { title: 1 } }),
  ]);
  if (!student) return notFound;
  return ok({
    certificateNo: cert.certificateNo,
    verifyCode: cert.verifyCode,
    studentName: student.name,
    courseTitle: course?.title ?? "",
    issuedAt: cert.issuedAt,
    ...(cert.grade ? { grade: cert.grade } : {}),
  });
}
