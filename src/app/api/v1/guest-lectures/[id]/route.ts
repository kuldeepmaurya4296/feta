import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteLecture, guestPatch, updateLecture, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const PATCH = handler({
  access: "support.manage",
  input: guestPatch,
  run: ({ user, params, input }) => whenClassroomOn(() => updateLecture(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "support.manage",
  run: ({ user, params }) => whenClassroomOn(() => deleteLecture(user!, idParam(params, "id"))),
});
