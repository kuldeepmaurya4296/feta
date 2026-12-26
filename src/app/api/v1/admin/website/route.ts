import { handler } from "@/server/http/handler";
import { adminWebsite } from "@/server/services/website";

export const maxDuration = 10;

/** Website CMS data, unpublished items included. */
export const GET = handler({ access: "website.manage", cache: "private", fresh: true, run: () => adminWebsite() });
