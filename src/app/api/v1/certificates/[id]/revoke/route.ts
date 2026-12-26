import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { revokeCertificate } from "@/server/services/teaching";

export const maxDuration = 10;

export const POST = handler({
  access: "certificates.manage",
  run: ({ user, params }) => whenClassroomOn(() => revokeCertificate(user!, idParam(params, "id"))),
});
