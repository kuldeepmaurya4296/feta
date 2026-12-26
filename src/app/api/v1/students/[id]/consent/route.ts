import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { consentInput, recordConsent, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "students.edit",
  input: consentInput,
  run: ({ user, params, input }) => whenAdminOn(() => recordConsent(user!, idParam(params, "id"), input)),
});
