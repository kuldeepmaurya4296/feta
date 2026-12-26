import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deletePayment, paymentPatchInput, updatePayment, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const PATCH = handler({
  access: "fees.edit",
  input: paymentPatchInput,
  run: ({ user, input, params }) => whenPaymentsOn(() => updatePayment(user!, idParam(params, "id"), input)),
});

export const DELETE = handler({
  access: "fees.edit",
  run: ({ user, params }) => whenPaymentsOn(() => deletePayment(user!, idParam(params, "id"))),
});
