# 09 · Testing

## 1. Layers

| Layer | Tool | Runs | What it proves |
|-------|------|------|----------------|
| Unit | **Vitest** (`npm test`; the old `node --test` tests moved to `tests/unit/` in M0, same assertions) | Every push, < 30 s | Rules (`learningRules`, `lookup`, `permissions`), schemas, pricing, GST, counters, template rendering |
| Integration (API) | Vitest + **`mongodb-memory-server`** (`MongoMemoryReplSet`, so transactions work) | Every push, < 3 min | Each route handler end to end: auth → validation → service → real MongoDB → response, with fake integrations |
| Permission matrix | Vitest, generated from the route list | Every push | Every endpoint × every role (public, student, other student, trainer, other trainer, front desk, admin) returns the expected status |
| Contract | OpenAPI from zod; GraphQL schema snapshot; persisted-operations manifest | Every push | No accidental breaking change; every route has a schema; every client query is in the manifest |
| End to end | **Playwright** (already in `e2e/`, 14 tests) | Every pull request against the Vercel Preview URL | Real browser + real API + preview DB + Razorpay test mode + preview R2 bucket |
| Performance | **k6** (load) and `autocannon` (quick local checks) | Nightly on Preview, and on PRs labelled `perf` | Budgets in [08](08-performance-cost.md#1-budgets) hold at expected load |
| Security | `tests/security/` (abuse cases by OWASP API Top 10), Semgrep, gitleaks, `npm audit` + OSV-Scanner, ZAP baseline per PR and full scan nightly, then an independent penetration test before launch | Push / PR / nightly / M9 | The full plan, tools and launch gate are in [11-vapt](11-vapt.md) |
| Concurrency | Vitest firing parallel requests at the same record | Every push | Last seat, last coupon use, double refund, double quiz submit, webhook + verify together: exactly one wins |
| Parity | Same scenario through today's browser rule and the new server service | Every push until M10 | The server behaves exactly like the rules in `src/lib/learningRules.ts` and `src/data/lookup.ts` that pages use today |

## 2. Folder layout

```text
tests/
├── unit/                      rules, schemas, utils, password, env, counters, client wrapper (built in M0)
├── integration/
│   ├── global-setup.ts        starts one MongoMemoryReplSet for the run (built in M0)
│   ├── db.ts                  setupTestDatabase(name): own database per file, test-only secrets (built in M0)
│   ├── database.test.ts       indexes, seed, counters under 50 parallel calls, transactions (built in M0)
│   ├── handler.test.ts        origin, access, second step, strict input, body limit, rate limits, errors (built in M0)
│   ├── health.test.ts         /api/health up and not configured (built in M0)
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
├── security/                  abuse cases grouped by OWASP API Top 10 (11-vapt.md §3)
├── concurrency/               parallel-request races
├── parity/                    browser rule vs server service, same inputs → same outputs
├── permissions/matrix.test.ts
├── fakes/                     razorpay.ts, r2.ts, mail.ts, whatsapp.ts, sms.ts
└── load/                      k6 scripts: browse.js, student-day.js, admin-day.js, payment-spike.js, live-class.js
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
- [ ] Security rows for it in `tests/security/` (BOLA, mass assignment, rate limit where it has one).
- [ ] Race test if it changes a limited thing (seats, coupon uses, refunds, attempts, counters).
- [ ] Activity log or `authEvents` entry checked for money, personal-data and account actions.
- [ ] Client service function switched to the API and its page still passes the Playwright test.
- [ ] Reviewed by a second person with the checklist in [§8](#8-quality-gates-no-known-bugs-at-launch) before merge.

## 4. Key scenarios to cover

| Area | Scenarios |
|------|-----------|
| Auth | Password by email/phone/roll; wrong password lockout; OTP request limits (60 s, daily cap); OTP expiry and 5-try void; reset password; Google: unverified email refused, existing student and staff linked by verified email, new Google user becomes `pending_profile` and gets 403 `profile_incomplete` elsewhere, completes the profile (used phone → 409) and becomes active with a roll number, staff never created by Google; disabled account can't sign in and its token stops working within 5 minutes (at once on admin and money routes); staff session expiry after 1 day; admin second step: every admin route refused with `second_step_required` until the email code is entered, wrong code 5 times voids it, Google sign-in also needs it, front desk and trainers don't |
| Registration | Missing, wrong, expired, reused or other-contact registration code → 400 (decision G); centre registration needs no code; email required online; duplicate phone/email → 409 (also with different case or spaces); full batch → 409; last seat raced by two requests → one 409; online course needs full fee; centre admission by front desk; consent required; ID proof saved as an upload id; post-registration sign-in token works once and expires after 60 s |
| Payments | Server prices with coupon; tampered amount ignored; verify signature good/bad; webhook before verify and after verify (one payment only); failed payment; reconcile cron settles a lost webhook; coupon usage limit under two parallel payments (transaction); refund limits; centre payment > due → 400 |
| Learning | Lesson content blocked when module locked; quiz never returns answers; start creates one open attempt (a second start returns the same one); submit after `deadlineAt` + grace scored as saved; two parallel submits count once; attempts limit; review only after pass/last attempt; module unlocks after pass; practical submit/resubmit/late flag; certificate claim only when eligible |
| Classroom | Attendance only on class days and for enrolled students; mark all present (bulk); live join/leave → finalize ≥ live present % → present; trainer limited to own batch |
| Files | Presign refuses wrong type/size/purpose and SVG/HTML; complete fails if the object is missing or its first bytes don't match the type; a larger file than declared is refused by R2; download denied to other students (404); pending uploads removed by cleanup |
| GraphQL | Persisted-only in production mode; depth/cost limits; field scopes return null + error for missing permission; DataLoader batches |
| Cron | Wrong/missing secret → 401; running twice changes nothing; two runs at once → the second exits (lease); outbox never sends a message twice when the `after()` attempt and the cron overlap |
| Privacy | Export contains all owned collections; deletion removes personal data and R2 objects, keeps anonymised fee records |

## 5. Fakes and test data

- **Razorpay fake:** records created orders/refunds; signs payloads with a test secret so verify and webhook code paths run for real.
- **R2 fake:** presign returns a local URL; an in-memory map stands in for objects; `HEAD` checks work.
- **Mail/WhatsApp/SMS fakes:** capture messages for assertions (`expect(outbox).toContainEqual(…)`). The Gmail cap is tested by setting `EMAIL_DAILY_LIMIT` low.
- **Google fake:** call the NextAuth `signIn` and `jwt` callbacks directly with a fake Google profile (verified and unverified email); no network calls to Google.
- **Clock:** inject `now()` so due dates, OTP expiry and cron windows are testable.
- **Seed:** the same `src/data/*` seed the browser uses, plus a generator for load tests (2,000 students, 10 batches, 90 days of attendance, 6,000 payments).

## 6. Performance and load tests

The k6 scripts are in `tests/load/` (built in M8). They sign in through Auth.js like a browser, use the app's persisted GraphQL queries (hashes read from `src/lib/graphql/documents.ts`, so they never go stale) and fail when a threshold is crossed.

| Script | Simulates | Pass condition |
|--------|-----------|----------------|
| `browse.js` | 200 visitors/min on the home page, catalogue and course pages | Cached API p95 < 150 ms, pages p95 < 400 ms, errors < 0.5% (CDN hit rate from Vercel's dashboard) |
| `student-day.js` | Up to 300 students: Me, MyCourse, a lesson, two progress saves, the quiz page, MyFees, with think time | Reads p95 < 400 ms, writes p95 < 500 ms, errors < 0.5%, Atlas peak < 70 ops/s while on Free |
| `admin-day.js` | 10 front desk and trainer logins: dashboard, batch, Student 360, live classes, a report (reads; admins need the email code, so they aren't scripted) | p95 < 400 ms |
| `payment-spike.js` | 50 students open an order and verify it at the same moment, each verify sent twice (needs `RAZORPAY_FAKE=true`, never Production) | `double_fee_entries` = 0, payment p95 < 900 ms |
| `live-class.js` | Every student of a batch joins a class within 2 minutes, drops out once and rejoins (`setup()` has a trainer schedule a class open now; `teardown()` deletes it) | Join and leave p95 < 300 ms |

**Running them**
1. Seed a load-test database (never Production): `npm run db:seed -- --db=feta_lms_load --load-students=300`. This adds `load-0001@load.test` … with the demo password, copies of the live-batch student with nothing paid. It refuses the production database name.
2. `k6 run -e BASE=https://<preview-url> -e LOAD_STUDENTS=300 -e VUS=300 tests/load/student-day.js`. Other settings: `STUDENTS`, `STAFF` (comma lists), `RATE`, `DURATION`, `COURSE_ID`, `BATCH_ID`, `TRAINER`, `PASSWORD`, `JOIN_WINDOW_SEC`.
3. Sign-in allows 10 tries per login per 15 minutes from one address. Give every VU its own student, and wait 15 minutes before re-running with the same logins from the same machine.

Run against Preview with the separate load-test database, never against Production. The preview database sits on an Atlas Free cluster with the same limits as Production, so each run also records peak ops/s and connections from the Atlas metrics and checks them against the [upgrade triggers](08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers). Record results in the PR; track p95 per route over time in Vercel Observability.

**Local run, 26 Dec 2026** (production build on a laptop, in-memory MongoDB, so these show the scripts work and where the app slows down, not Vercel latency)

| Script | Load | Result |
|--------|------|--------|
| `browse.js` | 120 visitors/min, 30 s | API p95 6 ms, pages p95 6 ms, 0 errors |
| `student-day.js` | 50 students, 1 min | Reads p95 18 ms, writes p95 29 ms, 0 errors (1,534 checks) |
| `admin-day.js` | 10 staff sessions, 40 s | p95 52 ms, 0 errors |
| `payment-spike.js` | 50 students at once | Before the fix: verify p95 **2.45 s** (at 25 at once, 384 transaction aborts for 25 payments). After: verify p95 **0.66 s**, 0 aborts, 0 double entries |
| `live-class.js` | 60 students, 2 joins each | Join/leave p95 25 ms, 0 errors |

**What the payment spike found:** every payment takes the next receipt number from one counter document inside its transaction. When many arrive together, MongoDB aborts all but one, the driver backs off and retries, and the wait grows with each extra payment. Transactions that take a number now wait in one line inside each server process (`withTransaction(…, { inLine: "numbers" })`, [`src/server/db/client.ts`](../../src/server/db/client.ts)). The number stays inside the transaction, so receipts still have no gaps. On Vercel, one instance takes many requests at once (Fluid compute), so most of a rush lands in one line. Only requests on different instances can still collide.

Sign-in itself is slow under a burst: 50 at once took about 1.7 s each locally, because the password hash (scrypt, about 32 MiB) is meant to be slow. On Vercel, instances spread this; budget it separately from the API numbers.

## 7. CI (GitHub Actions)

```text
on: pull_request, push to main
jobs:
  checks:       npm ci → lint → typecheck → unit → integration (MongoMemoryReplSet) → permission matrix → contract checks → build → bundle-size check
  security:     Semgrep → gitleaks → npm audit --omit=dev --audit-level=high → OSV-Scanner
  e2e:          waits for the Vercel Preview deployment → seeds this PR's database (feta_lms_pr_<number>) → ZAP baseline → npm run test:e2e with E2E_BASE_URL
  perf (label): k6 against Preview, uploads summary
  nightly:      k6 full suite + ZAP full API scan (all roles) + graphql-cop + Nuclei (weekly) on feta_lms_vapt
```

Merge to `main` only when `checks`, `security` and `e2e` pass. `main` deploys to Production automatically.

Each pull request's Preview uses its own database, `feta_lms_pr_<number>`, on the non-production Atlas cluster (`src/server/env.ts` derives the name from `VERCEL_GIT_PULL_REQUEST_ID` when `VERCEL_ENV=preview`), so two pull requests never break each other's tests. A small GitHub Action drops it when the pull request closes, which also keeps the 0.5 GB Free limit safe.

## 8. Quality gates (no known bugs at launch)

No plan can promise zero bugs, but these gates make sure every known bug is found and fixed before real students use the system.

### Automatic gates (CI blocks the merge)
| Gate | Rule |
|------|------|
| Coverage | `src/server/services/` and `src/lib/`: at least 90% of lines and branches for payments, refunds, auth, learning rules and certificates; at least 80% elsewhere. Measured by Vitest coverage. |
| Money maths | Property tests with **fast-check** for pricing, coupons, GST breakup, refundable amount and fee summaries: thousands of random inputs; totals never negative, never above the fee, GST parts always add up to the total. |
| Races | The concurrency suite (§1) passes. |
| Parity | Server results match today's browser rules for the same seeded scenarios. |
| Types and lint | `tsc --noEmit` and ESLint clean; no `any` in `src/server/`. |
| Security | The `security` job and `tests/security/` pass ([11-vapt](11-vapt.md)). |
| Contracts | OpenAPI and GraphQL snapshots unchanged unless the PR says why. |

### Review checklist (a second person, every pull request)
- Access: who may call this, and is it in the permission matrix? Does a trainer see only their batches? Does `/me/*` ignore ids from the body?
- Input: strict schema? Limits on text length, list size and numbers (no negative amounts)?
- Data: transaction where several records change? Conditional update where there is a limit? Indexes for the new queries?
- Output: only the fields the screen needs; no answers, hashes, keys or other students' data?
- Failure: what happens if Razorpay, R2, email or MongoDB fails half way? Is a retry safe (idempotent)?
- Logs: money and personal-data actions in `activityLog`; no phone, email, OTP or body in plain logs.

### Before launch (milestone M10)
1. **Full regression:** every Playwright flow against the release candidate on Preview (registration of all three types, quick enrol, enquiry, admission, part and full payment, failed payment, coupon, refund, quiz fail then pass with module unlock, practical submit and review, live class join and attendance, certificate issue, verify and revoke, privacy export and deletion) for each role, at desktop and phone width.
2. **Bug bash:** half a day where the developer and centre staff try to break the Preview. Every problem goes into the issue tracker with steps to reproduce.
3. **User acceptance test (UAT):** front desk, a trainer and the admin run their real daily tasks on Preview from a written script and sign it off.
4. **Bug severity gate:**

| Level | Meaning | Launch rule |
|-------|---------|-------------|
| P1 | Money wrong, data leak, can't sign in, can't register or pay | Zero open |
| P2 | A main flow broken for one role, wrong attendance, wrong certificate | Zero open |
| P3 | Workaround exists, layout problem | Allowed with an owner and a date |
| P4 | Cosmetic | Allowed |

5. **Soft launch:** one batch on the live system for one week, with the browser demo still available for training, before all admissions move to it.
6. **After launch:** Sentry (or Vercel logs) alerts on new errors; any new error becomes a ticket; a P1 is fixed the same day with a test that reproduces it.
