import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteLive, livePatchInput, updateLive, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const PATCH = handler({
  access: "attendance.mark",
  input: livePatchInput,
  run: ({ user, params, input }) => whenClassroomOn(() => updateLive(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "attendance.mark",
  run: ({ user, params }) => whenClassroomOn(() => deleteLive(user!, idParam(params, "id"))),
});
