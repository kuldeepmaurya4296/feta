import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteStudent, studentPatchInput, updateStudent, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const PATCH = handler({
  access: "students.edit",
  input: studentPatchInput,
  run: ({ user, params, input }) => whenAdminOn(() => updateStudent(user!, idParam(params, "id"), input)),
});

/** Removes the student, their records, login, messages and files in storage. */
export const DELETE = handler({
  access: "students.delete",
  run: ({ user, params }) => whenAdminOn(() => deleteStudent(user!, idParam(params, "id"))),
});
