/**
 * Database tasks: npm run db:indexes | db:seed | db:migrate | db:status | db:restore
 *
 *   npm run db:restore -- --from=./backups/2027-01-10 --db=feta_lms_restore
 *                                         put a downloaded backup folder into an EMPTY database, then indexes
 *   npm run db:seed -- --reset            drop the database first, then seed
 *   npm run db:seed -- --db=feta_lms_vapt  use another database on the same cluster
 *   npm run db:seed -- --load-students=300 also add load-001@load.test … for the k6 tests (tests/load)
 *   npm run db:indexes -- --env-file=.env.preview
 *
 * Reads .env.local and then .env (values already set win). Runs with the react-server condition so
 * `server-only` modules load outside Next. Refuses to seed or reset the production database.
 */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const task = args.find((a) => !a.startsWith("--"));
const flag = (name: string) => args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const flagValue = (name: string) => flag(name)?.split("=").slice(1).join("=") || undefined;

const envFile = flagValue("env-file");
for (const file of envFile ? [envFile] : [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
  else if (envFile) throw new Error(`Env file not found: ${file}`);
}
const dbOverride = flagValue("db");
if (dbOverride) process.env.MONGODB_DB_NAME = dbOverride;

async function main() {
  const { env } = await import("../src/server/env");
  const { db, closeMongo } = await import("../src/server/db/client");
  const e = env();
  const database = db();
  console.log(`Database: ${database.databaseName}${e.VERCEL_ENV ? ` (${e.VERCEL_ENV})` : ""}`);

  try {
    if (task === "indexes") {
      const { ensureIndexes } = await import("../src/server/db/indexes");
      const out = await ensureIndexes(database);
      console.log(`Indexes ready on ${out.length} collections (${out.reduce((t, c) => t + c.indexes, 0)} indexes).`);
    } else if (task === "seed") {
      const { seedDatabase, PROTECTED_DB_NAMES } = await import("../src/server/db/seed");
      if (e.VERCEL_ENV === "production" || PROTECTED_DB_NAMES.has(database.databaseName)) {
        throw new Error(`Refusing to seed "${database.databaseName}": it is a production database. Pass --db=feta_lms_dev.`);
      }
      const report = await seedDatabase(database, { reset: Boolean(flag("reset")) });
      for (const r of report) console.log(`  ${r.collection.padEnd(20)} ${r.documents}`);
      console.log(`Seeded ${report.length} collections. Seed accounts use the demo password.`);
      const load = flagValue("load-students");
      if (load) {
        const { addLoadStudents } = await import("../src/server/db/load-seed");
        console.log(`Added ${await addLoadStudents(database, Number(load))} load-test students (load-0001@load.test …).`);
      }
    } else if (task === "migrate") {
      const { col } = await import("../src/server/db/collections");
      const dir = path.join(process.cwd(), "scripts/migrations");
      const files = readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.ts$/.test(f)).sort();
      const done = new Set((await col("migrations", database).find({}, { projection: { _id: 1 } }).toArray()).map((m) => m._id));
      let applied = 0;
      for (const file of files) {
        if (done.has(file)) continue;
        const mod = (await import(pathToFileURL(path.join(dir, file)).href)) as { up: (d: typeof database) => Promise<void> };
        console.log(`Applying ${file}…`);
        await mod.up(database);
        await col("migrations", database).insertOne({ _id: file, appliedAt: new Date() });
        applied++;
      }
      console.log(applied ? `Applied ${applied} migration(s).` : "No migrations to apply.");
    } else if (task === "restore") {
      const from = flagValue("from");
      if (!from || !existsSync(from)) throw new Error("Pass --from=<folder with the backup's .ejson.gz files>.");
      const { PROTECTED_DB_NAMES } = await import("../src/server/db/seed");
      if (PROTECTED_DB_NAMES.has(database.databaseName) && !flag("into-production")) {
        throw new Error(`Refusing to restore into "${database.databaseName}". Restore into a scratch database (--db=feta_lms_restore) first; add --into-production only for a real recovery.`);
      }
      const { restoreCollections } = await import("../src/server/services/backup");
      const { readFileSync } = await import("node:fs");
      const files = readdirSync(from)
        .filter((f) => f.endsWith(".ejson.gz"))
        .sort()
        .map((f) => ({ name: f.replace(/\.ejson\.gz$/, ""), bytes: new Uint8Array(readFileSync(path.join(from, f))) }));
      if (!files.length) throw new Error("No .ejson.gz files in that folder.");
      const out = await restoreCollections(database, files);
      for (const r of out) console.log(`  ${r.name.padEnd(20)} ${r.documents}`);
      const { ensureIndexes } = await import("../src/server/db/indexes");
      await ensureIndexes(database);
      console.log(`Restored ${out.length} collections and built the indexes.`);
    } else if (task === "status") {
      const ping = await database.command({ ping: 1 });
      const hello = await database.admin().command({ hello: 1 });
      const names = (await database.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort();
      console.log(`Ping: ${ping.ok === 1 ? "ok" : "failed"} · replica set: ${hello.setName ?? "none"} · collections: ${names.length}`);
    } else {
      console.log("Usage: tsx scripts/db.ts <indexes|seed|migrate|status|restore> [--reset] [--db=name] [--load-students=N] [--from=folder] [--env-file=path]");
      process.exitCode = 1;
    }
  } finally {
    await closeMongo();
  }
}

main().catch((err: unknown) => {
  // Driver errors can include the connection string's host; never print the URI or its password.
  const message = err instanceof Error ? err.message.replace(/mongodb(\+srv)?:\/\/[^\s]+/g, "mongodb://…") : String(err);
  console.error(`Failed: ${message}`);
  process.exitCode = 1;
});
