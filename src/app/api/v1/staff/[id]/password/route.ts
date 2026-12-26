import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { passwordInput, setAccountPassword, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "staff.manage",
  input: passwordInput,
  run: ({ user, params, input }) => whenAdminOn(() => setAccountPassword(user!, idParam(params, "id"), input)),
});
