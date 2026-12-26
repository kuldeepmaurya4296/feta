import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { holidaysInput, updateHolidays, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const PUT = handler({
  access: "batches.manage",
  input: holidaysInput,
  run: ({ user, params, input }) => whenClassroomOn(() => updateHolidays(user!, idParam(params, "batchId"), input)),
});
