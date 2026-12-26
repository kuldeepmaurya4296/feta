import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { gradeAssessment, gradeInput } from "@/server/services/teaching";

export const maxDuration = 10;

export const PUT = handler({
  access: "assessments.manage",
  input: gradeInput,
  run: ({ user, params, input }) => whenClassroomOn(() => gradeAssessment(user!, idParam(params, "id"), idParam(params, "studentId"), input)),
});
