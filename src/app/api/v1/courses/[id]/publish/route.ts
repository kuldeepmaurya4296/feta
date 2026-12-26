import { z } from "zod";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { setCoursePublished } from "@/server/services/catalogue-write";

export const maxDuration = 10;

/** Sets the state the page asked for (not a toggle), so a double click can't undo itself. */
export const POST = handler({
  access: "courses.manage",
  input: z.object({ published: z.boolean() }),
  run: ({ user, input, params }) => setCoursePublished(user!, idParam(params, "id"), input.published),
});
