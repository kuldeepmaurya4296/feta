import type { LMSContextValue } from "@/context/LMSContext";
import type { Student, UserAccount } from "@/data/types";
import { can, type Permission } from "@/lib/permissions";
import { fail, ok, type Result } from "@/lib/result";

/**
 * The service layer is the one place pages go to read lists and change data.
 *
 * Today every service runs on the browser store (`useLMS()`), so nothing changes for users.
 * With the backend, each function body becomes a `fetch` to the matching API route
 * (plan.md section 6) and keeps the same name, input and `Result` output, so pages don't change.
 */
export type Store = LMSContextValue;

/** Who may call a service: a staff permission, any signed-in student, any signed-in user, or anyone. */
export type Access = Permission | "student" | "signed_in" | "public";

export const SESSION_ENDED = "Your session has ended. Please sign in again.";

/** Checks the caller may do this. Returns the error to send back, or null when allowed. */
export function denied(
  store: Store,
  access: Access
): { ok: false; error: { code: "unauthenticated" | "forbidden" | "second_step_required"; message: string } } | null {
  if (access === "public") return null;
  const user = store.currentUser;
  if (!user) return fail("unauthenticated", SESSION_ENDED) as never;
  // An admin who hasn't entered the emailed sign-in code can't use anything yet.
  if (store.secondStepPending) return fail("second_step_required", "Enter the sign-in code we emailed you first.") as never;
  if (access === "signed_in") return null;
  if (access === "student") return user.role === "student" ? null : (fail("forbidden", "Only students can do this.") as never);
  return can(user.role, access) ? null : (fail("forbidden", "You don't have permission to do this. Ask FETA Admin.") as never);
}

/** The signed-in student, or an error. Student services act on the caller only, never on an id they pass. */
export function me(store: Store): Result<{ student: Student; account: UserAccount }> {
  const account = store.currentUser;
  if (!account) return fail("unauthenticated", SESSION_ENDED);
  if (account.role !== "student" || !store.activeStudent._id) return fail("forbidden", "Only students can do this.");
  return ok({ student: store.activeStudent, account });
}

/** What a call gives back once a Result is unpacked: `Result<T> | T` becomes `T`. */
export type Unwrap<R> = R extends { ok: true; data: infer T } ? T : R extends { ok: false } ? never : R;

const isResult = (v: unknown): v is Result<unknown> =>
  Boolean(v) && typeof v === "object" && "ok" in (v as object) && typeof (v as { ok: unknown }).ok === "boolean";

/** Runs a store call after the access check, as an async call that returns a Result. */
export async function run<R>(store: Store, access: Access, fn: () => R): Promise<Result<Unwrap<R>>> {
  const no = denied(store, access);
  if (no) return no;
  try {
    const out = fn();
    return (isResult(out) ? out : ok(out)) as Result<Unwrap<R>>;
  } catch (err) {
    return fail("unknown", err instanceof Error ? err.message : "Something went wrong. Please try again.");
  }
}

/** Wraps a store action as a service function with the same arguments. */
export function wrap<K extends keyof Store>(store: Store, access: Access, key: K) {
  type Fn = Store[K] extends (...args: infer A) => infer R ? (...args: A) => R : never;
  const fn = store[key] as unknown as Fn;
  return (...args: Parameters<Fn>): Promise<Result<Unwrap<ReturnType<Fn>>>> =>
    run(store, access, () => (fn as (...a: Parameters<Fn>) => ReturnType<Fn>)(...args));
}

/** One page of a list, as the API will return it. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export function paginate<T>(items: T[], page = 1, pageSize = 20): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { items: items.slice((current - 1) * pageSize, current * pageSize), total: items.length, page: current, pageSize, pages };
}

/** Case-insensitive "contains" over the given fields. */
export function matches(search: string, ...fields: (string | undefined)[]) {
  const q = search.trim().toLowerCase();
  return !q || fields.some((f) => f?.toLowerCase().includes(q));
}
