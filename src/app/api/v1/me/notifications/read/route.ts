import { handler } from "@/server/http/handler";
import { markRead, readInput, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

export const POST = handler({
  access: "signed_in",
  input: readInput,
  run: ({ user, input }) => whenLearningOn(() => markRead(user!, input)),
});
