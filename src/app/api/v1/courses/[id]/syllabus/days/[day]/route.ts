import { curriculumDayInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam, intParam } from "@/server/http/params";
import { deleteCurriculumDay, saveCurriculumDay } from "@/server/services/catalogue-write";

export const maxDuration = 10;

/** Saves the day that was at `:day` (the entry may move it to another day number). */
export const PUT = handler({
  access: "courses.manage",
  input: curriculumDayInput,
  run: ({ user, input, params }) => saveCurriculumDay(user!, idParam(params, "id"), input, intParam(params, "day", 730)),
});

export const DELETE = handler({
  access: "courses.manage",
  run: ({ user, params }) => deleteCurriculumDay(user!, idParam(params, "id"), intParam(params, "day", 730)),
});
