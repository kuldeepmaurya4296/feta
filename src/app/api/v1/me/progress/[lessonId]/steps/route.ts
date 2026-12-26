import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { completeStep, PROGRESS_LIMIT, stepInput, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

export const POST = handler({
  access: "student",
  input: stepInput,
  rateLimits: [{ rule: PROGRESS_LIMIT, by: "user" }],
  run: ({ user, input, params }) => whenLearningOn(() => completeStep(user!, idParam(params, "lessonId"), input)),
});
