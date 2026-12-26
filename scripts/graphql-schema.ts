/**
 * Writes docs/backend/schema.graphql from the code (`npm run graphql:schema`). Introspection is off on Vercel,
 * so this file is how people read the schema; tests/integration/graphql.test.ts fails when it is stale.
 */
import { writeFileSync } from "node:fs";
import { printSchema } from "graphql";
import { schema } from "../src/server/graphql/schema";

writeFileSync("docs/backend/schema.graphql", `${printSchema(schema)}\n`);
console.log("docs/backend/schema.graphql written");
