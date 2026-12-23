import { z } from "zod";
import { requiredText } from "./common";

export const MIN_PASSWORD_LENGTH = 8;

export const identifierSchema = requiredText("Email, phone or roll number", 120);

export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(128, "Use at most 128 characters.")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Use letters and at least one number.");

export const otpChannelSchema = z.enum(["email", "whatsapp", "sms"]);
export const otpCodeSchema = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.");

export const passwordSignInSchema = z.object({ identifier: identifierSchema, password: z.string().min(1, "Enter your password.") });
export const otpRequestSchema = z.object({
  identifier: identifierSchema,
  channel: otpChannelSchema,
  purpose: z.enum(["login", "reset", "registration"]).default("login"),
});
export const otpVerifySchema = z.object({ identifier: identifierSchema, code: otpCodeSchema });
export const resetPasswordSchema = z.object({ identifier: identifierSchema, code: otpCodeSchema, password: passwordSchema });
export const changePasswordSchema = z.object({ current: z.string().default(""), password: passwordSchema });
