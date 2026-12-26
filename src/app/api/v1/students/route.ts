import { handler } from "@/server/http/handler";
import { registerAtCentre, registrationInput } from "@/server/services/registration";
import { whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 15;

/** Admission at the centre, with the first payment if one was taken at the desk. */
export const POST = handler({
  access: "students.register",
  input: registrationInput,
  idempotent: true,
  successStatus: 201,
  run: ({ user, input }) => whenPaymentsOn(() => registerAtCentre(user!, input)),
});
