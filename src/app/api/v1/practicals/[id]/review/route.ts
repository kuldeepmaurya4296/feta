import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { reviewInput, reviewPractical } from "@/server/services/teaching";

export const maxDuration = 10;

export const POST = handler({
  access: "practicals.review",
  input: reviewInput,
  run: ({ user, params, input }) => whenClassroomOn(() => reviewPractical(user!, idParam(params, "id"), input)),
});
