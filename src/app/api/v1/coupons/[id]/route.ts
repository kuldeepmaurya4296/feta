import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { couponInput, deleteCoupon, updateCoupon, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const PATCH = handler({
  access: "coupons.manage",
  input: couponInput,
  run: ({ user, input, params }) => whenPaymentsOn(() => updateCoupon(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "coupons.manage",
  run: ({ user, params }) => whenPaymentsOn(() => deleteCoupon(user!, idParam(params, "id"))),
});
