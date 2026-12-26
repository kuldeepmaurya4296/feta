import { handler } from "@/server/http/handler";
import { listPayments, paymentListInput, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const GET = handler({
  access: "fees.view",
  input: paymentListInput,
  cache: "private",
  fresh: true,
  run: ({ input }) => whenPaymentsOn(() => listPayments(input)),
});
