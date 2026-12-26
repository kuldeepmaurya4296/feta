import { handler } from "@/server/http/handler";
import { addLecture, guestFields, listLectures, whenClassroomOn } from "@/server/services/classroom";

export const maxDuration = 10;

export const GET = handler({
  access: "support.manage",
  cache: "private",
  run: ({ user }) => whenClassroomOn(() => listLectures(user!)),
});

export const POST = handler({
  access: "support.manage",
  input: guestFields,
  successStatus: 201,
  run: ({ user, input }) => whenClassroomOn(() => addLecture(user!, input)),
});
