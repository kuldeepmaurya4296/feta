import "server-only";
import { after } from "next/server";
import { errorFields, log } from "../log";

/**
 * Best-effort work after the response is sent (activity log, security log). Errors are logged, never thrown.
 * Work that must happen (emails, receipts) goes to the outbox instead, because `after` isn't retried.
 * Outside a request (tests, scripts) the task simply runs now.
 */
export function runAfter(task: () => Promise<unknown>) {
  const safe = () => task().catch((e) => log.error("after_task_failed", errorFields(e)));
  try {
    after(safe);
  } catch {
    void safe();
  }
}
