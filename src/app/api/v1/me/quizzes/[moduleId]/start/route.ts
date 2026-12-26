import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { startQuiz, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

export const POST = handler({
  access: "student",
  run: ({ user, params }) => whenLearningOn(() => startQuiz(user!, idParam(params, "moduleId"))),
});
