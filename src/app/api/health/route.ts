import { db } from "@/server/db/client";
import { env } from "@/server/env";
import { handler } from "@/server/http/handler";
import { HttpError } from "@/server/http/errors";
import { errorFields, log } from "@/server/log";

export const maxDuration = 10;

/**
 * Uptime check: 200 when the database answers, 503 when it doesn't or isn't set up.
 * Says nothing about secrets or which providers are configured.
 */
export const GET = handler({
  access: "public",
  run: async ({ requestId }) => {
    const e = env();
    let database: "up" | "down" | "not_configured" = "up";
    const t0 = performance.now();
    try {
      await db().command({ ping: 1 });
    } catch (err) {
      database = err instanceof HttpError && err.code === "unavailable" ? "not_configured" : "down";
      if (database === "down") log.error("health_db_down", { requestId, ...errorFields(err) });
    }
    const body = {
      ok: database === "up",
      data: {
        status: database === "up" ? "ok" : "degraded",
        database,
        dbLatencyMs: database === "up" ? Math.round(performance.now() - t0) : null,
        version: e.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
        region: e.VERCEL_REGION ?? "local",
      },
    };
    return Response.json(body, { status: database === "up" ? 200 : 503, headers: { "cache-control": "no-store" } });
  },
});
