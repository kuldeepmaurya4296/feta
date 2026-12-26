"use client";

import { useCallback, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import type { AppError, Result } from "@/lib/result";

interface Options<T> {
  /** Shown as a toast when the call works. */
  success?: string | ((data: T) => string);
  /** Set false when the page shows the error itself (for example under a form field). */
  toastError?: boolean;
}

/**
 * Runs a service call with one loading flag and one error.
 * Errors show as a toast; an ended session sends the user to sign in and come back here.
 *
 *   const save = useAction(payments.recordRefund, { success: "Refund recorded" });
 *   <Button disabled={save.pending} onClick={() => save.run(input)}>
 */
export function useAction<A extends unknown[], T>(fn: (...args: A) => Promise<Result<T>>, options: Options<T> = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const busy = useRef(false);

  const run = useCallback(
    async (...args: A): Promise<Result<T>> => {
      if (busy.current) return { ok: false, error: { code: "conflict", message: "Please wait, still working." } };
      busy.current = true;
      setPending(true);
      setError(null);
      try {
        const opts = options;
        const res = await fn(...args);
        if (res.ok) {
          const msg = typeof opts.success === "function" ? opts.success(res.data) : opts.success;
          if (msg) toast.success(msg);
        } else {
          setError(res.error);
          if (res.error.code === "unauthenticated") {
            toast.error(res.error.message);
            router.push(`/login?next=${encodeURIComponent(pathname)}`);
          } else if (res.error.code === "second_step_required") {
            router.push(`/login/verify?next=${encodeURIComponent(pathname)}`);
          } else if (opts.toastError !== false) {
            toast.error(res.error.message);
          }
        }
        return res;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    // Services are rebuilt each render, so the call is fresh whenever the page re-renders.
    [fn, options, router, pathname]
  );

  return { run, pending, error, clearError: () => setError(null) };
}

const callIt = (call: () => Promise<Result<unknown>>) => call();

/**
 * One loading flag for a screen with many different actions (edit, delete, move…). Same error handling as
 * useAction. Returns the call's Result so the screen can close a dialog only when the save worked.
 *
 *   const { perform, pending } = usePerform();
 *   const res = await perform(() => catalogue.deleteLesson(id), "Lesson deleted");
 */
export function usePerform() {
  const action = useAction(callIt);
  const perform = useCallback(
    async <T,>(call: () => Promise<Result<T>>, success?: string): Promise<Result<T>> => {
      const res = (await action.run(call)) as Result<T>;
      if (res.ok && success) toast.success(success);
      return res;
    },
    [action]
  );
  return { perform, pending: action.pending };
}
