import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { setAccountStatus, statusInput, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

/** Switching a login off ends all its sessions. */
export const POST = handler({
  access: "staff.manage",
  input: statusInput,
  run: ({ user, params, input }) => whenAdminOn(() => setAccountStatus(user!, idParam(params, "id"), input)),
});
