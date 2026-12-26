import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { finalizeLive, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const POST = handler({
  access: "attendance.mark",
  run: ({ user, params }) => whenClassroomOn(() => finalizeLive(user!, idParam(params, "id"))),
});
