import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { addDocument, documentInput, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

/** Staff with students.edit, or the student for their own ID proof. */
export const POST = handler({
  access: "signed_in",
  input: documentInput,
  successStatus: 201,
  run: ({ user, params, input }) => whenAdminOn(() => addDocument(user!, idParam(params, "id"), input)),
});
