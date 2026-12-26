import { syllabusPatchInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { updateSyllabus } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PUT = handler({
  access: "courses.manage",
  input: syllabusPatchInput,
  run: ({ user, input, params }) => updateSyllabus(user!, idParam(params, "id"), input),
});
