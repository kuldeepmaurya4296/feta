import { handler } from "@/server/http/handler";
import { PRESIGN_LIMIT, presignInput, presignUpload } from "@/server/services/uploads";

export const maxDuration = 10;

/** A 5-minute upload link for one file of an allowed type and size. The file goes straight to R2. */
export const POST = handler({
  access: "signed_in",
  input: presignInput,
  rateLimits: [{ rule: PRESIGN_LIMIT, by: "user" }],
  run: ({ user, input }) => presignUpload(user!, input),
});
