import { quizQuestionInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { addQuizQuestion } from "@/server/services/catalogue-write";

export const maxDuration = 10;

/** The module's first question also creates its quiz. */
export const POST = handler({
  access: "courses.manage",
  input: quizQuestionInput,
  successStatus: 201,
  run: ({ user, input, params }) => addQuizQuestion(user!, idParam(params, "moduleId"), input),
});
