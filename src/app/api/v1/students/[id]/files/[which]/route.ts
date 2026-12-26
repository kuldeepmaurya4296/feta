import { handler } from "@/server/http/handler";
import { idParam, slugParam } from "@/server/http/params";
import { studentFile } from "@/server/services/people-read";

export const maxDuration = 10;

/** A photo or ID proof that came inline with a registration: the student themselves or staff. */
export const GET = handler({
  access: "signed_in",
  run: ({ user, params }) => studentFile(user!, idParam(params, "id"), slugParam(params, "which")),
});
