import { handler } from "@/server/http/handler";
import { cronBackupExport } from "@/server/services/jobs";

export const maxDuration = 300;

/** Vercel Cron (02:30 IST, every collection to R2) with `Authorization: Bearer CRON_SECRET`. See docs/backend/07-integrations-jobs.md §4. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronBackupExport(req),
});
