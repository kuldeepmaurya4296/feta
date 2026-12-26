import { handler } from "@/server/http/handler";
import { checkCoupon, COUPON_CHECK_LIMIT, couponCheckInput, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

/** Anyone at checkout may test a code; the price is worked out again when the order is made. */
export const POST = handler({
  access: "public",
  input: couponCheckInput,
  rateLimits: [{ rule: COUPON_CHECK_LIMIT, by: "ip" }],
  run: ({ input }) => whenPaymentsOn(() => checkCoupon(input)),
});
