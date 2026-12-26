import { z } from "zod";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { setReelPublished } from "@/server/services/website";

export const maxDuration = 10;

export const POST = handler({
  access: "website.manage",
  input: z.object({ published: z.boolean() }),
  run: ({ user, input, params }) => setReelPublished(user!, idParam(params, "id"), input.published),
});
