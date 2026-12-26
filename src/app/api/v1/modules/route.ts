import { moduleCreateInput } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { addModule } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const POST = handler({
  access: "courses.manage",
  input: moduleCreateInput,
  successStatus: 201,
  run: ({ user, input }) => addModule(user!, input),
});
