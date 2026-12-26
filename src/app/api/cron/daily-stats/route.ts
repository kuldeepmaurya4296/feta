import { handler } from "@/server/http/handler";
import { cronDailyStats } from "@/server/services/jobs";

export const maxDuration = 120;

/** Vercel Cron (00:30 IST, yesterday's numbers into dailyStats) with `Authorization: Bearer CRON_SECRET`. See docs/backend/07-integrations-jobs.md §4. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronDailyStats(req),
});
