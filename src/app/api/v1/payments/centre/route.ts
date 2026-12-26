import { handler } from "@/server/http/handler";
import { centreInput, collectAtCentre, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const POST = handler({
  access: "fees.collect",
  input: centreInput,
  idempotent: true,
  successStatus: 201,
  run: ({ user, input }) => whenPaymentsOn(() => collectAtCentre(user!, input)),
});
