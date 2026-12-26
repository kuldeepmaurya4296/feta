// Shared helpers for the k6 load tests (docs/backend/09-testing.md §6). Run against Preview with the
// load-test database, never Production:  k6 run -e BASE=https://<preview> -e PASSWORD=... tests/load/browse.js
import http from "k6/http";
import { check, fail } from "k6";

export const BASE = (__ENV.BASE || "http://localhost:3200").replace(/\/+$/, "");
/** The site's own address, sent as Origin on writes (the API refuses writes from other sites). */
export const ORIGIN = (__ENV.ORIGIN || BASE).replace(/\/+$/, "");
export const PASSWORD = __ENV.PASSWORD || "feta@123";
export const list = (name, fallback) => (__ENV[name] || fallback).split(",").map((s) => s.trim()).filter(Boolean);

/**
 * Student logins: LOAD_STUDENTS=300 uses the accounts `npm run db:seed -- --load-students=300` made
 * (load-0001@load.test …); otherwise the STUDENTS comma list. Sign-in allows 10 tries per login per
 * 15 minutes from one address, so give every VU its own student.
 */
export function students(fallback) {
  const n = Number(__ENV.LOAD_STUDENTS || 0);
  if (n > 0) return Array.from({ length: n }, (_, i) => `load-${String(i + 1).padStart(4, "0")}@load.test`);
  return list("STUDENTS", fallback);
}

/** Signs in through Auth.js (CSRF token, then the password provider) and returns the session cookie header. */
export function signIn(identifier, password = PASSWORD) {
  const jar = http.cookieJar();
  jar.clear(BASE);
  const csrf = http.get(`${BASE}/api/auth/csrf`, { tags: { name: "auth csrf" } });
  const token = csrf.json("csrfToken");
  if (!token) fail(`no CSRF token (${csrf.status})`);
  const res = http.post(
    `${BASE}/api/auth/callback/password`,
    { identifier, password, csrfToken: token, callbackUrl: `${BASE}/`, json: "true" },
    { redirects: 0, headers: { origin: ORIGIN }, tags: { name: "auth sign-in" } }
  );
  const cookies = jar.cookiesForURL(`${BASE}/`);
  const name = Object.keys(cookies).find((k) => k.endsWith("authjs.session-token"));
  if (!name) fail(`sign-in failed for ${identifier} (${res.status})`);
  return `${name}=${cookies[name][0]}`;
}

export const json = (cookie) => ({ headers: { cookie, origin: ORIGIN, "content-type": "application/json", accept: "application/json" } });

/** A persisted GraphQL query by hash (the server refuses query text on Preview and Production). */
export function gql(cookie, hash, variables, name) {
  const res = http.post(`${BASE}/api/graphql`, JSON.stringify({ variables: variables || {}, extensions: { persistedQuery: { version: 1, sha256Hash: hash } } }), {
    ...json(cookie),
    tags: { kind: "read", name: `graphql ${name}` },
  });
  check(res, { [`graphql ${name} ok`]: (r) => r.status === 200 && !r.json("errors") });
  return res;
}

/** The hash of a persisted query, read from the app's own list so a changed query never leaves a stale hash here. */
const DOCS = open("../../src/lib/graphql/documents.ts");
export function hashOf(name) {
  const m = new RegExp(`export const ${name}: PersistedDocument = \\{[\\s\\S]*?hash: "([a-f0-9]{64})"`).exec(DOCS);
  if (!m) throw new Error(`no persisted query ${name}`);
  return m[1];
}

/** Today in India and a date `days` back, as YYYY-MM-DD. */
export function indiaDay(days = 0) {
  return new Date(Date.now() + 5.5 * 3600_000 - days * 86400_000).toISOString().slice(0, 10);
}

export const ok = (res, label) => check(res, { [`${label} ${res.status}`]: (r) => r.status >= 200 && r.status < 300 });
