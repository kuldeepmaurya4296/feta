"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppError, Result } from "@/lib/result";

/**
 * Loads data from a service call, with loading and error states and a reload.
 * `key` says when to load again (for example the id in the URL).
 *
 *   const quiz = useServiceData(() => learning.getQuiz(moduleId), moduleId);
 *   if (quiz.loading) return <Spinner />;
 *   if (quiz.error) return <ErrorCard onRetry={quiz.reload} />;
 */
export function useServiceData<T>(load: () => Promise<Result<T>>, key: string) {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const [round, setRound] = useState(0);
  const want = `${key}#${round}`;
  const [state, setState] = useState<{ for: string; data?: T; error?: AppError } | null>(null);

  useEffect(() => {
    let live = true;
    loadRef
      .current()
      .then((res) => live && setState(res.ok ? { for: want, data: res.data } : { for: want, error: res.error }))
      .catch((err: unknown) =>
        live && setState({ for: want, error: { code: "unknown", message: err instanceof Error ? err.message : "Could not load." } })
      );
    return () => {
      live = false;
    };
  }, [want]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  const fresh = state?.for === want;
  return {
    /** Last data loaded (kept while reloading, so the page doesn't flash). */
    data: state?.data,
    error: fresh ? state?.error : undefined,
    loading: !fresh,
    reload,
  };
}
