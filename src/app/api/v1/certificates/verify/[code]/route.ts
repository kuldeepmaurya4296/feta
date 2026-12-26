import { handler } from "@/server/http/handler";
import { slugParam } from "@/server/http/params";
import { verifyCertificate } from "@/server/services/certificates-public";

export const maxDuration = 10;

/** Public check for the /verify page. Not cached, so a revoked certificate stops verifying at once. */
export const GET = handler({
  access: "public",
  rateLimits: [{ rule: { name: "certificate-verify", limit: 30, windowSec: 60 }, by: "ip" }],
  run: ({ params }) => verifyCertificate(slugParam(params, "code")),
});
