import { ok } from "@/lib/result";
import { levelFields } from "@/lib/schemas/catalogue";
import { handler } from "@/server/http/handler";
import { publicCatalogue } from "@/server/services/catalogue-read";
import { addLevel } from "@/server/services/catalogue-write";

export const maxDuration = 10;

export const GET = handler({ access: "public", cache: "cdn-1m", run: async () => ok((await publicCatalogue()).levels) });

export const POST = handler({
  access: "courses.manage",
  input: levelFields,
  successStatus: 201,
  run: ({ user, input }) => addLevel(user!, input),
});
