import { fail, type AppError, type ErrorCode, type Result } from "@/lib/result";

/**
 * Browser side of the API: every call comes back as the same `Result<T>` the services return today, so
 * `useAction` and `useServiceData` keep working when a service moves from the browser store to the API.
 * Network failures and unexpected responses become `unavailable` / `unknown` errors, never exceptions.
 */

const KNOWN: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  "invalid",
  "not_found",
  "forbidden",
  "unauthenticated",
  "conflict",
  "rate_limited",
  "second_step_required",
  "profile_incomplete",
  "too_large",
  "unavailable",
  "unknown",
]);

export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON body for writes. */
  body?: unknown;
  /** Query string values; undefined values are left out. */
  query?: Record<string, string | number | boolean | undefined>;
  /** Money and registration POSTs send one, so a retry never charges twice. */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

function isAppError(v: unknown): v is AppError {
  return typeof v === "object" && v !== null && KNOWN.has((v as AppError).code) && typeof (v as AppError).message === "string";
}

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<Result<T>> {
  const url = new URL(path.startsWith("/") ? path : `/${path}`, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));

  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.idempotencyKey) headers["idempotency-key"] = opts.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(url.pathname + url.search, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "same-origin",
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return fail("unknown", "Cancelled.");
    return fail("unavailable", "Can't reach the server. Check your internet connection and try again.");
  }

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Not JSON (e.g. a gateway error page): handled below by status.
  }

  if (payload && typeof payload === "object" && "ok" in payload) {
    const p = payload as { ok: boolean; data?: T; error?: unknown };
    if (p.ok) return { ok: true, data: p.data as T };
    if (isAppError(p.error)) return { ok: false, error: p.error };
  }
  if (res.status === 401) return fail("unauthenticated", "Please sign in to continue.");
  if (res.status === 429) return fail("rate_limited", "Too many tries. Please wait and try again.");
  if (res.status >= 500) return fail("unavailable", "The server is busy. Please try again in a moment.");
  return fail("unknown", "Something went wrong. Please try again.");
}
