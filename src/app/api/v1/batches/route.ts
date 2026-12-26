import { handler } from "@/server/http/handler";
import { addBatch, batchFields, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const POST = handler({
  access: "batches.manage",
  input: batchFields,
  successStatus: 201,
  run: ({ user, input }) => whenAdminOn(() => addBatch(user!, input)),
});
