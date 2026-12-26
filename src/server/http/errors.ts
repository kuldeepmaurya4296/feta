import "server-only";
import { z } from "zod";
import type { AppError, ErrorCode } from "@/lib/result";

/** HTTP status for each error code (docs/backend/02-architecture.md §6). */
export const STATUS: Record<ErrorCode, number> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  profile_incomplete: 403,
  second_step_required: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  rate_limited: 429,
  unknown: 500,
  unavailable: 503,
};

/** Thrown inside services when a request must stop; the handler turns it into the JSON error shape. */
export class HttpError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly field?: string,
    /** Seconds, for 429 and 503. */
    public readonly retryAfter?: number
  ) {
    super(message);
    this.name = "HttpError";
  }
  toAppError(): AppError {
    return { code: this.code, message: this.message, ...(this.field ? { field: this.field } : {}) };
  }
}

export const GENERIC_MESSAGE = "Something went wrong. Please try again.";

/** First zod issue as a form error: the field is the dotted path, so pages can focus that input. */
export function zodToAppError(error: z.ZodError): AppError {
  const issue = error.issues[0];
  const field = issue?.path.length ? issue.path.join(".") : undefined;
  if (issue?.code === "unrecognized_keys") {
    return { code: "invalid", message: `Unknown field: ${issue.keys.join(", ")}.`, field: issue.keys[0] };
  }
  return { code: "invalid", message: issue?.message ?? "Check the form and try again.", ...(field ? { field } : {}) };
}

/** MongoDB duplicate-key error (E11000), for unique indexes. */
export const isDuplicateKey = (e: unknown): boolean =>
  typeof e === "object" && e !== null && "code" in e && (e as { code: unknown }).code === 11000;
