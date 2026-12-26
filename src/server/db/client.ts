import "server-only";
import { MongoClient, type ClientSession, type Db, type TransactionOptions } from "mongodb";
import { attachDatabasePool } from "@vercel/functions";
import { env } from "../env";
import { HttpError } from "../http/errors";

/**
 * One MongoClient per function instance, reused by every request it serves (Fluid compute).
 * Made on first use, not at import, so builds never connect. Never close it inside a request.
 */
type Holder = { client: MongoClient; uri: string };
const g = globalThis as typeof globalThis & { _fetaMongo?: Holder; _fetaLines?: Map<string, Promise<unknown>> };

function config() {
  const e = env();
  if (!e.MONGODB_URI || !e.dbName) throw new HttpError("unavailable", "The database is not set up yet.", undefined, 30);
  return { uri: e.MONGODB_URI, dbName: e.dbName, maxPoolSize: e.MONGODB_MAX_POOL_SIZE };
}

export function mongoClient(): MongoClient {
  const { uri, maxPoolSize } = config();
  if (g._fetaMongo?.uri === uri) return g._fetaMongo.client;
  // The address changed (tests, scripts): close the old pool instead of leaking it.
  void g._fetaMongo?.client.close().catch(() => {});
  const client = new MongoClient(uri, {
    // Atlas Free allows 500 connections across every instance: keep each pool small (MONGODB_MAX_POOL_SIZE).
    maxPoolSize,
    minPoolSize: 0,
    maxIdleTimeMS: 5_000,
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 5_000,
    appName: "feta-lms",
    retryWrites: true,
    readPreference: "primary",
  });
  // Lets Vercel release idle connections before it suspends the instance. Does nothing elsewhere.
  attachDatabasePool(client);
  g._fetaMongo = { client, uri };
  return client;
}

export const db = (): Db => mongoClient().db(config().dbName);

/** For scripts and tests only. */
export async function closeMongo() {
  const holder = g._fetaMongo;
  g._fetaMongo = undefined;
  await holder?.client.close();
}

/**
 * Runs `fn` in a transaction. The driver retries the whole callback on TransientTransactionError and the
 * commit on UnknownTransactionCommitResult, so `fn` must be safe to run more than once (no outside side
 * effects inside it: queue messages in the outbox instead). Money and certificates use majority writes.
 *
 * `inLine` queues transactions with the same name in this server process, one after another. Every
 * transaction that takes a human number (receipt, refund, roll, certificate) passes "numbers": they all
 * write the same few counter documents, and when many start at once MongoDB aborts all but one, the driver
 * backs off and retries them, and a fee-deadline rush of 25 payments took over a second each. Waiting in
 * line costs one short transaction each instead. One name for all of them, so no two lines can deadlock.
 */
export async function withTransaction<T>(fn: (session: ClientSession) => Promise<T>, options?: TransactionOptions & { inLine?: "numbers" }): Promise<T> {
  const { inLine: line, ...txOptions } = options ?? {};
  const run = async () => {
    const session = mongoClient().startSession();
    try {
      return await session.withTransaction(fn, {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary",
        ...txOptions,
      });
    } finally {
      await session.endSession();
    }
  };
  return line ? inLine(line, run) : run();
}

/** Runs `work` after every earlier call with the same name has finished (in this process). */
export function inLine<T>(name: string, work: () => Promise<T>): Promise<T> {
  const lines = (g._fetaLines ??= new Map());
  const previous = lines.get(name) ?? Promise.resolve();
  const result = previous.then(work, work);
  const tail = result.then(
    () => undefined,
    () => undefined
  );
  lines.set(name, tail);
  void tail.then(() => {
    if (lines.get(name) === tail) lines.delete(name);
  });
  return result;
}
