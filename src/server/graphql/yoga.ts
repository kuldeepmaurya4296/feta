import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { costLimitPlugin } from "@escape.tech/graphql-armor-cost-limit";
import { blockFieldSuggestionsPlugin } from "@escape.tech/graphql-armor-block-field-suggestions";
import { maxAliasesPlugin } from "@escape.tech/graphql-armor-max-aliases";
import { maxDepthPlugin } from "@escape.tech/graphql-armor-max-depth";
import { maxTokensPlugin } from "@escape.tech/graphql-armor-max-tokens";
// A Yoga plugin, not a React hook; renamed so the hooks lint rule leaves it alone.
import { usePersistedOperations as persistedOperationsPlugin } from "@graphql-yoga/plugin-persisted-operations";
import { GraphQLError, NoSchemaIntrospectionCustomRule } from "graphql";
import { createYoga, type Plugin } from "graphql-yoga";
import { PERSISTED_DOCUMENTS } from "@/lib/graphql/documents";
import { GENERIC_MESSAGE } from "../http/errors";
import { errorFields, log } from "../log";
import { env, graphqlPersistedOnly } from "../env";
import { schema, type GraphqlContext } from "./schema";

/**
 * The GraphQL server (05-graphql-api.md §1, §5). The route runs it inside `handler()`, so sign-in, the
 * rate limit and the origin check are the same as REST. Here:
 * - persisted operations: the app's own queries by sha256; Production (or GRAPHQL_PERSISTED_ONLY) takes nothing else
 * - depth 6, aliases 10, tokens 1,000, cost 1,000; no batched requests
 * - introspection and GraphiQL only on a developer's machine; on Vercel (Preview and Production) no introspection,
 *   no field suggestions, and the limits count introspection too. The schema is in docs/backend/schema.graphql.
 * - errors masked: the client gets the message of an error we threw on purpose, or a generic one with a reference
 */

export const GRAPHQL_LIMITS = { depth: 6, aliases: 10, tokens: 1000, cost: 1000 } as const;

/** sha256 → query text. A hash is checked against its text once, when the server starts. */
const BY_HASH = new Map(
  PERSISTED_DOCUMENTS.map((d) => {
    const actual = createHash("sha256").update(d.text).digest("hex");
    if (actual !== d.hash) throw new Error(`Persisted GraphQL document ${d.name} has a stale hash`);
    return [d.hash, d.text] as const;
  })
);

/** Deployments refuse introspection (GraphiQL's schema query), even if a query got through some other way. */
const noIntrospection: Plugin = {
  onValidate({ addValidationRule }) {
    addValidationRule(NoSchemaIntrospectionCustomRule);
  },
};

/** A developer's machine: not a Vercel deployment. */
const onLocalMachine = () => !env().VERCEL_ENV || env().VERCEL_ENV === "development";

/** By name, not instanceof: a bundler can load graphql twice, and an error from the other copy is still ours. */
const isGraphqlError = (e: unknown): e is GraphQLError => e instanceof Error && e.name === "GraphQLError";

function maskError(error: unknown): Error {
  const original = isGraphqlError(error) ? error.originalError : undefined;
  // Errors we raised on purpose (scope refusals, HttpError from a service, limits, bad queries) keep their message.
  if (isGraphqlError(error) && (!original || isGraphqlError(original))) {
    return isGraphqlError(original) ? original : error;
  }
  const ref = randomUUID().slice(0, 8);
  log.error("graphql_failed", { ref, path: isGraphqlError(error) ? error.path?.join(".") : undefined, ...errorFields(original ?? error) });
  return new GraphQLError(`${GENERIC_MESSAGE} (ref ${ref})`, { extensions: { code: "unknown" } });
}

let yoga: ReturnType<typeof createYoga<GraphqlContext>> | null = null;

export function graphqlServer() {
  if (yoga) return yoga;
  const local = onLocalMachine();
  yoga = createYoga<GraphqlContext>({
    schema,
    graphqlEndpoint: "/api/graphql",
    fetchAPI: { Response },
    batching: false,
    landingPage: false,
    graphiql: local ? { title: "FETA LMS GraphQL" } : false,
    logging: false,
    maskedErrors: { maskError, isDev: false },
    plugins: [
      persistedOperationsPlugin({
        getPersistedOperation: (hash) => BY_HASH.get(hash) ?? null,
        // Read on each request, so the setting can change without a new server.
        allowArbitraryOperations: () => !graphqlPersistedOnly(),
        customErrors: {
          notFound: { message: "This query isn't one the app sends.", extensions: { code: "invalid" } },
          persistedQueryOnly: { message: "Only the app's own queries are accepted.", extensions: { code: "forbidden" } },
        },
      }),
      maxDepthPlugin({ n: GRAPHQL_LIMITS.depth, ignoreIntrospection: local, flattenFragments: true, exposeLimits: false }),
      maxAliasesPlugin({ n: GRAPHQL_LIMITS.aliases, exposeLimits: false }),
      maxTokensPlugin({ n: GRAPHQL_LIMITS.tokens, exposeLimits: false }),
      costLimitPlugin({ maxCost: GRAPHQL_LIMITS.cost, ignoreIntrospection: local, exposeLimits: false }),
      ...(local ? [] : [blockFieldSuggestionsPlugin({ mask: "[Suggestion hidden]" }), noIntrospection]),
    ],
  });
  return yoga;
}

/** For tests that switch the environment between cases. */
export function resetGraphqlServer() {
  yoga = null;
}
