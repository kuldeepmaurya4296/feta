import { handler } from "@/server/http/handler";
import { completeInput, completeUpload } from "@/server/services/uploads";

export const maxDuration = 10;

/** Checks the uploaded file (size, type, first bytes) and keeps it, or deletes it. */
export const POST = handler({
  access: "signed_in",
  input: completeInput,
  run: ({ user, input }) => completeUpload(user!, input.uploadId),
});
