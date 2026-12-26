import { reelFields } from "@/lib/schemas/website";
import { handler } from "@/server/http/handler";
import { addReel } from "@/server/services/website";

export const maxDuration = 10;

export const POST = handler({
  access: "website.manage",
  input: reelFields,
  successStatus: 201,
  run: ({ user, input }) => addReel(user!, input),
});
