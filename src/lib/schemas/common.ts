import { z } from "zod";
import { fail, ok, type Result } from "@/lib/result";
import { validateEmail, validateIndianPhone, validateUrl } from "@/lib/validation";

/**
 * Shared field rules. The forms check input with these through the service layer today,
 * and the API will check the same request bodies with the same schemas.
 */
export const requiredText = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long (max ${max} characters).`);

export const optionalText = (max = 2000) => z.string().trim().max(max, `Keep it under ${max} characters.`).optional().default("");

export const indianPhone = z.string().trim().superRefine((v, ctx) => {
  const err = validateIndianPhone(v);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

export const optionalIndianPhone = z.string().trim().optional().default("").superRefine((v, ctx) => {
  if (!v) return;
  const err = validateIndianPhone(v);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

export const optionalEmail = z.string().trim().optional().default("").superRefine((v, ctx) => {
  const err = validateEmail(v, false);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

export const requiredEmail = z.string().trim().superRefine((v, ctx) => {
  const err = validateEmail(v, true);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

export const optionalUrl = z.string().trim().optional().default("").superRefine((v, ctx) => {
  const err = validateUrl(v, false);
  if (err) ctx.addIssue({ code: "custom", message: err });
});

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-01-31.");
export const rupees = (label = "Amount") => z.coerce.number().finite(`${label} must be a number.`).int(`${label} must be whole rupees.`);
export const id = z.string().min(1);

export const paymentMode = z.enum(["UPI", "Cash", "Bank Transfer", "Card", "Net Banking"]);

/** Paging and search for list endpoints. */
export const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
});
export type ListQuery = z.input<typeof listQuery>;

/** Checks input against a schema; the first problem becomes the error the form shows. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): Result<z.output<S>> {
  const res = schema.safeParse(input);
  if (res.success) return ok(res.data);
  const issue = res.error.issues[0];
  return fail("invalid", issue?.message ?? "Please check the form.", issue?.path.map(String).join(".") || undefined);
}
