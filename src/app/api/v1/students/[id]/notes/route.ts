import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { addStudentNote, noteInput, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "students.edit",
  input: noteInput,
  successStatus: 201,
  run: ({ user, params, input }) => whenAdminOn(() => addStudentNote(user!, idParam(params, "id"), input)),
});
