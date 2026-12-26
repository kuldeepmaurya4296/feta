import { handler } from "@/server/http/handler";
import { logFeeReminder, reminderInput, whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

export const POST = handler({
  access: "fees.collect",
  input: reminderInput,
  successStatus: 201,
  run: ({ user, input, requestId }) => whenPaymentsOn(() => logFeeReminder(user!, input, requestId)),
});
