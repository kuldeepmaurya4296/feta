import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { refundable, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const GET = handler({
  access: "fees.refund",
  cache: "private",
  fresh: true,
  run: ({ params }) => whenPaymentsOn(() => refundable(idParam(params, "id"))),
});
