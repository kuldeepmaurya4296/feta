import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { LIVE_LIMIT, joinLive, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const POST = handler({
  access: "student",
  rateLimits: [{ rule: LIVE_LIMIT, by: "user" }],
  run: ({ user, params }) => whenClassroomOn(() => joinLive(user!, idParam(params, "id"))),
});
