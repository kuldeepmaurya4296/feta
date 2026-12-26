import { handler } from "@/server/http/handler";
import { whenClassroomOn } from "@/server/services/classroom";
import { issueCertificate, issueInput } from "@/server/services/teaching";

export const maxDuration = 10;

export const POST = handler({
  access: "certificates.manage",
  input: issueInput,
  successStatus: 201,
  run: ({ user, input }) => whenClassroomOn(() => issueCertificate(user!, input)),
});
