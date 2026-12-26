import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenAdminOn } from "@/server/services/office";
import { resolveInput, resolvePrivacyRequest } from "@/server/services/office-settings";

export const maxDuration = 10;

export const POST = handler({
  access: "privacy.manage",
  input: resolveInput,
  run: ({ user, params, input }) => whenAdminOn(() => resolvePrivacyRequest(user!, idParam(params, "id"), input)),
});
