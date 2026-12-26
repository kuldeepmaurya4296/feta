import { handler } from "@/server/http/handler";
import { whenClassroomOn } from "@/server/services/classroom";
import { practicalListInput, practicalQueue } from "@/server/services/teaching";

export const maxDuration = 10;

export const GET = handler({
  access: "practicals.review",
  input: practicalListInput,
  cache: "private",
  run: ({ user, input }) => whenClassroomOn(() => practicalQueue(user!, input)),
});
