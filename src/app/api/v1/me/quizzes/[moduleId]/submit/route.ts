import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { submitInput, submitQuiz, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** Graded here, once per attempt. */
export const POST = handler({
  access: "student",
  input: submitInput,
  run: ({ user, input, params }) => whenLearningOn(() => submitQuiz(user!, idParam(params, "moduleId"), input)),
});
