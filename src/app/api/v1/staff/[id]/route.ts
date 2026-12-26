import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { accountPatch, updateAccount, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const PATCH = handler({
  access: "staff.manage",
  input: accountPatch,
  run: ({ user, params, input }) => whenAdminOn(() => updateAccount(user!, idParam(params, "id"), input)),
});
