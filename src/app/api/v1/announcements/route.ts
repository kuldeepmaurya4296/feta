import { handler } from "@/server/http/handler";
import { addNotice, announcementFields, listNotices, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const GET = handler({
  access: "attendance.mark",
  cache: "private",
  run: ({ user }) => whenClassroomOn(() => listNotices(user!)),
});

export const POST = handler({
  access: "attendance.mark",
  input: announcementFields,
  successStatus: 201,
  run: ({ user, input }) => whenClassroomOn(() => addNotice(user!, input)),
});
