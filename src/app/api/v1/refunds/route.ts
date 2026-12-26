import { handler } from "@/server/http/handler";
import { recordRefund, refundInput, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 20;

/** Records a refund; online payments are refunded through Razorpay too. */
export const POST = handler({
  access: "fees.refund",
  input: refundInput,
  idempotent: true,
  successStatus: 201,
  run: ({ user, input }) => whenPaymentsOn(() => recordRefund(user!, input)),
});
