import { roadmapPatchInput } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { roadmap, updateRoadmapStep } from "@/server/services/website";

export const maxDuration = 10;

export const PATCH = handler({
  access: "website.manage",
  input: roadmapPatchInput,
  run: ({ user, input, params }) => updateRoadmapStep(user!, idParam(params, "id"), input),
});

export const DELETE = handler({ access: "website.manage", run: ({ user, params }) => roadmap.remove(user!, idParam(params, "id")) });
