import { graphqlRoute } from "@/server/graphql/endpoint";

export const maxDuration = 10;

/** Student reads (`me`, `myCourse`, `myFees`); queries only. See docs/backend/05-graphql-api.md. */
export const GET = graphqlRoute;
export const POST = graphqlRoute;
