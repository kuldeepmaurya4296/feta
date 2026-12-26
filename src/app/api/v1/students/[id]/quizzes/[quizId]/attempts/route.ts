import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { resetQuizAttempts } from "@/server/services/teaching";

export const maxDuration = 10;

export const DELETE = handler({
  access: "assessments.manage",
  run: ({ user, params }) => whenClassroomOn(() => resetQuizAttempts(user!, idParam(params, "id"), idParam(params, "quizId"))),
});
