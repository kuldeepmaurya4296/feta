import "server-only";
import { fail } from "@/lib/result";
import { apiGraphqlOn } from "../env";
import { handler, type HandlerContext } from "../http/handler";
import { graphqlServer } from "./yoga";

/**
 * `/api/graphql` (GET for persisted queries, POST). Runs inside `handler()`: signed in (admins after the
 * emailed code), the origin check on POST, and 120 operations a minute per user. Batching is off, so one
 * request is one operation.
 */

export const GRAPHQL_LIMIT = { name: "graphql", limit: 120, windowSec: 60 } as const;
/** The app's requests are a hash and a few variables; 16 KB leaves room for GraphiQL outside Production. */
export const GRAPHQL_MAX_BODY = 16 * 1024;

async function run({ req, user }: HandlerContext<undefined>) {
  if (!apiGraphqlOn()) return fail("unavailable", "This isn't open on this site yet.");
  let request: Request = req;
  if (req.method === "POST") {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > GRAPHQL_MAX_BODY) return fail("too_large", "This request is too large.");
    const body = await req.text();
    if (body.length > GRAPHQL_MAX_BODY) return fail("too_large", "This request is too large.");
    request = new Request(req.url, { method: "POST", headers: req.headers, body });
  }
  const res = await graphqlServer().fetch(request, { user });
  // Every answer is this student's own data.
  res.headers.set("cache-control", "private, no-store");
  return res;
}

export const graphqlRoute = handler({
  access: "signed_in",
  rateLimits: [{ rule: GRAPHQL_LIMIT, by: "user" }],
  run,
});
