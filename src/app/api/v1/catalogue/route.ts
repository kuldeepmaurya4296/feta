import { ok } from "@/lib/result";
import { handler } from "@/server/http/handler";
import { publicCatalogue } from "@/server/services/catalogue-read";

export const maxDuration = 10;

/**
 * The whole public catalogue in one cached answer (published courses, categories, levels, outlines, syllabi):
 * the public pages need all of it, and one CDN-cached call is cheaper than several.
 */
export const GET = handler({ access: "public", cache: "cdn-1m", run: async () => ok(await publicCatalogue()) });
