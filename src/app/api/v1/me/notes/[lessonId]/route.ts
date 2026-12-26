import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { noteInput, saveNote, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

export const PUT = handler({
  access: "student",
  input: noteInput,
  run: ({ user, input, params }) => whenLearningOn(() => saveNote(user!, idParam(params, "lessonId"), input)),
});
