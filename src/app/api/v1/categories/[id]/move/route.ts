import { moveInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { moveCategory } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const POST = handler({
  access: "courses.manage",
  input: moveInput,
  run: ({ user, input, params }) => moveCategory(user!, idParam(params, "id"), input.direction),
});
