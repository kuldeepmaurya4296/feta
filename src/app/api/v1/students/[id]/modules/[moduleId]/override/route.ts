import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenClassroomOn } from "@/server/services/classroom";
import { overrideInput, setModuleOverride } from "@/server/services/teaching";

export const maxDuration = 10;

export const POST = handler({
  access: "courses.manage",
  input: overrideInput,
  run: ({ user, params, input }) => whenClassroomOn(() => setModuleOverride(user!, idParam(params, "id"), idParam(params, "moduleId"), input)),
});
