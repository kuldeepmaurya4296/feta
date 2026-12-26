import { handler } from "@/server/http/handler";
import { whenClassroomOn } from "@/server/services/classroom";
import { addAssessment, assessmentFields, listAssessments } from "@/server/services/teaching";

export const maxDuration = 10;

export const GET = handler({
  access: "assessments.manage",
  cache: "private",
  run: ({}) => whenClassroomOn(() => listAssessments()),
});

export const POST = handler({
  access: "assessments.manage",
  input: assessmentFields,
  successStatus: 201,
  run: ({ user, input }) => whenClassroomOn(() => addAssessment(user!, input)),
});
