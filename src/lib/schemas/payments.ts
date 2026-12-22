import { z } from "zod";
import { id, optionalText, paymentMode, requiredText, rupees } from "./common";

export const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{3,20}$/, "Use 3–20 capital letters or numbers for the code."),
  percent: z.coerce.number().int("Use a whole number.").min(1, "Discount must be between 1 and 100%.").max(100, "Discount must be between 1 and 100%."),
  active: z.boolean(),
  expiresOn: z.string().optional(),
  usageLimit: z.coerce.number().int().positive("Usage limit must be a whole number above 0.").optional(),
  courseIds: z.array(id).optional(),
});

export const refundSchema = z.object({
  paymentId: id,
  amount: rupees("Refund amount").positive("Enter the refund amount."),
  mode: paymentMode,
  reason: requiredText("Reason", 300),
  referenceId: optionalText(80),
});

export const centrePaymentSchema = z.object({
  studentId: id,
  courseId: id,
  amount: rupees().positive("Enter an amount above ₹0."),
  mode: paymentMode,
  note: optionalText(200),
});

export const purchaseSchema = z.object({
  courseId: id,
  paymentMode,
  couponCode: z.string().trim().toUpperCase().optional(),
});

export const billingSchema = z.object({
  gstEnabled: z.boolean(),
  legalName: optionalText(150),
  gstin: z.string().trim().toUpperCase().default(""),
  hsnSac: requiredText("HSN / SAC code", 10),
  ratePercent: z.coerce.number().min(0, "GST rate must be between 0 and 28%.").max(28, "GST rate must be between 0 and 28%."),
  pricesIncludeGst: z.literal(true).default(true),
  splitType: z.enum(["cgst_sgst", "igst"]),
});
