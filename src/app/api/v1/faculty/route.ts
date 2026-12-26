import { handler } from "@/server/http/handler";
import { addFaculty, facultyFields, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "faculty.manage",
  input: facultyFields,
  successStatus: 201,
  run: ({ user, input }) => whenAdminOn(() => addFaculty(user!, input)),
});
