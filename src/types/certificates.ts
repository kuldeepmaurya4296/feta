/**
 * What the public certificate check (/verify) shows: what the certificate itself says, nothing more
 * (no roll number, phone or email). Found only by the verify code printed on it, never by the certificate
 * number, because numbers run in order and looking them up would list every student's name.
 */
export interface VerifiedCertificate {
  certificateNo: string;
  verifyCode: string;
  studentName: string;
  courseTitle: string;
  issuedAt: string;
  grade?: string;
}

export const normaliseVerifyCode = (raw: string) => raw.trim().toUpperCase();

/** Verify codes look like 7KQ-29D. */
export const VERIFY_CODE = /^[A-Z0-9-]{4,20}$/;

export const NO_CERTIFICATE = "No certificate matches this code. Check it and try again.";
