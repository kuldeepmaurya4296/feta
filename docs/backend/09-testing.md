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
| Security | `tests/security/` (abuse cases by OWASP API Top 10), Semgrep, gitleaks, `npm audit` + OSV-Scanner, ZAP baseline per PR and full scan nightly, then an independent penetration test before launch | Push / PR / nightly / M9 | The full plan, tools and launch gate are in [11-vapt](11-vapt.md) |
| Concurrency | Vitest firing parallel requests at the same record | Every push | Last seat, last coupon use, double refund, double quiz submit, webhook + verify together: exactly one wins |
| Parity | Same scenario through today's browser rule and the new server service | Every push until M10 | The server behaves exactly like the rules in `src/lib/learningRules.ts` and `src/data/lookup.ts` that pages use today |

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

| Script | Simulates | Pass condition |
|--------|-----------|----------------|
| `browse.js` | 200 visitors/min on home, catalogue, course pages | p95 < 150 ms, CDN hit rate > 90% |
| `student-day.js` | 300 concurrent students: sign in, home (GraphQL), lesson, progress saves every 30 s, quiz | p95 reads < 400 ms, writes < 500 ms, error rate < 0.5%, Atlas peak < 70 ops/s while on Free |
| `admin-day.js` | 10 staff: dashboard, student lists, attendance marking, fee collection | p95 < 400 ms |
| `payment-spike.js` | 50 order + verify in 1 minute (admission day) | No duplicate payments, p95 < 900 ms |
| `live-class.js` | 150 students joining one live class within 2 minutes | Join p95 < 300 ms |

Run against Preview with a separate load-test database (`feta_lms_load`) seeded at load-test volume, never against Production. The preview database sits on an Atlas Free cluster with the same limits as Production, so each run also records peak ops/s and connections from the Atlas metrics and checks them against the [upgrade triggers](08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers). Record results in the PR; track p95 per route over time in Vercel Observability.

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
