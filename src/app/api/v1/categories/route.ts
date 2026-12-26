import { ok } from "@/lib/result";
import { categoryFields } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { publicCatalogue } from "@/server/services/catalogue-read";
import { addCategory } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const GET = handler({ access: "public", cache: "cdn-1m", run: async () => ok((await publicCatalogue()).categories) });

export const POST = handler({
  access: "courses.manage",
  input: categoryFields,
  successStatus: 201,
  run: ({ user, input }) => addCategory(user!, input),
});
