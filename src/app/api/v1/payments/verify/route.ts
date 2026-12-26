import { handler } from "@/server/http/handler";
import { verifyInput, verifyPayment, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 15;

/** Step 2: checkout came back; the signature is checked and Razorpay is asked before anything is marked paid. */
export const POST = handler({
  access: "student",
  input: verifyInput,
  run: ({ user, input }) => whenPaymentsOn(() => verifyPayment(user!, input)),
});
