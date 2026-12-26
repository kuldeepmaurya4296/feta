import { landingPatchInput } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { updateLanding } from "@/server/services/website";

export const maxDuration = 10;

export const PUT = handler({ access: "website.manage", input: landingPatchInput, run: ({ user, input }) => updateLanding(user!, input) });
