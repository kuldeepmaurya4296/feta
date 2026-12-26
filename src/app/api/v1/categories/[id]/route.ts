import { categoryPatchInput, reassignInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { deleteCategory, updateCategory } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const PATCH = handler({
  access: "courses.manage",
  input: categoryPatchInput,
  run: ({ user, input, params }) => updateCategory(user!, idParam(params, "id"), input),
});

/** `?reassignToId=`: where this category's courses go. */
export const DELETE = handler({
  access: "courses.manage",
  input: reassignInput,
  run: ({ user, input, params }) => deleteCategory(user!, idParam(params, "id"), input.reassignToId),
});
