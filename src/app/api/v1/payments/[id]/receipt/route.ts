import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { receipt, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

/** The payer or staff with fees.view; GST worked out on the server. */
export const GET = handler({
  access: "signed_in",
  cache: "private",
  run: ({ user, params }) => whenPaymentsOn(() => receipt(user!, idParam(params, "id"))),
});
