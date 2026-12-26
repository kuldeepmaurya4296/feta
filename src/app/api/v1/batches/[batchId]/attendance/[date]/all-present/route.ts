import { handler } from "@/server/http/handler";
import { dateParam, idParam } from "@/server/http/params";
import { dayMeta, markAllPresent, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const POST = handler({
  access: "attendance.mark",
  input: dayMeta,
  run: ({ user, params, input }) => whenClassroomOn(() => markAllPresent(user!, idParam(params, "batchId"), dateParam(params, "date"), input)),
});
