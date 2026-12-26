import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { practicalInput, submitPractical, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** Up to three small files may come inline, so the body may be a little over 3 MB. */
export const POST = handler({
  access: "student",
  input: practicalInput,
  maxBodyBytes: 3_500_000,
  run: ({ user, input, params }) => whenLearningOn(() => submitPractical(user!, idParam(params, "lessonId"), input)),
});
