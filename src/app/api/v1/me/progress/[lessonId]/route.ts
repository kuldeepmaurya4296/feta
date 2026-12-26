import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { PROGRESS_LIMIT, progressInput, saveProgress, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** Resume point of a lesson (the page sends it every few seconds at most). */
export const PUT = handler({
  access: "student",
  input: progressInput,
  rateLimits: [{ rule: PROGRESS_LIMIT, by: "user" }],
  run: ({ user, input, params }) => whenLearningOn(() => saveProgress(user!, idParam(params, "lessonId"), input)),
});
