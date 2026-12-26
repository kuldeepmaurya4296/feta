import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { announcementPatch, deleteNotice, updateNotice, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const PATCH = handler({
  access: "attendance.mark",
  input: announcementPatch,
  run: ({ user, params, input }) => whenClassroomOn(() => updateNotice(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "attendance.mark",
  run: ({ user, params }) => whenClassroomOn(() => deleteNotice(user!, idParam(params, "id"))),
});
