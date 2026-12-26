import { ok } from "@/lib/result";
import { handler } from "@/server/http/handler";
import { publicWebsite } from "@/server/services/website";

export const maxDuration = 10;

/** Landing text, published reels, FAQs and roadmap, and the public academy details. Cached (tag `website`). */
export const GET = handler({ access: "public", cache: "cdn-1m", run: async () => ok(await publicWebsite()) });
