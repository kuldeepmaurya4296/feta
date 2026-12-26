import { ok } from "@/lib/result";
import { handler } from "@/server/http/handler";
import { channels } from "@/server/services/auth";

export const maxDuration = 10;

/** Which code channels are on, and whether Google sign-in is on. */
export const GET = handler({ access: "public", run: async () => ok(channels()) });
