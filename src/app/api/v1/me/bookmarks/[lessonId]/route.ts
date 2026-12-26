import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { setBookmark, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

export const PUT = handler({
  access: "student",
  run: ({ user, params }) => whenLearningOn(() => setBookmark(user!, idParam(params, "lessonId"), true)),
});

export const DELETE = handler({
  access: "student",
  run: ({ user, params }) => whenLearningOn(() => setBookmark(user!, idParam(params, "lessonId"), false)),
});
