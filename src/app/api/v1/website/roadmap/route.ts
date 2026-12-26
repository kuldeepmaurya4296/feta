import { roadmapFields } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { addRoadmapStep } from "@/server/services/website";

export const maxDuration = 10;

export const POST = handler({
  access: "website.manage",
  input: roadmapFields,
  successStatus: 201,
  run: ({ user, input }) => addRoadmapStep(user!, input),
});
