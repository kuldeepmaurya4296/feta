import "server-only";
import type { AccountRole, CourseSyllabus, OutboxMessage } from "@/data/types";

/**
 * Shapes of the documents only the server has (docs/backend/03-database.md). Collections that the browser
 * store also holds keep the types from src/data/types.ts. Their dates stay ISO strings for now, exactly as
 * the shared rules read them; each area moves its timestamps to `Date` when its repo is written.
 * Collections here use `Date`, because TTL indexes only work on dates.
 */

export type UserStatus = "active" | "disabled" | "pending_profile";

export interface UserDoc {
  _id: string;
  role: AccountRole;
  status: UserStatus;
  name: string;
  /** Lowercased and trimmed. Absent, not "", when there is none. */
  email?: string;
  emailVerified: boolean;
  /** 10 digits. */
  phone?: string;
  phoneVerified: boolean;
  /** `scrypt$1$N$r$p$salt$hash` (see src/server/auth/password.ts). Never sent to a browser. */
  passwordHash?: string;
  googleSub?: string;
  /** Raised to end every session of this user (password change, disable, sign out everywhere). */
  tokenVersion: number;
  studentId?: string;
  facultyId?: string;
  createdAt: Date;
  updatedAt: Date;
  lastSignInAt?: Date;
}

export type OtpPurpose = "login" | "reset" | "registration" | "second_step" | "link_google" | "post_registration";

export interface OtpCodeDoc {
  _id: string;
  /** HMAC of the normalised email or phone, never the address itself. */
  identifier: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  sentAt: Date;
  expiresAt: Date;
  userId?: string;
}

/**
 * A one-time permission tied to one browser session (the JWT's `sessionId`), checked by the jwt callback
 * on `update()`: the browser can ask for a refresh, but only the server can grant what changes.
 */
export interface SessionGrantDoc {
  /** `second_step:<sessionId>`, `token_version:<sessionId>` or `revoked:<sessionId>` (signed out). */
  _id: string;
  kind: "second_step" | "token_version" | "revoked";
  userId: string;
  tokenVersion?: number;
  createdAt: Date;
  expiresAt: Date;
}

export interface CounterDoc {
  _id: string;
  seq: number;
}

export interface RateLimitDoc {
  _id: string;
  count: number;
  expiresAt: Date;
}

export interface IdempotencyKeyDoc {
  _id: string;
  bodyHash: string;
  status: number;
  response: unknown;
  createdAt: Date;
}

export interface WebhookEventDoc {
  _id: string;
  type: string;
  receivedAt: Date;
}

export type AuthEventType =
  | "sign_in"
  | "sign_in_failed"
  | "otp_requested"
  | "otp_failed"
  | "password_changed"
  | "sessions_revoked"
  | "google_linked"
  | "access_denied"
  | "rate_limited";

export interface AuthEventDoc {
  _id: string;
  at: Date;
  type: AuthEventType;
  userId?: string;
  /** Masked, e.g. "a•••@learnatfeta.com" or "•••••43210". */
  identifier?: string;
  /** Last block dropped, e.g. "203.0.113.0". */
  ip?: string;
  route?: string;
  code?: string;
  requestId?: string;
}

export interface ServerOutboxDoc extends Omit<OutboxMessage, "createdAt" | "status"> {
  status: "queued" | "sending" | "sent" | "failed";
  dedupeKey: string;
  attempts: number;
  nextAttemptAt: Date;
  lockedUntil?: Date;
  lastError?: string;
  createdAt: Date;
  sentAt?: Date;
}

export interface ServerActivityDoc {
  _id: string;
  at: Date;
  actorId: string;
  actorRole: AccountRole | "system";
  entity: string;
  entityId?: string;
  action: string;
  summary: string;
}

export interface UploadDoc {
  _id: string;
  key: string;
  purpose: string;
  ownerType: "student" | "submission" | "course" | "lesson" | "website";
  ownerId?: string;
  contentType: string;
  size: number;
  status: "pending" | "complete";
  uploadedBy: string;
  createdAt: Date;
}

export interface JobRunDoc {
  _id: string;
  lockedUntil?: Date;
  lastStartedAt?: Date;
  lastFinishedAt?: Date;
  lastStatus?: "ok" | "failed";
  lastError?: string;
}

export interface MigrationDoc {
  _id: string;
  appliedAt: Date;
}

export interface DailyStatsDoc {
  _id: string;
  date: string;
  [metric: string]: unknown;
}

/** One document each: academy, billing, notifications, landing. */
export interface SettingsDoc {
  _id: "academy" | "billing" | "notifications" | "landing";
  [field: string]: unknown;
}

export type SyllabusDoc = CourseSyllabus & { _id: string };
