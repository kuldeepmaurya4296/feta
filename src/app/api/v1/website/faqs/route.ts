import { faqFields } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { addFaq } from "@/server/services/website";

export const maxDuration = 10;

export const POST = handler({
  access: "website.manage",
  input: faqFields,
  successStatus: 201,
  run: ({ user, input }) => addFaq(user!, input),
});
