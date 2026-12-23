# 09 · Testing

## 1. Layers

| Layer | Tool | Runs | What it proves |
|-------|------|------|----------------|
| Unit | **Vitest** (move today's 15 `node --test` tests over; same assertions) | Every push, < 30 s | Rules (`learningRules`, `lookup`, `permissions`), schemas, pricing, GST, counters, template rendering |
| Integration (API) | Vitest + **`mongodb-memory-server`** (`MongoMemoryReplSet`, so transactions work) | Every push, < 3 min | Each route handler end to end: auth → validation → service → real MongoDB → response, with fake integrations |
| Permission matrix | Vitest, generated from the route list | Every push | Every endpoint × every role (public, student, other student, trainer, other trainer, front desk, admin) returns the expected status |
| Contract | OpenAPI from zod; GraphQL schema snapshot; persisted-operations manifest | Every push | No accidental breaking change; every route has a schema; every client query is in the manifest |
| End to end | **Playwright** (already in `e2e/`, 14 tests) | Every pull request against the Vercel Preview URL | Real browser + real API + preview DB + Razorpay test mode + preview R2 bucket |
| Performance | **k6** (load) and `autocannon` (quick local checks) | Nightly on Preview, and on PRs labelled `perf` | Budgets in [08](08-performance-cost.md#1-budgets) hold at expected load |
| Security | Integration tests + OWASP ZAP baseline scan (optional, weekly) | Push / weekly | Rate limits, IDOR, CSRF, webhook signatures, headers |

## 2. Folder layout

```text
tests/
├── unit/                      rules, schemas, utils (moved from src/lib/__tests__)
├── integration/
│   ├── setup.ts               starts MongoMemoryReplSet, seeds from src/data, creates indexes
│   ├── helpers.ts             call(route, { as: "student" | "admin" | …, body }) → Response
│   ├── auth.test.ts
│   ├── registrations.test.ts
│   ├── payments.test.ts
│   ├── learning.test.ts
│   ├── classroom.test.ts
│   ├── catalogue.test.ts
│   ├── uploads.test.ts
│   ├── graphql.test.ts
│   └── cron.test.ts
├── permissions/matrix.test.ts
├── fakes/                     razorpay.ts, r2.ts, mail.ts, whatsapp.ts, sms.ts
└── load/                      k6 scripts: browse.js, student-day.js, admin-day.js, payment-spike.js
e2e/                           Playwright (exists)
```

Route handlers are called directly (`await POST(new NextRequest(url, init), { params })`), no server needed, so integration tests are fast and run anywhere.

## 3. What every endpoint must have (definition of done)

- [ ] zod schema for body/query/params; OpenAPI entry generated.
- [ ] Happy-path integration test (status, response shape, DB state after).
- [ ] Validation test (bad input → `400 invalid` with the right `field`).
- [ ] Permission rows in the matrix (allowed roles 2xx, others 401/403; student can't touch another student's data; trainer can't touch another batch).
- [ ] Business-rule tests for its rules (e.g. refund > paid → 409; quiz after last attempt → 403; module locked → 403).
- [ ] Idempotency test for money endpoints (same key twice → one payment).
- [ ] Query uses an index (`explain()` check in the test for list endpoints).
- [ ] Response time recorded in the test output; no N+1 (DataLoader call count assertion for GraphQL fields).
- [ ] Client service function switched to the API and its page still passes the Playwright test.

## 4. Key scenarios to cover

| Area | Scenarios |
|------|-----------|
| Auth | Password by email/phone/roll; wrong password lockout; OTP request limits (60 s, daily cap); OTP expiry and 5-try void; reset password; Google: unverified email refused, existing student and staff linked by verified email, new Google user becomes `pending_profile` and gets 403 `profile_incomplete` elsewhere, completes the profile (used phone → 409) and becomes active with a roll number, staff never created by Google; disabled account can't sign in and its token stops working within 5 minutes (at once on admin and money routes); staff session expiry after 1 day |
| Registration | Duplicate phone/email → 409; full batch → 409; online course needs full fee; centre admission by front desk; consent required; ID proof key saved |
| Payments | Server prices with coupon; tampered amount ignored; verify signature good/bad; webhook before verify and after verify (one payment only); failed payment; reconcile cron settles a lost webhook; coupon usage limit under two parallel payments (transaction); refund limits; centre payment > due → 400 |
| Learning | Lesson content blocked when module locked; quiz never returns answers; time limit enforced from `startedAt`; attempts limit; review only after pass/last attempt; module unlocks after pass; practical submit/resubmit/late flag; certificate claim only when eligible |
| Classroom | Attendance only on class days and for enrolled students; mark all present (bulk); live join/leave → finalize ≥ live present % → present; trainer limited to own batch |
| Files | Presign refuses wrong type/size/purpose; complete fails if object missing; download denied to other students |
| GraphQL | Persisted-only in production mode; depth/cost limits; field scopes return null + error for missing permission; DataLoader batches |
| Cron | Wrong/missing secret → 401; running twice changes nothing |
| Privacy | Export contains all owned collections; deletion removes personal data and R2 objects, keeps anonymised fee records |

## 5. Fakes and test data

- **Razorpay fake:** records created orders/refunds; signs payloads with a test secret so verify and webhook code paths run for real.
- **R2 fake:** presign returns a local URL; an in-memory map stands in for objects; `HEAD` checks work.
- **Mail/WhatsApp/SMS fakes:** capture messages for assertions (`expect(outbox).toContainEqual(…)`). The Gmail cap is tested by setting `EMAIL_DAILY_LIMIT` low.
- **Google fake:** call the NextAuth `signIn` and `jwt` callbacks directly with a fake Google profile (verified and unverified email); no network calls to Google.
- **Clock:** inject `now()` so due dates, OTP expiry and cron windows are testable.
- **Seed:** the same `src/data/*` seed the browser uses, plus a generator for load tests (2,000 students, 10 batches, 90 days of attendance, 6,000 payments).

## 6. Performance and load tests

| Script | Simulates | Pass condition |
|--------|-----------|----------------|
| `browse.js` | 200 visitors/min on home, catalogue, course pages | p95 < 150 ms, CDN hit rate > 90% |
| `student-day.js` | 300 concurrent students: sign in, home (GraphQL), lesson, progress saves every 30 s, quiz | p95 reads < 400 ms, writes < 500 ms, error rate < 0.5%, Atlas peak < 70 ops/s while on Free |
| `admin-day.js` | 10 staff: dashboard, student lists, attendance marking, fee collection | p95 < 400 ms |
| `payment-spike.js` | 50 order + verify in 1 minute (admission day) | No duplicate payments, p95 < 900 ms |
| `live-class.js` | 150 students joining one live class within 2 minutes | Join p95 < 300 ms |

Run against Preview with the preview database seeded at load-test volume, never against Production. The preview database sits on an Atlas Free cluster with the same limits as Production, so each run also records peak ops/s and connections from the Atlas metrics and checks them against the [upgrade triggers](08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers). Record results in the PR; track p95 per route over time in Vercel Observability.

## 7. CI (GitHub Actions)

```text
on: pull_request, push to main
jobs:
  checks:       npm ci → lint → typecheck → unit → integration (MongoMemoryReplSet) → permission matrix → contract checks → build → bundle-size check
  e2e:          waits for the Vercel Preview deployment → seeds preview DB → npm run test:e2e with E2E_BASE_URL
  perf (label): k6 against Preview, uploads summary
  nightly:      k6 full suite + ZAP baseline + npm audit
```

Merge to `main` only when `checks` and `e2e` pass. `main` deploys to Production automatically.
