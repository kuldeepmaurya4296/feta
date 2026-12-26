import { handler } from "@/server/http/handler";
import { REGISTRATION_LIMIT, registerOnline, registrationInput } from "@/server/services/registration";
import { whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 15;

/** Website registration (decision G: needs the code sent to the email). Returns a one-time sign-in token. */
export const POST = handler({
  access: "public",
  input: registrationInput,
  idempotent: true,
  successStatus: 201,
  rateLimits: [{ rule: REGISTRATION_LIMIT, by: "ip" }],
  run: ({ input }) => whenPaymentsOn(() => registerOnline(input)),
});
