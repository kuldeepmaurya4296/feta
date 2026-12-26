import { levelPatchInput, reassignInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteLevel, updateLevel } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PATCH = handler({
  access: "courses.manage",
  input: levelPatchInput,
  run: ({ user, input, params }) => updateLevel(user!, idParam(params, "id"), input),
});

/** `?reassignToId=`: where this level's courses go. */
export const DELETE = handler({
  access: "courses.manage",
  input: reassignInput,
  run: ({ user, input, params }) => deleteLevel(user!, idParam(params, "id"), input.reassignToId),
});
