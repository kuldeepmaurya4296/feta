import { handler } from "@/server/http/handler";
import { secondStepVerifyInput, verifySecondStep } from "@/server/services/auth";

export const maxDuration = 10;

/** Decision H: a right code grants this session; the page then refreshes the session cookie. */
export const POST = handler({
  access: "signed_in",
  allowSecondStepPending: true,
  input: secondStepVerifyInput,
  run: ({ user, input, ip }) => verifySecondStep(user!, input, ip),
});
