/**
 * Outcome of an action that can fail with a message the user should see.
 * The service layer and, later, the API use the same shape.
 */
export type ErrorCode =
  | "invalid"
  | "not_found"
  | "forbidden"
  | "unauthenticated"
  | "conflict"
  | "rate_limited"
  | "second_step_required"
  /** A new Google user who hasn't finished the registration profile yet. */
  | "profile_incomplete"
  /** The request body or file is over the size limit. */
  | "too_large"
  | "unavailable"
  | "unknown";

export interface AppError {
  code: ErrorCode;
  message: string;
  /** Form field the error belongs to, when there is one. */
  field?: string;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };

export const ok = <T,>(data: T): Result<T> => ({ ok: true, data });

export const fail = (code: ErrorCode, message: string, field?: string): { ok: false; error: AppError } => ({
  ok: false,
  error: { code, message, field },
});
