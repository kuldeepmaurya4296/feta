import { handler } from "@/server/http/handler";
import { whenClassroomOn } from "@/server/services/classroom";
import { staffClassroom } from "@/server/services/teaching";

export const maxDuration = 10;

/** Classroom records for staff (a trainer: their batches only). */
export const GET = handler({
  access: "batches.view",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenClassroomOn(() => staffClassroom(user!)),
});
