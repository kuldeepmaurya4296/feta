import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { LIVE_LIMIT, leaveLive, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const POST = handler({
  access: "student",
  rateLimits: [{ rule: LIVE_LIMIT, by: "user" }],
  run: ({ user, params }) => whenClassroomOn(() => leaveLive(user!, idParam(params, "id"))),
});
