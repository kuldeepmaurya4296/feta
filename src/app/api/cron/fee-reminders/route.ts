import { handler } from "@/server/http/handler";
import { cronFeeReminders } from "@/server/services/jobs";

export const maxDuration = 60;

/** Vercel Cron (10:00 IST, fee reminders (once a week per student, 100 a run)) with `Authorization: Bearer CRON_SECRET`. See docs/backend/07-integrations-jobs.md §4. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronFeeReminders(req),
});
