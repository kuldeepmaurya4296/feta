import { handler } from "@/server/http/handler";
import { cronCleanup } from "@/server/services/jobs";

export const maxDuration = 60;

/** Vercel Cron (01:30 IST, unfinished uploads, stale Google sign-ins, old failed messages) with `Authorization: Bearer CRON_SECRET`. See docs/backend/07-integrations-jobs.md §4. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronCleanup(req),
});
