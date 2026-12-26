# Migrations

One file per change, named `YYYY-MM-DD-what-it-does.ts`, run in name order by `npm run db:migrate`.
Each file exports `up(db)` and must be safe to run twice (use `updateMany` with a filter that skips
documents already changed). Applied files are recorded in the `migrations` collection.

```ts
import type { Db } from "mongodb";

export async function up(db: Db) {
  await db.collection("submissions").updateMany({ batchId: { $exists: false } }, [/* … */]);
}
```

New indexes don't need a migration: add them to `src/server/db/indexes.ts` and run `npm run db:indexes`.
