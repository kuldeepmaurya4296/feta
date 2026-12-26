import { handler } from "@/server/http/handler";
import { requestSecondStep } from "@/server/services/auth";

export const maxDuration = 10;

/** Decision H: the admin asks for the emailed code. Limits (1 a minute, 10 a day) inside the service. */
export const POST = handler({
  access: "signed_in",
  allowSecondStepPending: true,
  run: ({ user, ip }) => requestSecondStep(user!, ip),
});
