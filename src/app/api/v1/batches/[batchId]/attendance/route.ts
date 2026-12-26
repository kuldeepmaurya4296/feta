import { handler } from "@/server/http/handler";
import { dateQuery, idParam } from "@/server/http/params";
import { dayAttendance, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const GET = handler({
  access: "attendance.mark",
  cache: "private",
  run: ({ user, params, req }) => whenClassroomOn(() => dayAttendance(user!, idParam(params, "batchId"), dateQuery(req))),
});
