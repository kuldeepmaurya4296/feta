import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { lessonForStudent, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** The full lesson, for a student enrolled in its course with the module unlocked. */
export const GET = handler({
  access: "student",
  cache: "private",
  run: ({ user, params }) => whenLearningOn(() => lessonForStudent(user!, idParam(params, "lessonId"))),
});
