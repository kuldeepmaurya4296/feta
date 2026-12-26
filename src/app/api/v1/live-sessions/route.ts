import { handler } from "@/server/http/handler";
import { addLive, listLive, liveFields, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const GET = handler({
  access: "attendance.mark",
  cache: "private",
  run: ({ user }) => whenClassroomOn(() => listLive(user!)),
});

export const POST = handler({
  access: "attendance.mark",
  input: liveFields,
  successStatus: 201,
  run: ({ user, input }) => whenClassroomOn(() => addLive(user!, input)),
});
