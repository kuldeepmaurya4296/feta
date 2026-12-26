import { handler } from "@/server/http/handler";
import { myLearning, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** The student's own progress, bookmarks, notes, attempts (no answers), practicals, doubts and certificates. */
export const GET = handler({
  access: "student",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenLearningOn(() => myLearning(user!)),
});
