import { lessonCreateInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { addLesson } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const POST = handler({
  access: "courses.manage",
  input: lessonCreateInput,
  successStatus: 201,
  run: ({ user, input }) => addLesson(user!, input),
});
