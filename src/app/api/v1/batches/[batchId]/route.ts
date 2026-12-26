import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { batchPatch, deleteBatch, updateBatch, whenAdminOn } from "@/server/services/office";

export const maxDuration = 10;

export const PATCH = handler({
  access: "batches.manage",
  input: batchPatch,
  run: ({ user, params, input }) => whenAdminOn(() => updateBatch(user!, idParam(params, "batchId"), input)),
});

export const DELETE = handler({
  access: "batches.manage",
  run: ({ user, params }) => whenAdminOn(() => deleteBatch(user!, idParam(params, "batchId"))),
});
