import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { assignBatch, assignBatchInput } from "@/server/services/registration";
import { whenPaymentsOn } from "@/server/services/payments";

export const maxDuration = 10;

/** `{ batchId }` puts the student in that batch for this course; `""` takes them out. */
export const PATCH = handler({
  access: "students.edit",
  input: assignBatchInput,
  run: ({ user, input, params, requestId }) => whenPaymentsOn(() => assignBatch(user!, idParam(params, "id"), input.batchId, requestId)),
});
