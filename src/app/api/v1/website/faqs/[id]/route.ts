import { faqPatchInput } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { idParam } from "@/server/http/params";
import { faqs, updateFaq } from "@/server/services/website";

export const maxDuration = 10;

export const PATCH = handler({
  access: "website.manage",
  input: faqPatchInput,
  run: ({ user, input, params }) => updateFaq(user!, idParam(params, "id"), input),
});

export const DELETE = handler({ access: "website.manage", run: ({ user, params }) => faqs.remove(user!, idParam(params, "id")) });
