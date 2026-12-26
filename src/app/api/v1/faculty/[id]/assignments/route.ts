import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { assignmentsInput, setFacultyAssignments, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const PUT = handler({
  access: "faculty.manage",
  input: assignmentsInput,
  run: ({ user, params, input }) => whenAdminOn(() => setFacultyAssignments(user!, idParam(params, "id"), input)),
});
