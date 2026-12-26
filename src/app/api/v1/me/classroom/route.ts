import { handler } from "@/server/http/handler";
import { whenClassroomOn } from "@/server/services/classroom";
import { myClassroom } from "@/server/services/teaching";

export const maxDuration = 10;

/** The student's batches' classes, notices and lectures, and their own marks. */
export const GET = handler({
  access: "student",
  cache: "private",
  fresh: true,
  run: ({ user }) => whenClassroomOn(() => myClassroom(user!)),
});
