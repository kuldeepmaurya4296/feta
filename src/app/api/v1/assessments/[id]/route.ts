import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { assessmentPatch, deleteAssessment, updateAssessment } from "@/server/services/teaching";

export const maxDuration = 10;

export const PATCH = handler({
  access: "assessments.manage",
  input: assessmentPatch,
  run: ({ user, params, input }) => whenClassroomOn(() => updateAssessment(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "assessments.manage",
  run: ({ user, params }) => whenClassroomOn(() => deleteAssessment(user!, idParam(params, "id"))),
});
