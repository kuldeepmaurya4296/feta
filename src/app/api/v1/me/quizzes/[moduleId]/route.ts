import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { getQuiz, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** The quiz without its answers, whether it can be taken now, and the review once it is over. */
export const GET = handler({
  access: "student",
  cache: "private",
  fresh: true,
  run: ({ user, params }) => whenLearningOn(() => getQuiz(user!, idParam(params, "moduleId"))),
});
