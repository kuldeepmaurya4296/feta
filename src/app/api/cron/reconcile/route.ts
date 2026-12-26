import { handler } from "@/server/http/handler";
import { cronReconcile } from "@/server/services/jobs";

export const maxDuration = 60;

/** Vercel Cron (hourly): settles payments whose webhook never arrived. */
export const GET = handler({
  access: "public",
  run: ({ req }) => cronReconcile(req),
});
