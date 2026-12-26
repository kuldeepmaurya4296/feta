import { lessonPatchInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteLesson, updateLesson } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PATCH = handler({
  access: "courses.manage",
  input: lessonPatchInput,
  run: ({ user, input, params }) => updateLesson(user!, idParam(params, "id"), input),
});

export const DELETE = handler({ access: "courses.manage", run: ({ user, params }) => deleteLesson(user!, idParam(params, "id")) });
