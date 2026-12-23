import { z } from "zod";
import {
  id,
  indianPhone,
  isoDate,
  optionalEmail,
  optionalIndianPhone,
  optionalText,
  paymentMode,
  requiredEmail,
  requiredText,
  rupees,
} from "./common";
import { passwordSchema } from "./auth";

export const consentSchema = z.object({
  acceptedAt: z.string().min(1),
  policyVersion: z.string().min(1),
  recordedBy: z.enum(["self", "staff"]),
  marketing: z.boolean().optional(),
});

export const idProofSchema = z.object({
  kind: z.literal("id_proof"),
  idType: z.enum(["aadhaar", "pan", "passport", "driving_licence", "voter_id", "other"]),
  label: requiredText("Document name", 80),
  url: z.string().min(1, "Upload the file."),
  fileName: z.string().min(1),
  sizeBytes: z.number().optional(),
});

/** Registration from the website or the centre. Consent is required (DPDP Act). */
export const registrationSchema = z.object({
  name: requiredText("Full name", 100),
  email: optionalEmail,
  phone: indianPhone,
  city: optionalText(80),
  education: optionalText(120),
  dob: z.string().optional(),
  gender: z.string().optional(),
  address: optionalText(300),
  currentRole: z.string().optional(),
  guardianName: optionalText(100),
  guardianPhone: optionalIndianPhone,
  careerGoal: optionalText(500),
  photoUrl: z.string().optional(),
  batchId: z.string().default(""),
  courseId: id.optional(),
  totalFee: rupees("Fee").min(0),
  initialPayment: rupees("Payment").min(0),
  paymentMode,
  channel: z.enum(["online", "centre"]).optional(),
  consent: consentSchema,
  idProof: idProofSchema.optional(),
  /** Code sent to the student's email (or phone) before a website registration. Not needed at the centre. */
  contactCode: z.string().trim().optional(),
}).superRefine((v, ctx) => {
  if (v.channel !== "centre" && !v.email)
    ctx.addIssue({ code: "custom", path: ["email"], message: "Enter your email address. We send your registration code to it." });
});
export type RegistrationInput = z.input<typeof registrationSchema>;

export const staffAccountSchema = z.object({
  role: z.enum(["admin", "front_desk", "trainer"]),
  name: requiredText("Name", 100),
  email: requiredEmail,
  phone: indianPhone,
  facultyId: z.string().optional(),
  password: passwordSchema,
});

export const contactEnquirySchema = z.object({
  name: requiredText("Full name", 100),
  phone: indianPhone,
  email: optionalEmail,
  message: requiredText("Message", 2000),
  courseId: z.string().optional(),
});

export const enquiryNoteSchema = requiredText("Note", 1000);
export const followUpSchema = isoDate.optional();
