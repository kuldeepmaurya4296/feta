import { handler } from "@/server/http/handler";
import { cronSecurityAlerts } from "@/server/services/jobs";

export const maxDuration = 60;

/** Vercel Cron (hourly at :55) with `Authorization: Bearer CRON_SECRET`: emails admins when sign-in failures, bad signatures, storage, email use or a stopped job pass their limits. See docs/backend/07-integrations-jobs.md §4. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronSecurityAlerts(req),
});
