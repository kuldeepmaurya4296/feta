import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { claimCertificate, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** The certificate of a recorded course, once every check is met. */
export const POST = handler({
  access: "student",
  run: ({ user, params }) => whenLearningOn(() => claimCertificate(user!, idParam(params, "courseId"))),
});
