import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { lectureAttendanceInput, setLectureAttendance, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const PUT = handler({
  access: "support.manage",
  input: lectureAttendanceInput,
  run: ({ user, params, input }) => whenClassroomOn(() => setLectureAttendance(user!, idParam(params, "id"), idParam(params, "studentId"), input)),
});
