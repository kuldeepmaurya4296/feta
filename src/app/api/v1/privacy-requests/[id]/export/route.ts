import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { whenAdminOn } from "@/server/services/office";
import { exportStudentData } from "@/server/services/office-settings";

export const maxDuration = 10;

/** `id` is the student's id: everything held about them. */
export const GET = handler({
  access: "privacy.manage",
  cache: "private",
  run: ({ user, params }) => whenAdminOn(() => exportStudentData(user!, idParam(params, "id"))),
});
