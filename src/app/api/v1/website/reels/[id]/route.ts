import { reelPatchInput } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { reels, updateReel } from "@/server/services/website";

export const maxDuration = 10;

export const PATCH = handler({
  access: "website.manage",
  input: reelPatchInput,
  run: ({ user, input, params }) => updateReel(user!, idParam(params, "id"), input),
});

export const DELETE = handler({ access: "website.manage", run: ({ user, params }) => reels.remove(user!, idParam(params, "id")) });
