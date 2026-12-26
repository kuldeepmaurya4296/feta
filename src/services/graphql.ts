import type { Certificate, FeePayment, Refund } from "@/data/types";
import { ME, MY_COURSE, MY_FEES, type PersistedDocument } from "@/lib/graphql/documents";
import { fail, type ErrorCode, type Result } from "@/lib/result";

/**
 * The student screens' GraphQL reads (05-graphql-api.md §1 "Client"): no Apollo or Relay, one small fetch.
 * The browser sends the query's sha256, never its text, so the same call works on Production, which takes
 * only the app's own queries. Everything comes back as the `Result<T>` the services use.
 */

const CODES: ReadonlySet<string> = new Set<ErrorCode>([
  "invalid", "not_found", "forbidden", "unauthenticated", "conflict", "rate_limited",
  "second_step_required", "profile_incomplete", "too_large", "unavailable", "unknown",
]);

interface GraphqlBody<T> {
  data?: T | null;
  errors?: { message?: string; extensions?: { code?: string } }[];
  ok?: boolean;
  error?: { code?: string; message?: string };
}

export async function gqlFetch<T>(doc: PersistedDocument, variables?: Record<string, unknown>, signal?: AbortSignal): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch("/api/graphql", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ operationName: doc.name, ...(variables ? { variables } : {}), extensions: { persistedQuery: { version: 1, sha256Hash: doc.hash } } }),
      credentials: "same-origin",
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return fail("unknown", "Cancelled.");
    return fail("unavailable", "Can't reach the server. Check your internet connection and try again.");
  }

  let body: GraphqlBody<T> | null = null;
  try {
    body = (await res.json()) as GraphqlBody<T>;
  } catch {
    // Not JSON (a gateway error page): handled by status below.
  }

  // Refused before GraphQL ran (sign-in, origin, rate limit, the flag): the REST error shape.
  if (body?.ok === false && body.error?.code && CODES.has(body.error.code)) {
    return fail(body.error.code as ErrorCode, body.error.message ?? "Something went wrong. Please try again.");
  }
  const first = body?.errors?.[0];
  if (first) {
    const code = first.extensions?.code && CODES.has(first.extensions.code) ? (first.extensions.code as ErrorCode) : "unknown";
    return fail(code, first.message ?? "Something went wrong. Please try again.");
  }
  if (res.ok && body?.data) return { ok: true, data: body.data };
  if (res.status === 401) return fail("unauthenticated", "Please sign in to continue.");
  if (res.status === 429) return fail("rate_limited", "Too many tries. Please wait and try again.");
  if (res.status >= 500) return fail("unavailable", "The server is busy. Please try again in a moment.");
  return fail("unknown", "Something went wrong. Please try again.");
}

// ---------------------------------------------------------------------------------------------------------
// The three student reads
// ---------------------------------------------------------------------------------------------------------

export interface CourseSummaryView {
  _id: string;
  title: string;
  format: string;
  slug?: string;
}

export interface CourseFeeView {
  courseId: string;
  enrollmentId: string | null;
  netFee: number;
  paid: number;
  due: number;
  status: "paid" | "partial" | "unpaid";
  course: CourseSummaryView | null;
}

/** Nulls from GraphQL become missing fields, so rows fit the page's own `FeePayment` and `Refund` types. */
export interface MyFeesView {
  totalCourseFee: number;
  paid: number;
  due: number;
  courses: CourseFeeView[];
  payments: (FeePayment & { refunded: number })[];
  refunds: Omit<Refund, "by">[];
}

const dropNulls = <T extends object>(row: T): T =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null)) as T;

export async function fetchMyFees(): Promise<Result<MyFeesView>> {
  const res = await gqlFetch<{ myFees: MyFeesView }>(MY_FEES);
  if (!res.ok) return res;
  const f = res.data.myFees;
  return { ok: true, data: { ...f, payments: f.payments.map(dropNulls), refunds: f.refunds.map(dropNulls) } };
}

export interface ModuleStateView {
  module: { _id: string; title: string; order: number; dayRange: string; unlockRule: string };
  access: { unlocked: boolean; reason: string };
  lessons: { _id: string; title: string; order: number; dayNumber: number; completed: boolean; bookmarked: boolean; hasPractical: boolean }[];
  quiz: {
    questionCount: number;
    passingScore: number;
    timeLimitMinutes: number;
    maxAttempts: number;
    allowed: boolean;
    reason: string;
    blockedBy: string | null;
    passed: boolean;
    attemptsUsed: number;
    attemptsLeft: number | null;
    best: number | null;
  } | null;
  practicals: { lessonId: string; status: string; dueDate: string | null; late: boolean }[];
}

export interface MyCourseView {
  courseId: string;
  course: CourseSummaryView | null;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  modules: ModuleStateView[];
}

export async function fetchMyCourse(courseId: string): Promise<Result<MyCourseView>> {
  const res = await gqlFetch<{ myCourse: MyCourseView | null }>(MY_COURSE, { courseId });
  if (!res.ok) return res;
  return res.data.myCourse ? { ok: true, data: res.data.myCourse } : fail("not_found", "This course is not available.");
}

export interface MeView {
  student: { _id: string; name: string; rollNo: string; email: string; phone: string; city: string; photoUrl: string | null; status: string; joinedAt: string };
  enrollments: { _id: string; courseId: string; batchId: string | null; enrolledAt: string | null; completedLessons: number; totalLessons: number; progressPercent: number; course: CourseSummaryView | null }[];
  feePaid: number;
  feeDue: number;
  certificates: Pick<Certificate, "_id" | "certificateNo" | "courseId" | "issuedAt" | "verifyCode" | "grade">[];
}

export async function fetchMe(): Promise<Result<MeView>> {
  const res = await gqlFetch<{ me: MeView }>(ME);
  return res.ok ? { ok: true, data: res.data.me } : res;
}
