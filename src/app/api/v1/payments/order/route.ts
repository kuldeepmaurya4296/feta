import { handler } from "@/server/http/handler";
import { createOrder, ORDER_LIMIT, orderInput, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 15;

/** Step 1 of an online payment: the server prices it and opens a Razorpay order. */
export const POST = handler({
  access: "student",
  input: orderInput,
  rateLimits: [{ rule: ORDER_LIMIT, by: "user" }],
  run: ({ user, input }) => whenPaymentsOn(() => createOrder(user!, input)),
});
