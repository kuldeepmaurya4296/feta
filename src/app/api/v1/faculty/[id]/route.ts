import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteFaculty, deleteFacultyInput, facultyPatch, updateFaculty, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const PATCH = handler({
  access: "faculty.manage",
  input: facultyPatch,
  run: ({ user, params, input }) => whenAdminOn(() => updateFaculty(user!, idParam(params, "id"), input)),
});

/** Body: { reassignToId? } — that trainer takes over the courses and batches. */
export const DELETE = handler({
  access: "faculty.manage",
  input: deleteFacultyInput,
  run: ({ user, params, input }) => whenAdminOn(() => deleteFaculty(user!, idParam(params, "id"), input)),
});
