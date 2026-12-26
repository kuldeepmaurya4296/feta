import { z } from "zod";
import { unlockRule } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { setModuleRule } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PUT = handler({
  access: "courses.manage",
  input: z.object({ unlockRule }),
  run: ({ user, input, params }) => setModuleRule(user!, idParam(params, "id"), input.unlockRule),
});
