# 02 · Backend architecture

## 1. Goals

| Goal | Target |
|------|--------|
| Fast | The budgets in [08 §1](08-performance-cost.md#1-budgets): p95 under 150 ms for cached public reads, 400 ms for signed-in reads, 500 ms for writes, 800 ms for a cold start (measured at the Vercel function, India region). |
| Cheap | Starts on Vercel Pro + Atlas Free + R2 + Gmail SMTP (about $20–25 a month), and grows to Atlas Flex/M10 for a few thousand students without dedicated servers ([08-performance-cost](08-performance-cost.md)). |
| Serverless | Every endpoint is a Next.js Route Handler, which Vercel deploys as a Node.js function. No always-on server, no Docker. |
| Secure | OWASP ASVS 5.0 Level 2, security tests on every push, and an independent penetration test before launch ([11-vapt](11-vapt.md)). |
| Same behaviour as today | The rules in `src/lib/learningRules.ts`, `src/data/lookup.ts`, `src/lib/permissions.ts` and the zod schemas in `src/lib/schemas/` are reused on the server, not rewritten. |
| Pages don't change | Pages already call `src/services/*`. Only the inside of each service changes, from the browser store to `fetch`. |

## 2. Stack

| Layer | Choice | Why this and not the alternative |
|-------|--------|----------------------------------|
| Runtime | Next.js 16 Route Handlers on the **Node.js runtime** with Vercel Fluid compute | The Edge runtime is deprecated in Next 16, and the MongoDB driver needs Node. Fluid compute lets one instance serve many requests at once, so fewer cold starts and lower cost. |
| Database | MongoDB Atlas with the **native `mongodb` driver** | The data is already document-shaped. The native driver is smaller and starts faster than Mongoose. zod already validates input, so Mongoose schemas would duplicate work. |
| Validation | **zod 4** (already installed, `src/lib/schemas/`) | One schema for the form, the REST body and the GraphQL input. |
| Auth | **NextAuth (Auth.js v5)** with JWT sessions and no database adapter (decision A) | Already set up in `.env`, self-hosted, no per-user fee. Password and OTP sign-in are Credentials providers, which need JWT sessions; that also means reading a session costs no database call, which matters on Atlas Free's 100 ops/s. Our own code owns the `users` collection, so Google linking rules (decision B) stay under our control. v5 is published under the npm `beta` tag: pin the exact version. |
| REST | Route Handlers in `src/app/api/v1/**/route.ts` | Simple, cacheable at the CDN, easy to test, right for writes, uploads, webhooks and cron. |
| GraphQL | **GraphQL Yoga** + **Pothos** (code-first, typed) + **DataLoader**, one endpoint `src/app/api/graphql/route.ts` | Yoga runs on the standard `Request`/`Response` API that Route Handlers use. Pothos gives types without code generation. Used only for read-heavy screens (section 3). |
| Files | **Cloudflare R2**, presigned URLs signed with **`aws4fetch`** | R2 has no egress fees. `aws4fetch` is a few KB, versus megabytes for the AWS SDK, which keeps cold starts short. |
| Payments | **Razorpay REST API via `fetch`** + `node:crypto` HMAC | No SDK needed for create order, fetch payment, refund and signature checks. Smaller bundle. |
| Email | **Nodemailer** over Gmail SMTP for now (decision F) | Variables already in `.env`. The same code works with a transactional provider later; only the `SMTP_*` values change. |
| WhatsApp / SMS | Meta WhatsApp Cloud API and MSG91 via `fetch` | No SDKs. Only called when their keys are set. |
| Background work | `after()` for best-effort work + a **MongoDB outbox** drained by **Vercel Cron** | No extra queue service to pay for. Emails, receipts and reminders are written to the outbox in the same request and retried by cron if sending fails. |
| Caching | `use cache` + `cacheTag` for public data, `Cache-Control: s-maxage` on public GETs, DataLoader per request | Free on Vercel. See [08-performance-cost](08-performance-cost.md). |

## 3. When REST, when GraphQL

**Rule:** REST for anything that changes data or touches money, files or sign-in. GraphQL only for screens that read from many collections at once, where one REST call per collection would mean 4–8 round trips.

| Use REST | Use GraphQL |
|----------|-------------|
| Sign-in, OTP, sessions | Student home (enrolments, today's plan, next live class, notices, fee due, progress) |
| Registration, checkout, payments, refunds, Razorpay webhook | Course roadmap (modules, lessons, unlock state, quiz state, practical state) |
| Uploads (presigned URLs) | Admin dashboard (counts, dues, attendance trend, review queue, alerts) |
| Quiz submit, practical submit/review, attendance marking | Student 360 (profile, enrolments, fees, attendance, quizzes, practicals, certificates) |
| All create / update / delete actions | Batch workspace (students, attendance grid, live sessions, notices) |
| Public catalogue, website content, certificate verify (cacheable at the CDN) | Reports (aggregations by month, course, batch) |
| Cron jobs, health check | Trainer home (own batches, review queue, today's classes) |

GraphQL is **read-only** (queries, no mutations) in this plan. That keeps all permission and money logic in one place (REST + server services), and lets GraphQL responses be cached per user safely.

## 4. Request flow

```text
Browser page
   │  useServices() → src/services/<area>.ts   (same function names as today)
   │
   ├─ REST:    fetch("/api/v1/...")  ──►  route.ts ─► handler() wrapper ─► src/server/services/<area>.ts ─► repos ─► MongoDB
   │                                                   (auth, permission, zod, rate limit, timing)
   └─ GraphQL: fetch("/api/graphql") ──►  Yoga ─► resolvers ─► DataLoaders ─► repos ─► MongoDB
                                                    (same auth + permission checks per field)

Side effects: after(() => activity log)  ·  outbox insert (emails, receipts) → cron /api/cron/outbox
```

## 5. Folder layout

```text
src/
├── app/
│   └── api/
│       ├── auth/[...nextauth]/route.ts   NextAuth handlers: sign-in, Google callback, session, sign-out
│       ├── v1/                     REST endpoints (see 04-rest-api.md)
│       │   ├── auth/…              OTP request, password reset/change, me
│       │   ├── courses/route.ts …
│       ├── graphql/route.ts        GraphQL Yoga endpoint
│       ├── webhooks/razorpay/route.ts
│       ├── cron/<job>/route.ts     Vercel Cron targets
│       └── health/route.ts
├── server/                         server-only code (every file starts with `import "server-only"`)
│   ├── env.ts                      zod-validated environment
│   ├── db/
│   │   ├── client.ts               MongoClient singleton + attachDatabasePool
│   │   ├── collections.ts          typed collection getters
│   │   ├── indexes.ts              createIndexes for every collection
│   │   ├── counters.ts             roll / receipt / certificate numbers
│   │   └── seed.ts                 builds data from src/data/*
│   ├── http/
│   │   ├── handler.ts              route wrapper (auth, permission, zod, errors, timing)
│   │   ├── errors.ts               AppError → HTTP status
│   │   ├── rate-limit.ts           MongoDB fixed-window limiter
│   │   └── cache.ts                Cache-Control helpers
│   ├── auth/                       auth.ts (NextAuth config + jwt/session callbacks), password.ts (scrypt), otp.ts, google.ts (link or create pending user)
│   ├── rbac.ts                     can(), assertOwnStudent(), trainer batch scope
│   ├── repos/                      one file per collection: queries with projections
│   ├── services/                   business logic per area (mirrors src/services names)
│   ├── graphql/
│   │   ├── builder.ts              Pothos builder
│   │   ├── types/                  object types per area
│   │   ├── loaders.ts              DataLoaders (per request)
│   │   └── schema.ts
│   ├── integrations/               razorpay.ts, r2.ts, mail.ts, whatsapp.ts, sms.ts
│   └── jobs/                       outbox drain, reminders, daily stats
├── services/                       client services (switch from store to fetch, area by area)
│   └── http.ts                     fetch wrapper that returns Result<T>
└── lib/                            shared by client and server: schemas, rules, permissions, result
```

`src/lib/*` must stay free of server-only imports so the browser can keep using it.

## 6. The handler wrapper

Every REST route uses one wrapper so auth, validation, errors and timing are identical everywhere. Sketch:

```ts
// src/server/http/handler.ts (sketch)
import "server-only";
export function handler<I, O>(opts: {
  access: "public" | "signed_in" | "student" | Permission;
  input?: ZodType<I>;              // body for POST/PATCH, query for GET
  rateLimit?: { key: string; limit: number; windowSec: number };
  cache?: "public-1m" | "private" | "no-store";
  run: (ctx: { input: I; user: SessionUser | null; req: NextRequest; params: Record<string, string> }) => Promise<Result<O>>;
}) {
  return async (req: NextRequest, { params }: { params: Promise<Record<string, string>> }) => {
    const t0 = performance.now();
    // 0. read request headers (client IP via ipAddress(), Origin check for non-GET) — this also keeps every
    //    route dynamic, so no handler is prerendered at build and builds never touch the database
    // 1. session from the JWT cookie via auth() (no DB hit)  2. access check via src/lib/permissions.ts
    // 3. rate limit  4. parse + strict zod (unknown keys → 400)  5. run  6. map Result → JSON + status
    // 7. Server-Timing + x-request-id headers  8. auth and permission failures → authEvents
  };
}
```

Response shape is the existing `Result<T>` from `src/lib/result.ts`:

```json
{ "ok": true, "data": { … } }
{ "ok": false, "error": { "code": "invalid", "message": "Enter a 10-digit mobile number", "field": "phone" } }
```

| `error.code` | HTTP |
|--------------|------|
| `invalid` | 400 |
| `unauthenticated` | 401 |
| `forbidden` | 403 |
| `not_found` | 404 |
| `conflict` | 409 |
| `rate_limited` | 429 (with `Retry-After`) |
| `profile_incomplete` | 403 (new Google user who hasn't completed the profile) |
| `second_step_required` | 403 (admin who hasn't entered the email code yet, decision H) |
| `too_large` | 413 |
| `unavailable` | 503 |
| `unknown` | 500 (message is generic; details go to logs only) |

The client wrapper `src/services/http.ts` turns any response back into `Result<T>`, so `useAction` and `useServiceData` keep working unchanged.

## 7. Database client on serverless

```ts
// src/server/db/client.ts (sketch)
import "server-only";
import { MongoClient } from "mongodb";
import { attachDatabasePool } from "@vercel/functions";

const g = globalThis as { _mongo?: MongoClient };
export const mongo = g._mongo ??= new MongoClient(env.MONGODB_URI, {
  maxPoolSize: env.MONGODB_MAX_POOL_SIZE,   // 5 on Atlas Free (500-connection cap), 10 on Flex/M10
  minPoolSize: 0,
  maxIdleTimeMS: 5_000,
  serverSelectionTimeoutMS: 5_000,
  appName: "feta-lms",
});
attachDatabasePool(mongo);                    // releases idle connections before Vercel suspends the instance
export const db = () => mongo.db(env.MONGODB_DB_NAME);
```

- One client per function instance, reused across requests (Fluid compute shares the instance).
- Never call `client.close()` in a handler.
- Vercel function region = Atlas region (see [10-deployment](10-deployment.md)).

## 8. Conventions

- **Versioning:** REST lives under `/api/v1`. Breaking changes go to `/api/v2`; the web app and any future mobile app move when ready.
- **Ids:** `_id` is always a **string**, as in `src/data/types.ts` today. Seed documents keep their ids (`stu_01`); new documents get `new ObjectId().toHexString()`. One id type everywhere means no `ObjectId`-vs-string lookup bugs between seeded and new records. Human numbers (roll, receipt, refund, certificate) come from the `counters` collection inside the same transaction as the record. Certificate **verify codes** are random (10+ characters from `crypto.randomBytes`), never sequential, so certificates can't be enumerated.
- **Money:** whole rupees (`int`). Paise only inside `integrations/razorpay.ts`.
- **Dates:** stored as UTC `Date`; date-only fields (attendance day, holiday) as `YYYY-MM-DD` strings in `Asia/Kolkata`.
- **Pagination:** `?limit=20&cursor=<opaque>` (keyset on `_id` or a sort field), returned as `{ items, nextCursor, total? }`. `total` only when cheap (`countDocuments` with an index) or asked for.
- **Idempotency:** payment, registration and refund POSTs accept an `Idempotency-Key` header, stored for 24 h (TTL index), so double clicks and retries never charge twice.
- **Transactions:** only where several documents must change together; the full list is in [03 §4](03-database.md#4-data-rules). Inside a transaction, limits are enforced with conditional updates (seat count, coupon uses, refundable amount, quiz attempts), so two parallel requests can't both pass a check.
- **Projections everywhere:** repos return only the fields a caller needs. Lesson bodies, quiz answers and ID proof URLs are never in list queries.
- **Normalised identifiers:** emails lowercased and trimmed; phones stored as 10 digits (the format `indianPhone` already enforces). Every lookup and unique index uses the normalised value, including Google sign-in.
- **Strict input:** every zod object schema used by the server is `.strict()`, so extra fields (`role`, `status`, `rollNo`, `netFee`) are refused instead of saved. Search text is escaped before it is used in a regex.
- **Client IP:** from `ipAddress(request)` in `@vercel/functions`, never from the raw `X-Forwarded-For` header, so rate limits can't be bypassed.
- **Cache Components is on** (`next.config.ts`): Route Handlers must not export `dynamic`, `revalidate` or `runtime` (Next 16 refuses them). Cached data lives in `use cache` helpers with `cacheTag`/`cacheLife`; `maxDuration` is still allowed.
- **No business logic in route files:** route = wrapper + call to `src/server/services/*`. That keeps REST and GraphQL on the same rules and makes services unit-testable.
