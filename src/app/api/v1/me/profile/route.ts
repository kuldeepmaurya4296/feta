import { handler } from "@/server/http/handler";
import { profileInput, updateMyProfile, whenLearningOn } from "@/server/services/learning";

export const maxDuration = 10;

/** A profile photo may come inline (shrunk by the browser). */
export const PATCH = handler({
  access: "student",
  input: profileInput,
  maxBodyBytes: 500_000,
  run: ({ user, input }) => whenLearningOn(() => updateMyProfile(user!, input)),
});
