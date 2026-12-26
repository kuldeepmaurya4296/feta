import { handler } from "@/server/http/handler";
import { fileRedirect } from "@/server/services/uploads";

export const maxDuration = 10;

/**
 * Opens a file: checks who may see it each time, then redirects to a 10-minute R2 link. Unknown and
 * forbidden ids are both 404. Signed-out visitors get only public files (thumbnails, free previews).
 */
export const GET = handler({
  access: "public",
  run: async ({ user, params }) => {
    const res = await fileRedirect(user, typeof params.uploadId === "string" ? params.uploadId : "");
    if (!res.ok) return res;
    return new Response(null, {
      status: 302,
      headers: {
        location: res.data.location,
        // Thumbnails may be kept by the browser for a few minutes (the link inside lasts 10); nothing else is.
        "cache-control": res.data.public ? "public, max-age=300" : "private, no-store",
        "referrer-policy": "no-referrer",
      },
    });
  },
});
