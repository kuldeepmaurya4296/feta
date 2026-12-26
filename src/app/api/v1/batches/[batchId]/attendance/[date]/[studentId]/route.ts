import { handler } from "@/server/http/handler";
import { dateParam, idParam } from "@/server/http/params";
import { attendanceInput, setAttendance, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const PUT = handler({
  access: "attendance.mark",
  input: attendanceInput,
  run: ({ user, params, input }) => whenClassroomOn(() => setAttendance(user!, idParam(params, "batchId"), dateParam(params, "date"), idParam(params, "studentId"), input)),
});
