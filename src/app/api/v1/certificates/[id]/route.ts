import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { certificatePatch, updateCertificate } from "@/server/services/teaching";

export const maxDuration = 10;

export const PATCH = handler({
  access: "certificates.manage",
  input: certificatePatch,
  run: ({ user, params, input }) => whenClassroomOn(() => updateCertificate(user!, idParam(params, "id"), input)),
});
