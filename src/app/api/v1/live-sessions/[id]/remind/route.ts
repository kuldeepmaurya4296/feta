import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { REMIND_LIMIT, remindLive, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const POST = handler({
  access: "attendance.mark",
  rateLimits: [{ rule: REMIND_LIMIT, by: "user" }],
  run: ({ user, params }) => whenClassroomOn(() => remindLive(user!, idParam(params, "id"))),
});
