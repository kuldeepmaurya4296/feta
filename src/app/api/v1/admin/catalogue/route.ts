import { handler } from "@/server/http/handler";
import { staffCatalogue } from "@/server/services/catalogue-read";

export const maxDuration = 10;

/** Everything, drafts included, for staff screens. Quiz answers only with courses.manage. Never cached. */
export const GET = handler({ access: "signed_in", cache: "private", fresh: true, run: ({ user }) => staffCatalogue(user!) });
