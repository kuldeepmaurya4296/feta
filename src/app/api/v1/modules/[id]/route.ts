import { modulePatchInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteModule, updateModule } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PATCH = handler({
  access: "courses.manage",
  input: modulePatchInput,
  run: ({ user, input, params }) => updateModule(user!, idParam(params, "id"), input),
});

export const DELETE = handler({ access: "courses.manage", run: ({ user, params }) => deleteModule(user!, idParam(params, "id")) });
