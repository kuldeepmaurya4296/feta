import { quizQuestionInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteQuizQuestion, updateQuizQuestion } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PATCH = handler({
  access: "courses.manage",
  input: quizQuestionInput,
  run: ({ user, input, params }) => updateQuizQuestion(user!, idParam(params, "moduleId"), idParam(params, "qid"), input),
});

export const DELETE = handler({
  access: "courses.manage",
  run: ({ user, params }) => deleteQuizQuestion(user!, idParam(params, "moduleId"), idParam(params, "qid")),
});
