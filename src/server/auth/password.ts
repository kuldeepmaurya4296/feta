import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Password hashes with scrypt from node:crypto (no native add-on, so it runs on Vercel functions).
 * Format: `scrypt$1$<N>$<r>$<p>$<salt b64url>$<hash b64url>`. The version and cost live in the string, so the
 * cost can rise later: `needsRehash` says when to store a new hash after a good sign-in.
 * Cost is one of OWASP's scrypt settings (N=2^15, r=8, p=3), about 32 MiB per hash.
 */
const COST = { N: 2 ** 15, r: 8, p: 3 } as const;
const KEY_LENGTH = 32;
const PREFIX = "scrypt$1$";

function scrypt(password: string, salt: Buffer, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, KEY_LENGTH, { ...opts, maxmem: 256 * opts.N! * opts.r! }, (err, key) =>
      err ? reject(err) : resolve(key)
    )
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, COST);
  return `${PREFIX}${COST.N}$${COST.r}$${COST.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

function parse(stored: string) {
  if (!stored.startsWith(PREFIX)) return null;
  const [N, r, p, salt, hash] = stored.slice(PREFIX.length).split("$");
  const cost = { N: Number(N), r: Number(r), p: Number(p) };
  if (![cost.N, cost.r, cost.p].every((n) => Number.isInteger(n) && n > 0) || !salt || !hash) return null;
  // Refuse absurd costs from a tampered record instead of using all the function's memory.
  if (cost.N > 2 ** 20 || cost.r > 32 || cost.p > 16) return null;
  return { cost, salt: Buffer.from(salt, "base64url"), hash: Buffer.from(hash, "base64url") };
}

/** Constant-time check. A missing or unreadable hash is simply "wrong". */
export async function verifyPassword(password: string, stored: string | undefined | null): Promise<boolean> {
  const parsed = stored ? parse(stored) : null;
  if (!parsed || parsed.hash.length !== KEY_LENGTH) {
    // Spend the same time as a real check, so unknown accounts can't be told apart by timing.
    await scrypt(password, randomBytes(16), COST);
    return false;
  }
  const key = await scrypt(password, parsed.salt, parsed.cost);
  return timingSafeEqual(key, parsed.hash);
}

export function needsRehash(stored: string): boolean {
  const parsed = parse(stored);
  return !parsed || parsed.cost.N < COST.N || parsed.cost.r !== COST.r || parsed.cost.p < COST.p;
}

/**
 * Checks the Have I Been Pwned k-anonymity range API: only the first 5 hex characters of the SHA-1 hash
 * leave the server. Fails open on network errors or timeouts so an upstream outage never blocks sign-in.
 */
export async function isBreachedPassword(
  password: string,
  fetchImpl?: typeof fetch
): Promise<boolean> {
  // Skip live external HTTP calls during automated test suites unless a mock fetch is passed.
  if (process.env.NODE_ENV === "test" && !fetchImpl) return false;
  const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const doFetch = fetchImpl ?? fetch;
  try {
    const res = await doFetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return false;
    const text = await res.text();
    for (const line of text.split(/\r?\n/)) {
      const [hashSuffix, countStr] = line.split(":");
      if (hashSuffix?.trim().toUpperCase() === suffix && Number(countStr) > 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}
