import { handler } from "@/server/http/handler";
import { cronPracticalReminders } from "@/server/services/jobs";

export const maxDuration = 60;

/** Vercel Cron (vercel.json) with `Authorization: Bearer CRON_SECRET`. See docs/backend/07-integrations-jobs.md §4. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronPracticalReminders(req),
});
