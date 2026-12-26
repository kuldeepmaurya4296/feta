import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { jobStatus } from "@/server/services/office-settings";

export const maxDuration = 10;

/** Scheduled jobs (last run, status) and today's email count, for Settings → Messages. */
export const GET = handler({
  access: "settings.manage",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenAdminOn(() => jobStatus(user!)),
});
