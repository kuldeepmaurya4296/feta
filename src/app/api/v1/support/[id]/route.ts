import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { ticketPatch, updateTicket } from "@/server/services/teaching";

export const maxDuration = 10;

export const PATCH = handler({
  access: "support.manage",
  input: ticketPatch,
  run: ({ user, params, input }) => whenClassroomOn(() => updateTicket(user!, idParam(params, "id"), input)),
});
