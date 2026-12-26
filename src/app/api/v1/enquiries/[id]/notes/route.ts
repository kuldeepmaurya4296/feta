import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { addEnquiryNote, noteInput, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "enquiries.manage",
  input: noteInput,
  successStatus: 201,
  run: ({ user, params, input }) => whenAdminOn(() => addEnquiryNote(user!, idParam(params, "id"), input)),
});
