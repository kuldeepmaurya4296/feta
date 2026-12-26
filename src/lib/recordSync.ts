import type {
  AcademySettings,
  ActivityEntry,
  Announcement,
  Assessment,
  AssessmentResult,
  AttendanceRecord,
  Batch,
  BillingSettings,
  Certificate,
  Enquiry,
  Faculty,
  GuestLecture,
  LiveSession,
  LiveWatchLog,
  ModuleOverride,
  NotificationSettings,
  OutboxMessage,
  PracticalSubmission,
  PrivacyRequest,
  QuizAttempt,
  SupportTicket,
  UserAccount,
} from "@/data/types";

/**
 * Records the API sends back after a save or in a snapshot (M5 onward), for the browser store. One helper for
 * every classroom collection, so a new screen doesn't need its own sync code:
 * - `set` replaces a whole collection (a snapshot of what this person may see)
 * - `put` adds or replaces records by their key (one save)
 * - `remove` drops records by key
 */

export interface RecordCollections {
  batches: Batch[];
  attendance: AttendanceRecord[];
  liveSessions: LiveSession[];
  liveWatchLogs: LiveWatchLog[];
  announcements: Announcement[];
  guestLectures: GuestLecture[];
  assessments: Assessment[];
  assessmentResults: AssessmentResult[];
  certificates: Certificate[];
  submissions: PracticalSubmission[];
  supportTickets: SupportTicket[];
  quizAttempts: QuizAttempt[];
  moduleOverrides: ModuleOverride[];
  // M6: the office
  faculty: Faculty[];
  accounts: UserAccount[];
  enquiries: Enquiry[];
  privacyRequests: PrivacyRequest[];
  activityLog: ActivityEntry[];
  outbox: OutboxMessage[];
}

/** Settings kept as one object each in the store; a server copy replaces the whole object. */
export interface SingleRecords {
  academy: AcademySettings;
  billing: BillingSettings;
  notificationSettings: NotificationSettings;
}

export type RecordKey = keyof RecordCollections;

export interface ServerChanges {
  set?: Partial<RecordCollections>;
  put?: Partial<RecordCollections>;
  remove?: Partial<Record<RecordKey, string[]>>;
  single?: Partial<SingleRecords>;
}

type AnyRow = Record<string, unknown> & { _id?: string };

/** What makes two records the same one. Watch logs are grouped per student and class: the server sends the group whole. */
const KEY: { [K in RecordKey]: (r: RecordCollections[K][number]) => string } = {
  batches: (r) => r._id,
  attendance: (r) => `${r.batchId}|${r.date}|${r.studentId}`,
  liveSessions: (r) => r._id,
  liveWatchLogs: (r) => `${r.sessionId}|${r.studentId}`,
  announcements: (r) => r._id,
  guestLectures: (r) => r._id,
  assessments: (r) => r._id,
  assessmentResults: (r) => `${r.assessmentId}|${r.studentId}`,
  certificates: (r) => `${r.studentId}|${r.courseId}`,
  submissions: (r) => `${r.studentId}|${r.lessonId}`,
  supportTickets: (r) => r._id,
  quizAttempts: (r) => r._id,
  moduleOverrides: (r) => `${r.studentId}|${r.moduleId}`,
  faculty: (r) => r._id,
  accounts: (r) => r._id,
  enquiries: (r) => r._id,
  privacyRequests: (r) => r._id,
  activityLog: (r) => r._id,
  outbox: (r) => r._id,
};

const SINGLE: ReadonlySet<string> = new Set(["academy", "billing", "notificationSettings"]);

/** Keys whose incoming rows replace every row with the same key (a group), not one row. */
const GROUPED: ReadonlySet<RecordKey> = new Set(["liveWatchLogs"]);

export function applyChanges<S extends RecordCollections & SingleRecords>(prev: S, changes: ServerChanges): S {
  const next = { ...prev };
  for (const [k, v] of Object.entries(changes.single ?? {})) {
    if (SINGLE.has(k) && v && typeof v === "object") (next as Record<string, unknown>)[k] = v;
  }
  const keys = new Set<RecordKey>([
    ...(Object.keys(changes.set ?? {}) as RecordKey[]),
    ...(Object.keys(changes.put ?? {}) as RecordKey[]),
    ...(Object.keys(changes.remove ?? {}) as RecordKey[]),
  ]);
  for (const k of keys) {
    if (!(k in KEY)) continue;
    const keyOf = KEY[k] as unknown as (r: AnyRow) => string;
    let rows = ((changes.set?.[k] as unknown as AnyRow[] | undefined) ?? (prev[k] as unknown as AnyRow[])).slice();
    const incoming = changes.put?.[k] as unknown as AnyRow[] | undefined;
    if (incoming?.length) {
      if (GROUPED.has(k)) {
        const groups = new Set(incoming.map(keyOf));
        rows = [...rows.filter((r) => !groups.has(keyOf(r))), ...incoming];
      } else {
        const fresh = new Map(incoming.map((r) => [keyOf(r), r]));
        const known = new Set(rows.map(keyOf));
        rows = [...incoming.filter((r) => !known.has(keyOf(r))), ...rows.map((r) => fresh.get(keyOf(r)) ?? r)];
      }
    }
    const drop = changes.remove?.[k];
    if (drop?.length) {
      const gone = new Set(drop);
      rows = rows.filter((r) => !gone.has(keyOf(r)) && !gone.has(String(r._id)));
    }
    (next as Record<RecordKey, unknown>)[k] = k === "accounts" ? keepDemoHashes(prev.accounts, rows as unknown as UserAccount[]) : rows;
  }
  return next;
}

/** Accounts from the server never carry a password hash; keep the browser's demo hash so demo sign-in still works. */
export function keepDemoHashes(prev: UserAccount[], incoming: UserAccount[]): UserAccount[] {
  const hashes = new Map(prev.map((a) => [a._id, a.passwordHash]));
  return incoming.map((a) => (hashes.get(a._id) ? { ...a, passwordHash: hashes.get(a._id) } : a));
}

/** The key the store uses for a record (for `remove`). */
export function recordKey<K extends RecordKey>(k: K, row: RecordCollections[K][number]): string {
  return (KEY[k] as (r: RecordCollections[K][number]) => string)(row);
}
