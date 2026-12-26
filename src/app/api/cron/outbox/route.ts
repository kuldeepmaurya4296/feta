import { handler } from "@/server/http/handler";
import { cronOutbox } from "@/server/services/jobs";

export const maxDuration = 60;

/** Vercel Cron (every 5 minutes, vercel.json) with `Authorization: Bearer CRON_SECRET`. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronOutbox(req),
});
