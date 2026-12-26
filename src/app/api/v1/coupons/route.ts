import { handler } from "@/server/http/handler";
import { addCoupon, couponInput, listCoupons, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const GET = handler({
  access: "coupons.manage",
  cache: "private",
  run: () => whenPaymentsOn(() => listCoupons()),
});

export const POST = handler({
  access: "coupons.manage",
  input: couponInput,
  successStatus: 201,
  run: ({ user, input }) => whenPaymentsOn(() => addCoupon(user!, input)),
});
