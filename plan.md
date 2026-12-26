# FETA LMS: remaining work and backend plan

Updated 23 Dec 2026 (plan audit and VAPT added, see section 7). Phases 1–3 (clean-up, missing screens, service layer, schemas, browser tests) are finished and removed from this plan. Every screen exists and runs on browser data; see [README.md](README.md) for how the code is organised.

What is left: a small frontend tidy-up (section 1), then the backend: REST + GraphQL APIs as serverless functions on Vercel, MongoDB Atlas, Razorpay, Cloudflare R2 and messaging (sections 2–5), then security testing (VAPT), user acceptance and launch.

**Detailed backend plan** (read in this order):

| File | Covers |
|------|--------|
| [01-env-review.md](docs/backend/01-env-review.md) | What `.env` has, what is wrong or missing, one set of values per environment |
| [02-architecture.md](docs/backend/02-architecture.md) | Stack, REST vs GraphQL rule, folder layout, handler wrapper, DB client on serverless, conventions |
| [03-database.md](docs/backend/03-database.md) | Collections, every index, TTLs, counters, transactions, growth, seed, migrations, backups |
| [04-rest-api.md](docs/backend/04-rest-api.md) | Every REST endpoint: method, path, access, cache, rate limit, and the client function it replaces |
| [05-graphql-api.md](docs/backend/05-graphql-api.md) | GraphQL for read-heavy screens: schema, DataLoaders, limits, persisted queries |
| [06-auth-security.md](docs/backend/06-auth-security.md) | Sign-in (password, OTP, Google), sessions, permissions, rate limits, web security, DPDP |
| [07-integrations-jobs.md](docs/backend/07-integrations-jobs.md) | Razorpay flow, R2 uploads/downloads, email/WhatsApp/SMS dispatcher, outbox, cron jobs |
| [08-performance-cost.md](docs/backend/08-performance-cost.md) | Speed budgets, caching layers, query rules, monthly cost and how to keep it low, monitoring |
| [09-testing.md](docs/backend/09-testing.md) | Unit, integration, permission matrix, concurrency, parity, contract, E2E and load tests; CI; quality gates for a launch with no known bugs |
| [10-deployment.md](docs/backend/10-deployment.md) | Vercel setup, `vercel.json` (regions, crons), release flow, switch-over, go-live checklist |
| [11-vapt.md](docs/backend/11-vapt.md) | Security testing and VAPT: threat model, abuse-case tests by OWASP API Top 10, automated scans, independent penetration test, launch gate, incident and breach reporting |

---

## 1. Frontend work still open

### Screens that still call store actions directly

Move each one onto its service. The service functions already exist; this can be done before or during Phase 4.

| Screen | Store actions it still calls | Service to use |
|--------|------------------------------|----------------|
| `admin/batches`, `admin/batches/[id]` | batch edits, holidays, notices, attendance (its course, lesson and unlock-rule edits moved to `catalogue` in M2) | `people`, `attendance` |
| `admin/attendance` | `setAttendanceStatus`, `markAllPresent` | `attendance` |
| `LiveSessionsPanel` | schedule, edit, delete, finalise live classes | `live` |
| `admin/students`, `admin/students/[id]` | student edits, notes, delete, enrol, quiz reset, certificate grade/revoke | `people`, `enrollment`, `learning`, `certificates` |
| `admin/fees` | `updateFeePayment`, `deleteFeePayment`, `logFeeReminder` | `payments` |
| `admin/faculty/[id]`, `FacultyForm`, `DeleteFacultyDialog` | trainer edits and assignments | `people` |
| `admin/assessments` | assessment edits and grading | `certificates` |
| `admin/guest-lectures` | guest lectures, support ticket replies | `people`, `learning` |
| `admin` (dashboard) | `addAnnouncement` | `people` |
| `AppShell` | backup, restore, reset (demo only, removed with the backend) | `settings` |

Read-only lookups (`getCourseFeeSummary`, `getQuizAccess` on roadmap cards, and similar) still come from `useLMS()`. They become API reads area by area in Phase 4.

### Screens to add for Google sign-in (decision B)

These can be built now on the browser store, like the other screens.

| What | Where | Notes |
|------|-------|-------|
| "Continue with Google" button | `src/app/login/page.tsx` and `src/app/register/page.tsx` | Shown only when `auth.otpChannels()` also reports Google as on: false in the browser store, true on the server when `GOOGLE_CLIENT_ID` is set. |
| Complete-your-profile page | new `src/app/register/complete/page.tsx` | For a new Google user (status `pending_profile`). Name and email come from Google (email read-only). Asks for phone (duplicate check), the registration profile fields and DPDP consent, and optionally a course and batch, which then go through the normal payment or admission flow. Uses the registration zod schema. |
| Redirect rule | `AppShell` now, `proxy.ts` later | A signed-in user with status `pending_profile` is sent to `/register/complete` from every `/student/*` page. |
| `people.completeMyProfile` | `src/services/people.ts` | Browser version now; `POST /api/v1/me/complete-profile` later. |
| Demo fixture | `src/data` | One pending Google user, so the page and redirect can be tested without Google. |

### Service functions and screen changes the backend needs

Small additions to existing pages; build them on the browser store first so the pages are ready.

| What | Where | Why |
|------|-------|-----|
| `learning.startQuiz` | `src/services/learning.ts`, called by the quiz start screen | The server records the start time so the time limit and attempt count can't be bypassed ([04](docs/backend/04-rest-api.md#learning-student)). Submit then sends the attempt id. |
| `auth.signOutEverywhere` + a button on the profile page | `src/services/auth.ts`, `ChangePasswordCard` area | A JWT can't be cancelled on the server; this ends every other session. |
| Uploads refer to files by upload id | `src/lib/uploadAdapter.ts` and the records that store files | The server never exposes R2 keys ([07 §2](docs/backend/07-integrations-jobs.md#2-cloudflare-r2-files)). |

### Demo-only controls to remove once the backend is live

All of these are hidden when `NEXT_PUBLIC_DEMO_MODE=false`. Delete them in Phase 4.

| What | Where |
|------|-------|
| "Signed in as (demo)" account switch and the Admin/Student portal switch | `AppShell.tsx` |
| Backup, Restore and Reset buttons | `AppShell.tsx`, `exportStateJson` / `importStateJson` / `resetDemoData` |
| Shared demo password (`feta@123`), quick-fill sign-ins, one-time codes shown in a toast (sign-in, registration code, admin code) | `src/app/login/page.tsx`, `src/app/login/verify/page.tsx`, `RegistrationCodeDialog.tsx`, `src/lib/demoAuth.ts`, `src/context/slices/auth.ts` |
| "Simulate a failed payment" checkbox | `PaymentDialog.tsx` |
| "Provider set up (demo)" toggle for message channels | `NotificationSettingsPanel.tsx` |
| Saving everything to localStorage | `LMSContext.tsx` |

---

## 2. Backend in one page

| Topic | Decision | Detail |
|-------|----------|--------|
| Where it runs | Next.js Route Handlers in this repo, deployed on **Vercel Pro as serverless Node.js functions** (Fluid compute), in the same region as the Atlas cluster (decision D). Pages, APIs, webhooks and cron in one project. | [02](docs/backend/02-architecture.md), [10](docs/backend/10-deployment.md) |
| REST | `/api/v1/*` for every write, sign-in, payments, uploads, webhooks, cron, and cacheable public reads | [04](docs/backend/04-rest-api.md) |
| GraphQL | `/api/graphql`, **queries only**, for screens that read many collections at once (student home, course roadmap, dashboards, Student 360, batch workspace, reports) | [05](docs/backend/05-graphql-api.md) |
| Database | MongoDB Atlas **Free tier** for now (decision E), native driver, one small pooled client per instance (`attachDatabasePool`), indexes for every query. Move to Flex or M10 when an [upgrade trigger](docs/backend/08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers) is hit. | [03](docs/backend/03-database.md) |
| Auth | **NextAuth (Auth.js v5)** (decision A): password and OTP (email, phone, WhatsApp) as Credentials providers, Google for everyone (new Google users complete a profile first, decision B), JWT session cookie re-checked against the user every 5 minutes | [06](docs/backend/06-auth-security.md) |
| Files | Cloudflare R2, browser uploads straight to R2 with presigned URLs, 10-minute signed downloads | [07](docs/backend/07-integrations-jobs.md) |
| Payments | Razorpay: server-priced order → Checkout → signature verify → webhook → hourly reconcile | [07](docs/backend/07-integrations-jobs.md) |
| Messages | Outbox in MongoDB + `after()` + cron retry; email by **Gmail SMTP** now with a daily cap (decision F), WhatsApp/SMS when keys are added | [07](docs/backend/07-integrations-jobs.md) |
| Speed | p95 < 400 ms reads, < 500 ms writes; CDN + `use cache` for public data, DataLoader, projections, pre-computed stats, same region as Atlas | [08](docs/backend/08-performance-cost.md) |
| Cost | About $20–25 a month at launch (Vercel Pro; Atlas Free, R2's free tier and Gmail cost nothing) plus Razorpay and per-message fees. About $30–60 after moving to Atlas Flex and a transactional email provider. | [08](docs/backend/08-performance-cost.md#3-cost-what-you-pay-for-and-how-to-keep-it-low) |
| Testing | Vitest unit + integration on an in-memory MongoDB replica set, permission matrix, race and parity tests, Playwright on Preview, k6 load tests, quality gates before launch | [09](docs/backend/09-testing.md) |
| Security | OWASP ASVS 5.0 Level 2 as the checklist; abuse-case tests on every push; Semgrep, gitleaks, dependency and ZAP scans in CI; an independent penetration test before launch; no open Critical or High finding at go-live | [11](docs/backend/11-vapt.md) |

### What only the server can finish

The screens for these exist. The server must store the data and enforce the rules.

1. **Sign-in and sessions:** password hashes, OTP sending, expiry and limits, httpOnly JWT session cookie, sign-out, Google sign-in with profile completion for new users.
2. **Roles on the server:** every request checks role and ownership (student = own data, trainer = assigned batches), using `src/lib/permissions.ts`.
3. **Payments:** Razorpay orders, signature checks, webhook, receipt numbers made by the server.
4. **File storage:** R2 presigned uploads and downloads; replace `src/lib/uploadAdapter.ts`'s local preview.
5. **Quiz grading:** answers stay on the server; time limit checked from a server start time; attempts store chosen answers.
6. **Messages:** real delivery by configured providers, retried from the outbox.
7. **Records the server writes:** activity log, security log, message log, report figures, refunds, privacy request outcomes.
8. **Limits under parallel requests:** last seat, last coupon use, refunds, quiz attempts and receipt numbers stay correct when two requests arrive at once ([03 §4](docs/backend/03-database.md#4-data-rules)).

---

## 3. Rules the server must own

These run in the browser today and must move to the server with the same behaviour. Keep their unit tests and run them against the server code.

| Rule | Code today |
|------|------------|
| Module unlock (open, quiz-gated, completion-gated, manual lock, admin overrides) | `src/lib/learningRules.ts` → `moduleAccess` |
| Quiz attempts, time limit, scoring, pass mark | `quizAccess`, `submitQuizAttempt` |
| Step completion and the sequential lesson order | `markStepComplete` |
| Fee summary, dues, "full due only" online payment, centre part payments | `getCourseFeeSummary`, `payFullOnline`, `addFeePayment` |
| Coupons and discounts | `checkCoupon`, `purchaseCourse` |
| Refund limits | `refundableAmount`, `recordRefund` |
| Seat counts and open batches | `seatsTaken`, `openBatchesForCourse` |
| Attendance (offline days, holidays, students who joined later) | `setAttendanceStatus`, `isBatchClassDay`, `enrolledByDate` |
| Live attendance (≥ live present % watched → present) | `joinLiveSession`, `leaveLiveSession`, `finalizeLiveSession` |
| Practical due dates and the late tag | `src/data/lookup.ts` → `practicalDueDate`, `submitPractical` |
| Certificate eligibility, issue, grade, revoke, public verify | `getCertificateStatus`, `issueCertificate`, `/verify` |
| GST breakup on receipts | `src/data/lookup.ts` → `gstBreakup` |
| Duplicate phone and email check | `src/lib/validation.ts` → `findDuplicateStudent` |
| Courses waiting for a batch | `coursesWaitingForBatch` |

The browser rules run one request at a time; the server must also hold them when requests race. Seats, coupon uses, refunds and quiz attempts use conditional updates inside transactions, and each has a race test ([09 §1](docs/backend/09-testing.md#1-layers)).

---

## 4. Who can use what (summary)

Full endpoint list: [04-rest-api.md](docs/backend/04-rest-api.md). `R` = read, `W` = create, edit or delete, `own` = only their own records, `—` = no access.

| Resource | Public | Student | Trainer | Front Desk | Admin |
|----------|--------|---------|---------|------------|-------|
| Auth (login, OTP, reset, me, logout) | W | W | W | W | W |
| Courses, modules, lessons (published) | R (no lesson content, only free previews) | R (full content of enrolled courses) | R (assigned courses) | R | W |
| Quizzes | — | R (questions only) / start and submit attempt | R (no answers) / reset a student's attempts (`assessments.manage`) | — | W |
| Categories, levels | R | R | R | R | W |
| Batches | — | R own | R assigned | R | W |
| Students | — | R/W own profile | R assigned | R/W | W |
| Enrollments | W (registration) | R own / buy course | R assigned | R/W | W |
| Payments | — | R own / start online payment | — | W (centre payments, receipts) | W (centre payments, edit, refund) |
| Payment webhook | gateway only | — | — | — | — |
| Attendance | — | R own | W assigned batches | R | W |
| Live sessions and watch logs | — | R own batch / join, leave | W assigned | R | W |
| Practical submissions | — | W own | W review (assigned) | — | W |
| Assessments and results | — | R own | W assigned | R | W |
| Certificates | R verify by code | R own / claim (recorded courses) | R | R | W |
| Announcements | — | R | W assigned | R | W |
| Support tickets | — | W own | R/W assigned | R/W | W |
| Guest lectures | — | R | W (`support.manage`, decision J) | W (`support.manage`, decision J) | W |
| Enquiries | W (contact form) | — | — | R/W | W |
| Website content (home text, reels, FAQs, roadmap) | R | R | — | — | W |
| Settings, coupons, staff accounts | — | — | — | — | W |
| Privacy requests | — | W own (export, deletion) | — | — | W |
| Uploads (signed upload URL) | — | W (practicals, photo, ID proof) | — | W (student photo, ID proof) | W |
| Reports, activity log | — | — | R own batches | R (fee/enquiry reports) | R |

This table now matches `src/lib/permissions.ts` exactly; the permission matrix test ([09 §1](docs/backend/09-testing.md#1-layers)) checks every endpoint against it.

---

## 5. Work plan

Keep the current look and page structure: small changes in place, no redesign. Estimates are for one full-time developer and are rough.

### Phase 4: build the backend

Each milestone ends with: endpoints built, their tests green (definition of done in [09 §3](docs/backend/09-testing.md#3-what-every-endpoint-must-have-definition-of-done)), their security tests green ([11 §3](docs/backend/11-vapt.md#3-layer-1-security-tests-in-the-codebase-every-push)), the matching client services switched from the browser store to the API, and Playwright passing on the Preview deployment. Production keeps sign-in and registration closed until M10 ([10 §4](docs/backend/10-deployment.md#4-switching-the-app-from-browser-data-to-the-api)).

**M0 · Foundations (2–3 days): code done 23 Dec 2026; account setup left for the repo owner**

Done in the codebase (all tests green: 30 unit, 27 integration on an in-memory MongoDB replica set, 17 browser; build passes with no database variables):
- [x] Installed, exact versions: `mongodb` 8.0.0, `@vercel/functions` 4.0.7, `server-only`; dev: `vitest` 5.1.2, `mongodb-memory-server` 12.1.0, `tsx`. The other packages arrive with the milestone that uses them, so none sits unused: `next-auth@beta` and `nodemailer` in M1, `aws4fetch` and `sanitize-html` in M2, `fast-check` in M3.
- [x] `src/server/env.ts` (zod, read on first use so builds need no secrets; a Preview deployment uses `feta_lms_pr_<n>`; a deployment missing its database or secret fails naming the variable, never its value), `db/client.ts` (pooled client + `attachDatabasePool` + `withTransaction`), `db/collections.ts` (typed, every collection), `db/indexes.ts`, `db/counters.ts` (atomic numbers, financial year), `db/seed.ts`, `db/types.ts`, `auth/password.ts` (scrypt, versioned), `auth/session.ts` (signed out until M1), `http/handler.ts`, `http/errors.ts`, `http/rate-limit.ts`, `http/cache.ts`, `http/after.ts`, `ids.ts`, `log.ts`, and `src/services/http.ts` for the browser.
- [x] `/api/health`; `npm run db:seed`, `db:indexes`, `db:migrate`, `db:status` (`scripts/db.ts`; seeding refuses `feta_lms` and Production). Tried end to end on a throwaway local database, not on Atlas.
- [x] Handler wrapper: strict zod (unknown keys → 400), 1 MB body limit (413), `ipAddress()` for the client IP, Origin check on writes, second-step and pending-profile gates, rate limits, `authEvents` on denials, generic 500 with a reference, `x-request-id` and `Server-Timing` headers.
- [x] Tests moved to Vitest (`tests/unit`, `tests/integration`); `npm test`, `test:integration`, `test:all`, `typecheck`.
- [x] CI in `.github/workflows/ci.yml`: lint, typecheck, unit, integration, build with no secrets, Playwright against a local build. Actions pinned to commits.
- [x] Security in `.github/workflows/security.yml` (gitleaks, Semgrep with four public rulesets plus `.semgrep.yml` project rules, `npm audit`, OSV-Scanner nightly), `zap-preview.yml` (ZAP baseline on each Preview), `.github/dependabot.yml`, `.githooks/pre-commit` (gitleaks). Semgrep run locally on all 300 files: no findings. Threat model in [docs/security/threat-model.md](docs/security/threat-model.md).

Still to do (needs the repo owner's accounts, so it can't be done from the codebase):
- [ ] Atlas: two projects with one **Free** cluster each (Production; Development + Preview), in the region the Vercel functions will use. In `.env`, set `MONGODB_DB_NAME=feta_lms_dev` (it says `feta_lms`, the production name, which the seed refuses). Then `npm run db:status`, `npm run db:seed`, and one test transaction on the Free cluster to prove multi-document transactions work there (payments rely on them; they work on the local replica set).
- [ ] Vercel **Pro** project, function region matching the Atlas cluster (decision D), Fluid compute on; Development / Preview / Production values ([01](docs/backend/01-env-review.md)). (`.env*` is ignored in git again, done 22 Dec 2026; `.env` was never committed, checked 23 Dec 2026.)
- [ ] Playwright against the Preview URL with its own seeded database per pull request (needs the Vercel project; the code already picks `feta_lms_pr_<n>`).
- [ ] GitHub settings: secret scanning with push protection, Dependabot alerts, branch protection requiring the CI and Security checks ([threat model §5](docs/security/threat-model.md#5-repository-settings-to-turn-on-one-time-by-the-repo-owner)).
- [ ] Bundle-size check: moved to M8 with the other performance work.

**M1 · Auth and sessions (5–6 days)** — built 2026-12-23, behind `NEXT_PUBLIC_API_AUTH` (off by default)
- [x] NextAuth `5.0.0-beta.32` (exact) in [src/server/auth/auth.ts](src/server/auth/auth.ts): handlers at `/api/auth/[...nextauth]`, JWT sessions, no adapter (our code owns `users`). Config is read lazily, so builds need no secrets. Expected sign-in failures are not logged; other Auth.js errors go through the redacted logger.
- [x] Credentials providers `password` (email, phone or roll number + scrypt) and `otp`, with the sign-in rules in [sign-in.ts](src/server/auth/sign-in.ts) so they are tested without NextAuth. Codes for sign-in and reset are keyed by the account, so email, phone and roll number reach the same code.
- [x] Google for everyone (decision B): verified email only; links by Google id, or by email only when that email was proved by a code (otherwise `GoogleLinkNeedsCode`); a second Google account can't take a linked email; a new person becomes a `pending_profile` student; staff are never created.
- [x] JWT claims: ids, role, status, `tokenVersion`, session id, staff expiry (1 day), `secondStepPending`. The cookie is refreshed against `users` every 5 minutes; every write, and `/me`, re-read the user, so a disabled account, a password change or "sign out everywhere" ends other sessions. Grants (admin code accepted, new token version for this session) live in `sessionGrants`; only the server writes them, so a forged `update()` can't clear the admin step.
- [x] Routes `/api/v1/auth/`: `channels`, `otp/request`, `password/reset`, `password/change`, `sign-out-everywhere`, `second-step/request`, `second-step/verify`, `me`. Same answer for unknown accounts; codes are sent after the response so timing doesn't tell either; OTP HMAC, 5 wrong tries, used once; limits from `OTP_RESEND_SECONDS` and `OTP_DAILY_LIMIT`; common-password check (353 entries).
- [x] Admin second step (decision H) on the server, and in [src/proxy.ts](src/proxy.ts), which reads the cookie only (no database) and sends people to sign in, to `/login/verify`, or to their own portal ([portalAccess.ts](src/lib/portalAccess.ts)).
- [x] Email through Gmail SMTP with the daily limit (`EMAIL_DAILY_LIMIT`; codes and receipts still go above it). `nodemailer` 11.1.0 is installed now, pinned with an `overrides` entry because NextAuth's optional peer range would pull versions with known advisories.
- [x] Browser switch: [src/services/authApi.ts](src/services/authApi.ts) (password, code, Google, reset, change, sign out, admin code) when `NEXT_PUBLIC_API_AUTH=true`; the app shell checks `/me` once per visit and follows the server's session. With the flag off nothing changes. The demo account switch is hidden with API sign-in.
- [x] Tests: 45 unit, 71 integration (OTP, every sign-in path, Google linking, claims, real session cookies through the routes, flag off, email limit). In Chrome against a throwaway database: admin password → code → panel, proxy redirects, roll number and code sign-in, forgot password, change password, sign out everywhere, cross-site write refused (23 checks). The 17 browser tests with the flag off still pass; Semgrep 0 findings.
- [ ] Moved to M3, with registration: `/register/complete` and `POST /api/v1/me/complete-profile` for Google sign-ups (until then they see "registration isn't complete"), deleting pending users after 30 days, and registration codes on the server (they stay in the browser until `/registrations` exists).
- [ ] Moved to M2/M4: `src/server/rbac.ts` with the trainer batch scope, built with the first batch routes so it is tested against real data, not written unused.
- [ ] Owner, to use it: in Vercel set `NEXT_PUBLIC_API_AUTH=true` for Development and Preview only (never Production until M10), and run `npm run db:seed` on the development database. Server accounts and browser accounts must share ids (the seed keeps them), because the rest of the app still reads browser data.

**M2 · Catalogue, website and uploads (3–4 days)** — built 2026-12-23, behind `NEXT_PUBLIC_API_CATALOGUE` (off by default; needs `NEXT_PUBLIC_API_AUTH` too)
- [x] Public GETs with `use cache` + tags and `public, s-maxage=60, stale-while-revalidate=300`: `/website`, `/catalogue` (one bundle for the site: published courses, categories, levels, modules, lesson outlines, day plans; about 14 KB compressed), `/courses` (filters, cursor), `/courses/:slugOrId`, `/categories`, `/levels`. Lesson bodies only for free previews; quizzes never.
- [x] `/certificates/verify/:code`: by the printed verify code only (any case), never by certificate number (numbers run in order, so they would list every student), no roll number in the answer, not cached (a revoked certificate stops verifying at once), 30 / min per network. The `/verify` page uses the same rule on browser data too.
- [x] Staff reads `/admin/catalogue` (quiz answers only for `courses.manage`) and `/admin/website` (drafts included), never cached.
- [x] Course, module, lesson, quiz, category, level, syllabus and website edits ([catalogue-write.ts](src/server/services/catalogue-write.ts), [website.ts](src/server/services/website.ts)): strict input ([schemas](src/lib/schemas/catalogue.ts)), lesson text cleaned with `sanitize-html` on the server, an audit row per write, `revalidateTag(..., "max")`. Deletes cascade in one transaction like the browser store. A course with payments or certificates can't be deleted (409: unpublish it instead). A category or level that courses use needs a target; an unused one doesn't. Quiz "0 attempts" means unlimited.
- [x] R2 ([r2.ts](src/server/integrations/r2.ts), [uploads.ts](src/server/services/uploads.ts)) with `aws4fetch`: presign (type and size signed into the URL, 30 / hour per user), complete (HEAD + first bytes; a mismatch deletes record and object), `/files/:id` (permission check, then a 10-minute link; unknown and forbidden are both 404; only ZIP downloads, other files open inline). Keys `<purpose>/<year>/<uploadId>.<ext>`, made by the server.
- [x] Browser switch: [catalogueApi.ts](src/services/catalogueApi.ts) for the `catalogue` and `website` services; [ApiDataSync](src/components/shared/ApiDataSync.tsx) loads the right copy after the browser data loads, again when someone else signs in, and again once an admin enters the email code. After a save the store takes the record the server sent back (one request per save). The 13 admin screens in section 1 now call services, not the store. `uploadAdapter.ts` has the `r2` provider (pictures are shrunk to WebP first); the video player and PDF viewer recognise `/api/v1/files/<id>` links.
- [x] Tests: 58 unit and 120 integration in all (new: catalogue 23, uploads 15, routes 10, schema parity 4, browser sync 9). Upload security: SVG/HTML refused, sizes, roles, another student's file is 404, keys can't be steered, an HTML file sent as PDF is deleted. XSS: scripts, handlers and `javascript:` links cleaned from lessons; `javascript:` links refused in the website menu. In Chrome against a throwaway database with both flags on: 32 checks (visitor, verify, admin categories, levels, course, module, lesson, quiz, website edits, cache refresh after a save, upload refused cleanly with no storage, student gets the public copy only). The 17 browser tests with the flags off still pass; Semgrep 0 findings.
- [ ] Not tried: a real upload to R2 (needs the owner's go-ahead to use the development bucket, and the bucket CORS below).
- [ ] Moved to M3/M4: id-proof and practical uploads go to R2 with the registration and practical records (`uploadDocument` still keeps them in the browser). Students get lesson bodies and quizzes from the API in M4 (`GET /lessons/:id`, `/quizzes/:moduleId`); until then their browser keeps its own copy and the public copy updates only the outline.
- [ ] Moved to M7: the `cleanup` job for uploads left `pending`.
- [ ] Owner: set CORS on the R2 bucket (see [07 §2](docs/backend/07-integrations-jobs.md#2-cloudflare-r2-files)), then in Vercel set `NEXT_PUBLIC_API_CATALOGUE=true` with `NEXT_PUBLIC_API_AUTH=true` for Development and Preview only.

**M3 · Registration, enrolment and payments (5–7 days)** — built 2026-12-23, behind `NEXT_PUBLIC_API_PAYMENTS` (off by default; needs `NEXT_PUBLIC_API_AUTH` and `NEXT_PUBLIC_API_CATALOGUE` too)
- [x] Registration ([registration.ts](src/server/services/registration.ts)): `/registrations` (website, 5 / hour per network) checks the contact code last (decision G) and returns a one-time sign-in token (120 s, purpose `post_registration`) that the NextAuth Credentials provider `registration` takes. A website registration only reserves the place: a recorded course is enrolled when it is paid, and online payment is ₹0 or the full fee. `/students` (centre) may record the first payment. Duplicates: visitors get a generic message, staff see the roll number. `/enrollments`, `/enrollments/:id/batch`. Seats are a conditional `$inc` on `seatsTaken` (below capacity) inside the transaction; the old batch's seat is released.
- [x] ID proof and photo: a `/api/v1/files/<id>` link or a small data URL (ID proof: JPEG, PNG, WebP or PDF up to 1 MB; photo up to 300 KB), served only through `/students/:id/files/:which` (owner or staff, `nosniff`, sandbox CSP). People lists carry the link, not the file. The browser shrinks ID-proof photos locally, so they never go to R2's thumbnail purpose.
- [x] Razorpay ([razorpay.ts](src/server/integrations/razorpay.ts), [payments.ts](src/server/services/payments.ts)): `fetch` with Basic auth and a 10 s timeout. Order (server prices course + coupon; an open order of the same kind is reused for 30 min; a 100% coupon settles at once) → Checkout → verify (HMAC, then fetch the payment and compare order id, amount and INR). One idempotent "mark paid" transaction is shared by verify, the webhook and the reconcile job: receipt number, enrolment (purchase), coupon `usedCount`, `razorpayPaymentId` (unique) and the receipt email in the outbox. A second payment for the same course is kept and logged for a refund; a coupon over its limit after payment is honoured and logged, but a free order (100% coupon) past the limit is refused, since no money moved.
- [x] Webhook `/api/webhooks/razorpay` (raw body up to 256 KB, signature, `x-razorpay-event-id` once in `webhookEvents`, released on error): `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`. Reconcile cron (hourly at :15): pending orders 15 min to 7 days old; captured → settled, all failed after 1 hour → failed, no payment after 24 hours → removed.
- [x] Pretend gateway `RAZORPAY_FAKE=true` for Development, tests and smoke runs (refused on Production by the env check): no script loads, the order answer carries a success and a decline. Real Razorpay test mode has not been called yet.
- [x] Money: `Idempotency-Key` on registration, centre payment and refund POSTs (scope user or IP + route, body hash; replay, 409 busy or 409 mismatch; a 5xx or 429 frees the key). `feeVersion` on the enrolment makes two payments or refunds at once conflict and retry. Refunds: conditional `refundedAmount + amount <= amount`; online ones call Razorpay's refund API, and a failure reverts. Receipt numbers `FETA/26-27/0001`, refunds `FRF/26-27/0001`, both restart each financial year and fit GST's 16 characters; pending and failed attempts keep `FETA-TXN-n`. Centre payments, edits (online payments: note only; the total stays within the fee and above what was refunded), deletes (centre entries without refunds), reminders, coupons (checks answer only code and percent, 20 / min per network), receipts with GST from billing settings, `/payments` with a cursor.
- [x] Outbox ([outbox.ts](src/server/services/outbox.ts), [messages.ts](src/server/services/messages.ts)): queued in the same transaction as the change, one per `dedupeKey`, respects Settings → notifications; sent right after the response and by the `outbox` cron (every 5 min). Each message is claimed with a 2-minute lock; backoff 1, 5, 30, 120, 720 min; past `EMAIL_DAILY_LIMIT` everything except codes and receipts waits for the next IST day. Events built: registration, receipt, batch assigned, fee reminder. Cron routes need `Authorization: Bearer CRON_SECRET` and take a lock in `jobRuns`.
- [x] Browser switch: [paymentsApi.ts](src/services/paymentsApi.ts) for `enrollment` and `payments`; [ApiDataSync](src/components/shared/ApiDataSync.tsx) loads `/admin/people` (staff; a trainer gets only their batches' students and no money) or `/me/account` (student). Fees, student and batch screens call services, not the store. Checkout script loads only on checkout; payment dialogs stop trapping focus while Razorpay's window is open.
- [x] Tests: 67 unit and 156 integration (new: registration 11, payments 17, payment routes 8, money properties 3, people sync 3, payment client 3). Races: last seats, last coupon use (free and paid), two desks recording at once, double refund, checkout return + webhook + reconcile together. fast-check: coupon prices, GST halves and a database invariant (paid never above the fee, refunds never above the payment). Routes: idempotency, rate limits, the permission matrix, ID-proof serving, webhook signature and duplicates, cron secret, flag off → 503. In Chrome against a throwaway database with all three flags on: 34 checks (offline registration with a wrong then right code, recorded registration paid through checkout, a declined then successful due payment, a coupon purchase, front-desk cash payment, receipt edit, online refund, coupon add and delete, enrol and assign a batch, outbox rows). The 17 browser tests with the flags off still pass; Semgrep 0 findings; npm audit 0.
- [x] Fixed while testing: (1) right after a website registration the page still held the store from before sign-in, so paying for a recorded course (or the full fee) was refused as a visitor; the API payment functions now stop only staff and leave the session check to the server. (2) A free coupon with a use limit could be used by everyone who asked at the same moment (9 of 9 in the test); free orders now count the use strictly and the losers get "This coupon has been fully used."
- [ ] Known limits until M5–M6: with the flag on, staff people sync replaces the student and enrolment lists, so browser-only student edits (notes, documents, details, delete) are lost on reload until those edits move to the API. Batches are not synced (the server counts seats against its own capacity). A student marked dropped doesn't release a seat yet. Failed refunds don't show in the browser yet. `rbac.ts` (trainer limited to their own batches) comes with the batch routes.
- [ ] Owner: in the Razorpay dashboard (test mode) switch on auto-capture and add the webhook `https://<preview-domain>/api/webhooks/razorpay` with `RAZORPAY_WEBHOOK_SECRET`; in Vercel set `CRON_SECRET`, the Razorpay test keys and `NEXT_PUBLIC_API_PAYMENTS=true` (with the other two flags) for Development and Preview only. A real test-mode payment needs the owner's go-ahead.

**M4 · Learning (5–6 days)** — built 2026-12-23: REST behind `NEXT_PUBLIC_API_LEARNING`, GraphQL behind `NEXT_PUBLIC_API_GRAPHQL` (both off by default; each needs the flags before it).
- [x] [learning.ts](src/server/services/learning.ts): the unlock and quiz rules are the browser's own (`src/lib/learningRules.ts`) fed from the database. Lesson content gate (`GET /me/lessons/:id`: enrolled, published, module unlocked, else 403 with the reason), progress (upsert, `watchedPercent` only goes up, today's activity day), steps (taken from the lesson, not the page; a practical step needs the practical; the lesson completes once), bookmarks, notes (plain text), notification reads (once per account).
- [x] Quiz start and submit graded on the server: one open attempt per student and quiz (partial unique index; racing starts get the same one), `startedAt` and `deadlineAt` from the time limit, answers saved on the attempt, a submit after `deadlineAt` + 30 s graded as unanswered (`late`), an attempt abandoned past its time closed as unanswered on the next look, a second submit gets the same result. The review only once passed or out of attempts; the result says which module this pass opened. The quiz page starts the attempt with `learning.startQuiz` (new) and its clock follows the server's deadline.
- [x] Practicals (link and up to 3 files: the student's own R2 practical upload or a photo or PDF under 700 KB inline), due date and late flag worked out on the server, resend only after "needs changes". Doubts (enrolled course, lesson in it, 10 / day). Profile (only its own fields, strict; a phone in use refused; the login's phone follows). Certificate claim for recorded courses (quizzes, practicals, fee; one per student and course; counter number and a verify code from `crypto.randomInt`).
- [x] Browser switch: [learningApi.ts](src/services/learningApi.ts) for `learning`, plus `certificates.claimMyCertificate` and `people.updateMyProfile`; [learningSync.ts](src/lib/learningSync.ts) puts the student's own records into the store (`/me/learning`, loaded by `ApiDataSync`). Progress, steps and notification reads update the page at once, then take the server's row. The player loads each lesson body from the API. The bells, lesson tools, library and player now call the service, not the store.
- [x] Tests: 69 unit and 178 integration in all (new: learning 17, learning routes 5, learning sync 2). Security: quiz answers never in a student response (REST and the snapshot), a forged score or `passed` refused (strict input), a locked module and an early certificate claim refused, double submit counted once, racing starts make one attempt, late answers not counted, another student's upload or an HTML file refused as a practical file, `javascript:` links refused, profile mass assignment refused, trainers and visitors refused, flag off → 503. In Chrome against a throwaway database with all four flags on: 17 checks (records load after sign-in, lesson body from the API, step, bookmark and note saved, quiz with no answers in the response, start with a server deadline, graded pass, module 2 opened and module 4 still locked on the server, practical with due date, doubt, profile edit, bookmark back after reload). The 17 browser tests with the flags off still pass; Semgrep 0 findings; npm audit 0.
- [x] GraphQL ([schema.ts](src/server/graphql/schema.ts), [yoga.ts](src/server/graphql/yoga.ts), [endpoint.ts](src/server/graphql/endpoint.ts), reads in [student-reads.ts](src/server/services/student-reads.ts)): `/api/graphql` (GET and POST) runs Yoga inside `handler()`, so sign-in (admins after the emailed code), the origin check on POST and 120 operations a minute per user are the REST ones; 16 KB body cap; queries only. Pothos with scope-auth (every Query field says `student`; a student field takes the student from the session, never an id) and the DataLoader plugin (course summaries, one query per request). Limits on every request: depth 6, aliases 10, tokens 1,000, cost 1,000; batching off; errors masked (a message we raised on purpose, or a generic one with a reference in the logs). `me` (profile, courses with progress, fee totals, certificates), `myCourse(courseId)` (modules with unlock state, lessons done and saved, quiz settings and attempts, never a question or an answer; practical status, due date, late), `myFees` (per-course sums from `feeState`, payments without gateway ids, refunds). The unlock and quiz rules and fee sums are the REST ones, so every screen agrees.
- [x] Persisted operations: the app's three queries live in [documents.ts](src/lib/graphql/documents.ts) with their sha256; the browser sends only the hash ([graphql.ts](src/services/graphql.ts) `gqlFetch` → `Result<T>`). Production, or `GRAPHQL_PERSISTED_ONLY=true`, takes nothing else. *Changed from the plan:* no GraphQL Code Generator (three small queries don't need a build step; a unit test and the server's start-up check catch a stale hash), and introspection and GraphiQL are on a developer's machine only, not on Preview (a signed-in student could otherwise send deep introspection queries there); the schema is kept in [schema.graphql](docs/backend/schema.graphql) (`npm run graphql:schema`, a test fails when it is stale).
- [x] Screens: `/student/fees` reads `myFees` and `/student/progress` reads `myCourse` for the student's own numbers when the flag is on; the store's copy shows while it loads and if it fails. The progress leaderboard stays on the store until there is a server ranking.
- [x] Tests: 74 unit and 193 integration in all (new: GraphQL 15, GraphQL client 5). Security: visitors 401, staff get `forbidden` and no data, another site's POST 403, flag off 503, another student's course refused, no student-id argument exists, more than 10 aliases or 1,000 tokens refused, a batched request refused, a body over 16 KB 413, no introspection and no deep query on a deployment, persisted-only refuses query text and unknown hashes, GET works for a persisted query, the 121st operation in a minute 429 (another student unaffected), no answers or gateway ids in any answer. Chrome on a production build with all flags and persisted-only on, throwaway database: 14/14 (fees and progress read GraphQL, only the hash is sent, a centre payment shows after reload, text queries and batches refused, visitor 401), and the M4 learning run again 17/17.
- [ ] `me` is ready for the student home page; the home page, `/student/courses/[courseId]` and the notification list move to it in M5, when live classes, attendance and notices are on the server (the home page and bell are built from them).
- [ ] Moved: live join and leave (M5); ID proof upload by the student and privacy requests (M6).
- [ ] Known limits until M5–M6: staff screens (practical review, quiz reset, module overrides, ticket replies) still work on the browser copy, so with the flag on a student's practical reaches staff only once those screens move to the API. The lessons and quizzes in `src/data` are still in the browser bundle (answer keys included) until the browser data is removed at cut-over (Phase 4 step 7); the server already never sends them.
- [ ] Owner: in Vercel set `NEXT_PUBLIC_API_LEARNING=true` and `NEXT_PUBLIC_API_GRAPHQL=true` (with the other three flags) for Development and Preview only.

**M5 · Classroom (4–5 days)** — built 2026-12-25 behind `NEXT_PUBLIC_API_CLASSROOM` (off by default; needs `NEXT_PUBLIC_API_LEARNING` and the flags before it).
- [x] Attendance ([classroom.ts](src/server/services/classroom.ts)): one mark per batch, day and student (upsert on the unique index). No mark before the batch starts or on a day still to come, none for a student outside the batch or one who has left. "Everyone present" is one bulk write that skips late joiners (`enrolledByDate`) and live-class marks. Holidays need `batches.manage`.
- [x] Live classes: https links only, the course must be one the batch teaches, end after start, 8 hours at most. Join from 15 minutes before the start until the end, only for the batch; the link is given only on join (the student snapshot has `joinUrl: ""`), so watch time is always counted. One watch row per student and class (minutes plus the open visit); a double leave counts once. Finalize: the academy's live-present % (default 50) → present, a hand mark the same day wins, late joiners left out, one transaction; the time can't change afterwards. Delete removes its watch rows and marks. Crons: `live-reminders` (every 15 min, classes in the next hour, once per class), `live-finalize` (every 15 min, ended in the last 7 days), `practical-reminders` (daily 09:00 IST, due tomorrow or up to 7 days late, once a day) — all in `vercel.json`.
- [x] Notices (a trainer posts only to their own batches, never to everyone), guest lectures and their attendance (only that batch's students), practical review queue (needs-revision needs feedback) and reminders (own limit, 300 an hour), assessments (pass or fail worked out from the pass mark; a new pass mark re-checks old grades; delete removes the grades; rubric ticks kept only if in the rubric), certificates (issue once per student and course, counter number, verify code from `crypto.randomInt`; grade can be cleared; revoke), doubt replies, quiz-attempt reset, module overrides — in [teaching.ts](src/server/services/teaching.ts).
- [x] Scope ([rbac.ts](src/server/auth/rbac.ts)): a trainer works only on batches they run and those batches' students; anything else is "not found". Every service function checks the permission itself too, not only the route (found by the new tests: certificate issue and quiz reset relied on the route alone).
- [x] GraphQL `batch(id)` (scope `batches.view`): the batch, its students with attendance %, live classes, notices and `attendanceGrid(from, to)` (62 days at most). Persisted as `Batch`.
- [x] 30 REST routes under `/api/v1` (list in [04](docs/backend/04-rest-api.md)); `GET /admin/classroom` (staff copy: a trainer gets only their batches and students) and `GET /me/classroom` (a student's own).
- [x] Browser switch: [classroomApi.ts](src/services/classroomApi.ts) for `attendance`, `live`, `certificates` (staff side), the staff part of `learning` and the notice and guest-lecture part of `people`; saves put the server's records into the store through one helper ([recordSync.ts](src/lib/recordSync.ts), `applyServerChanges`). `ApiDataSync` loads the classroom after the learning records. The attendance, batch, live-class, assessments, guest-lectures, practicals, dashboard notice and student-detail screens now call the services (they called the store directly before, so with the flag on their changes would not have reached the server). The live class card opens the link the join call returns.
- [x] Also fixed: a blank number or on/off setting in `.env` (for example `SMTP_PORT=`) stopped the server; blank now means the default, as the docs say.
- [x] Tests: 296 in all (new: classroom 16, classroom routes 8, record sync 4, blank settings 1). Security: visitor 401, student 403, another trainer's batch 404 (REST and GraphQL), another site 403, unknown fields and a forged `source` 400, admin without the emailed code 403, flag off 503, `javascript:` and `http:` class links refused, front desk and trainers can't issue certificates, the student copy never has class links, cron routes need the secret, random and distinct verify codes (the verify endpoint's limit was already tested in M2). Chrome against a throwaway database with every flag on: 14/14 (admin marks attendance and it is still there after a reload, schedules a live class, posts a notice; the student joins and the server's link opens, watch time is recorded; the trainer sees only their batches and can't mark another's) and 25/25 pages for admin, trainer and student with no errors.
- [ ] Known limits: the staff classroom copy holds the last 180 days of attendance; the student home page, course page and notification list still build from the store (they move to `me` with M6's `dashboard`). Staff lesson progress isn't in the classroom copy (too large); Student 360 comes with M6's `student` query. Clearing a certificate's ceremony date isn't offered by the API (it can be changed).
- [ ] Owner: in Vercel set `NEXT_PUBLIC_API_CLASSROOM=true` (with the other flags) for Development and Preview only.

**M6 · People, settings and admin (3–4 days)** — built 2026-12-25 behind `NEXT_PUBLIC_API_ADMIN` (off by default; needs `NEXT_PUBLIC_API_CLASSROOM` and the flags before it).
- [x] Students ([office.ts](src/server/services/office.ts)): edit (phone and email unique across students and logins; the login follows the name, contact details and status; dropped → login switched off and sessions ended), notes, ID proof (a student adds their own only from their own upload and only until it is checked; a replaced or removed file leaves R2), consent (always marked as recorded by staff), delete (`students.delete`, one transaction over every collection that holds the student, their login and upload records, then their R2 files; the privacy request stays as the record).
- [x] Batches (unique code, end after start, real courses and trainers, seats never below the students holding one, a course students take can't be removed; delete keeps the students' enrolments without a batch), trainers (remove hands courses and batches to another trainer, switches off their login and ends its sessions; handing over to themselves is refused), staff logins (scrypt hash, never returned; no student logins here, no own role change, at least one active admin kept on switch-off and on role change, a role change or switch-off or new password ends that person's sessions).
- [x] Enquiries (public form 5 an hour per address, answers only `{received: true}`; notes move new → contacted; "" clears a field), settings ([office-settings.ts](src/server/services/office-settings.ts): academy, billing with a GSTIN check, message settings where "configured" comes from the server's keys and is never sent in), privacy (a student files export or deletion requests and downloads their own data without staff notes, quiz answers, gateway ids or hashes; `privacy.manage` exports and resolves once, with a note). `GET /admin/office` gives each role only its parts; the messages log never shows sign-in or reset codes.
- [x] GraphQL `dashboard` (counts; money only with `fees.view`; a trainer's counts cover their batches) and `student(id)` (Student 360, same scope rules), persisted as `Dashboard` and `Student360`.
- [x] 26 REST routes (list in [04](docs/backend/04-rest-api.md)). Browser switch: [officeApi.ts](src/services/officeApi.ts) for `people` (students, batches, trainers, staff logins, enquiries) and `settings`; `ApiDataSync` loads the office copy after the classroom. The students list, student detail (edit, note, delete), batches list and batch workspace (edit, course assignments), trainer form, trainer assignments and trainer delete screens now call the services.
- [x] Also fixed: an admin could be moved to another role even when they were the last active admin; a replaced ID proof stayed in storage.
- [x] Tests: 328 in all (new: office 22, office routes 9). Security: mass assignment refused on every patch, front desk refused on staff, settings, privacy export and student delete, student delete needs the admin's emailed code, privacy export only for the owner or `privacy.manage`, deletion removes R2 files, sessions end on switch-off, role change and new password, enquiry limit 429 on the sixth, flag off 503, GraphQL dashboard and Student 360 scoped. Chrome against a throwaway database with every flag on: 13/13 (visitor enquiry, student note, new batch, academy helpline, staff login and switch-off, front desk refused, student data download and deletion request seen by the office) and 41/41 pages clean for admin, front desk, trainer and student.
- [ ] Known limits: the student home page, course page and notification list still build from the store; the dashboard and Student 360 queries are ready but the screens still count from the store copy.
- [ ] Owner: in Vercel set `NEXT_PUBLIC_API_ADMIN=true` (with the other flags) for Development and Preview only.

**M7 · Reports and remaining jobs (2–3 days)** — built 2026-12-25 behind `NEXT_PUBLIC_API_ADMIN`.
- [x] Reports ([reports.ts](src/server/services/reports.ts)): admissions, fee collection, payment modes, courses, batches and enquiries, worked out in the database (so they cover every record, not a screen's copy). A trainer gets their own batches and students; money reports need `reports.finance`, the enquiry report `enquiries.manage`; at most three years, start before end. `GET /api/v1/reports/<name>.csv?from=&to=` (60 an hour) sends a private CSV with a byte-order mark for Excel; one shared builder ([csv.ts](src/lib/csv.ts)) escapes cells starting with `=`, `+`, `-`, `@`, tab or CR in the browser and on the server. GraphQL `report(name, from, to)`, persisted as `Report`. The Reports page downloads from the server when the API is on.
- [x] Jobs ([jobs.ts](src/server/services/jobs.ts), each with a `jobRuns` lease): `daily-stats` (00:30 IST, yesterday's numbers into `dailyStats`, one document a day), `fee-reminders` (**daily** 10:00 IST instead of weekly, at most once a week per student and course and 100 a run, so a long list spreads over days; off with the fee-reminder message setting), `cleanup` (01:30 IST: uploads unfinished after a day with their files, Google sign-ins never completed after 30 days, failed messages after 90 days), `backup-export` (02:30 IST, every collection but short-lived codes as gzipped canonical EJSON plus a manifest in R2 under `backups/<date>/`; skipped without storage). `npm run db:restore -- --from=<folder> --db=<empty database>` restores a downloaded backup and builds the indexes (refuses the production database without `--into-production`). The outbox claim (one atomic update before sending) was already built in M3.
- [x] Settings → Messages shows each job's last run and status and today's email count against `EMAIL_DAILY_LIMIT` (amber from 90%); `GET /api/v1/admin/jobs` (`settings.manage`).
- [x] Also fixed: a trainer saw enquiry counts on the Reports page.
- [x] Tests: reports and jobs 11 (scope, money, pending payments left out, CSV injection, private download, GraphQL, daily stats on IST days, weekly limit per student, cleanup, backup and restore with dates kept, cron secret, job status for admins only).

**M8 · Hardening, internal security testing and performance (4–5 days)** — code parts built 2026-12-25; checklist, local scans, load tests and the security alerts done 2026-12-26. What's left needs the Preview deployment or is cut-over work.
- [x] Security headers on every page and API route ([securityHeaders.ts](src/lib/securityHeaders.ts), from `next.config.ts`): CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS on Vercel. The CSP has no nonces: nonces need every page rendered per request, which Partial Prerendering can't do, so scripts allow `'unsafe-inline'` as the Next.js guide says for that case. It still blocks other sites' scripts, plugins, `<base>` tricks, form posts elsewhere and framing. COOP is `same-origin-allow-popups` (not `same-origin`) because Razorpay's bank and UPI popups report back to the page. Report-only on Preview, enforced on Production and locally; `CSP_MODE` overrides. Chrome with the CSP enforced: M5 flow 14/14, M6 flow 13/13, 47/47 pages, no violation.
- [x] Permission matrix ([permission-matrix.test.ts](tests/integration/permission-matrix.test.ts)): reads every route file's `access` and calls each of the 180+ handlers as a visitor, student, trainer, front desk and admin: visitor 401, a role without the permission 403, a role with it let through. A route without the standard `handler({ access })` fails the test. CORS: no route sends CORS headers, so other sites can't read answers; writes are refused from other origins (since M0).
- [x] Bundle check in CI (`npm run bundle:check` after the build): fails if a server-only name (database, auth, Razorpay, R2, SMTP, cron secrets, `aws4fetch`, `nodemailer`, `graphql-yoga`) appears in browser JavaScript, or the browser JavaScript passes [bundle-budget.json](bundle-budget.json) (now 3.5 MB in 88 chunks, largest 425 KB).
- [x] API-only release candidate: with every flag on and `NEXT_PUBLIC_DEMO_MODE=false`, the browser keeps only the public catalogue and website between visits (no session, students, fees, attendance, staff or logs), an old saved copy is read for its public part only, and the portals wait for the server's copy before showing a page. Chrome: 28/28 (pages for visitor, front desk, trainer and student, none stuck loading, nothing personal in browser storage).
- [ ] Still to do at cut-over: the seed data in `src/data` (including demo quiz answers) is still in the browser bundle as the starting copy; drop it when the browser-only mode is retired.
- [ ] CORS review on Preview with the real domains.
- [x] ASVS 5.0 Level 2 checklist in [docs/security/asvs-l2.md](docs/security/asvs-l2.md): 90 rows, 79 Pass, 8 Partial (each with a reason), 2 Open, 1 N/A. Fails fixed the same day: sign-out now ends the session on the server (`revoked:<sessionId>` grant, checked on every write and within 5 minutes on reads); passwords have no composition rules and the common list now holds all 2,100 SecLists entries of 8+ characters (it had skipped pure-letter and pure-digit ones); email subjects are one line. **Open:** breached-password check (Have I Been Pwned range API, owner: developer before M9) and the R2 lifecycle rule for `backups/` (owner).
- [x] First scans on a local Preview-shaped build ([11 §4](docs/backend/11-vapt.md#first-local-run-26-dec-2026-m8)): ZAP spider + passive + active: no High, 3 Medium, all CSP and accepted; Nuclei: info only; graphql-cop: 12/12 as visitor and student (GraphiQL off on Preview). Still to do on the real Preview with `feta_lms_vapt`: the ZAP API scan with one signed-in context per role, in CI.
- [x] k6 load tests in [tests/load/](tests/load) (browse, student day, staff day, payment spike, live class) and `npm run db:seed -- --load-students=N` for load-test logins. Local run all within budget ([09 §6](docs/backend/09-testing.md#6-performance-and-load-tests)). The payment spike found a real problem: 50 payments at once aborted each other on the receipt counter (verify p95 2.45 s). Numbered transactions now wait in one line per process (`inLine: "numbers"`): p95 0.66 s, 0 aborts, receipts still gap-free. Still to do: the same run on Preview against Atlas Free, recording peak ops/s and connections.
- [x] Bundle-size check in CI (moved from M0): done, see the bundle check above.
- [x] Security and health alerts: hourly `security-alerts` cron ([security-alerts.ts](src/server/services/security-alerts.ts)) emails admins once a day per kind: sign-in failures, wrong codes, 403/429 spikes, bad webhook/checkout/cron signatures, database at 80% of `ATLAS_STORAGE_LIMIT_MB`, email at 80% of the daily cap, failed mail, failed or stopped jobs. Shown on Settings → Jobs.
- [ ] Owner set-up on Vercel and outside: an uptime checker on `https://learnatfeta.com/api/health`, Vercel spend limit and alerts, Atlas Free alerts (connections, ops/s), a log drain if 180-day logs are needed (CERT-In).
- [ ] At cut-over: remove the localStorage store and the demo-only controls (section 1), as the release candidate is already API-only.

**M9 · Independent penetration test, fixes and retest (6–9 days)**
- [ ] Brief the tester: scope, test accounts per role, VAPT database, rules of engagement ([11 §5](docs/backend/11-vapt.md#5-layer-3-manual-penetration-test-before-launch)).
- [ ] Tester runs 5–7 days on the release candidate; the developer fixes findings as they come in, each with a test that reproduces it.
- [ ] Retest by the tester; launch gate in [11 §6](docs/backend/11-vapt.md#6-severity-fix-times-and-the-launch-gate) met (zero open Critical/High).
- Developer time is about 3–5 days of fixes; the rest is the tester's time.

**M10 · Acceptance and launch (3–4 days)**
- [ ] Full regression, bug bash and user acceptance test with front desk, a trainer and the admin; bug gate: zero open P1/P2 ([09 §8](docs/backend/09-testing.md#8-quality-gates-no-known-bugs-at-launch)).
- [ ] Fresh production secrets; test accounts and VAPT database deleted; `NEXT_PUBLIC_DEMO_MODE=false`.
- [ ] Go-live checklist in [10 §5](docs/backend/10-deployment.md#5-go-live-checklist); open sign-in and registration in Production.
- [ ] Soft launch with one batch for a week, then all admissions.

**Total: about 42–55 working days** of developer time, plus the external tester's 5–7 days inside M9.

### Phase 5: after launch
- [ ] p95 budgets met in Vercel Observability for the first two weeks; no new P1/P2.
- [ ] Backups run daily; first quarterly restore drill done.
- [ ] Recurring security work from [11 §7](docs/backend/11-vapt.md#7-after-launch): weekly dependency review, nightly scans, quarterly access review, yearly penetration test.

---

## 6. Decisions (confirmed 22 Dec 2026)

1. **Backend stack:** Next.js API (Route Handlers inside this app) + MongoDB.
2. **Sign-in:** Phone OTP, WhatsApp OTP, Email OTP, and password.
3. **Payments:** Razorpay.
4. **Messages:** by configured provider. Email only when only SMTP is set up; also WhatsApp and SMS when those are set up.
5. **Front desk role:** registers students, handles enquiries, collects fees; no course, website, staff or settings edits.
6. **Practical due dates:** due date, "late" tag, reminders.
7. **GST invoice:** toggle and fields (GSTIN, HSN/SAC, tax split) in Admin → Settings.
8. **Student documents:** ID proof and photo at admission.
9. **Privacy (DPDP Act):** consent at registration; data export and deletion requests.
10. **File storage:** Cloudflare R2, one private S3-compatible bucket with presigned upload and download URLs.
11. **Money:** whole rupees everywhere; paise only for the Razorpay order.

### Backend plan decisions (confirmed 22 Dec 2026)

| # | Decision | What it means for the build |
|---|----------|-----------------------------|
| A | **Auth library: NextAuth (Auth.js v5).** Not Better Auth. | Uses `AUTH_SECRET`/`NEXTAUTH_SECRET` and `NEXTAUTH_URL` already in `.env`. JWT sessions, because password and OTP sign-in use Credentials providers. v5 is published under the npm `beta` tag: pin the exact version and watch its security advisories. ([06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)) |
| B | **Google sign-in for everyone.** | Existing students and staff sign in when their verified Google email matches. A new Google user gets a student account that becomes active after completing the registration profile at `/register/complete`. Staff accounts are never created by Google. |
| C | **API style:** REST (`/api/v1`) for writes and public reads; GraphQL (queries only) for read-heavy screens. | As in section 2. |
| D | **Hosting: Vercel Pro**, functions in the same region as the Atlas cluster. | Create the Atlas cluster first, then set the Vercel region to match. Pro is also needed for per-minute crons and commercial use. |
| E | **Database: MongoDB Atlas Free tier for now.** | 0.5 GB, 100 ops/s, 500 connections. Small pool, daily backup export to R2, logs with TTLs. Move to Flex or M10 when a trigger in [08](docs/backend/08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers) is hit. |
| F | **Email: Gmail SMTP for now.** | About 500 emails a day. The dispatcher caps sending at `EMAIL_DAILY_LIMIT`, sends OTP and receipts first, and alerts admins near the cap. A transactional provider comes in when daily volume nears ~500. ([07 §3](docs/backend/07-integrations-jobs.md#3-messages-email-whatsapp-sms)) |

### Plan audit decisions (confirmed 23 Dec 2026)

| # | Decision | What it means for the build |
|---|----------|-----------------------------|
| G | **Website registration verifies the contact first.** | Email is required for online registration (optional at the centre). A code goes to the email now, to the phone once SMS or WhatsApp is set up, and `/registrations` refuses a missing or wrong code. Centre registration by front desk is unchanged. ([04](docs/backend/04-rest-api.md#registration-enrolment-payments), [06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)) |
| H | **Admins sign in with a second step.** | After password or Google, an admin enters a code sent to their email before any admin route works. Front desk and trainers sign in as before. Uses the OTP code already planned; no new library or cost. ([06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)) |
| I | **An independent tester does the M9 penetration test.** | Not the developer who built the backend. Use a CERT-In empanelled auditor if a client, bank or insurer asks for a certificate. Budget 5–7 testing days plus a retest. ([11 §5](docs/backend/11-vapt.md#5-layer-3-manual-penetration-test-before-launch)) |
| J | **Front desk and trainers keep managing guest lectures** (`support.manage`, as `src/lib/permissions.ts` works today). | No permission change. The permission matrix tests that they can, and that students can't. |

### Domain (confirmed 26 Dec 2026)

| # | Decision | What it means for the build |
|---|---|---|
| K | **Production domain: `learnatfeta.com`**, with `www.learnatfeta.com` redirecting to it. | `src/lib/site.ts` holds the address (from `NEXT_PUBLIC_SITE_URL`, falling back to `https://learnatfeta.com`). Sitemap, robots, page metadata, the verify address printed on certificates and the welcome and receipt messages use it. Seeded admin and front desk logins and the sender default moved from `feta.academy` to `learnatfeta.com`. Domain, Google, Razorpay and R2 set-up steps: [10-deployment.md](docs/backend/10-deployment.md). |

---

## 7. Plan audit (23 Dec 2026)

Every plan file was checked line by line against the code (`src/services/*`, `src/lib/permissions.ts`, `src/lib/schemas/*`, `src/data/types.ts`, `next.config.ts`) and the Next.js 16 docs in `node_modules/next/dist/docs/`. What was wrong or missing, now fixed in the files named:

| Area | Problem found | Fixed in |
|------|---------------|----------|
| Race conditions | Last seat, last coupon use, refunds and quiz attempts could pass their limits when two requests arrive together | [03 §1, §4](docs/backend/03-database.md#4-data-rules), [07 §1](docs/backend/07-integrations-jobs.md#1-razorpay), [09](docs/backend/09-testing.md#1-layers) |
| Quiz time limit | A start endpoint existed but nowhere stored the start, and no client function called it | [03](docs/backend/03-database.md#learning), [04](docs/backend/04-rest-api.md#learning-student), section 1 |
| Ids | Seed docs with string ids mixed with new `ObjectId`s would break lookups | [02 §8](docs/backend/02-architecture.md#8-conventions) |
| Certificates | Verify codes came from a counter, so anyone could walk through every certificate | [02 §8](docs/backend/02-architecture.md#8-conventions), [03](docs/backend/03-database.md#classroom) |
| Google linking | An email typed wrongly by front desk could let a stranger take over that student account | [06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a) |
| Account enumeration, IP spoofing, mass assignment, CSV injection, file type tricks | Not covered | [06 §3–4](docs/backend/06-auth-security.md#4-input-output-and-web-security), [04](docs/backend/04-rest-api.md#uploads) |
| Duplicate messages | The `after()` send and the outbox cron could both send the same email; overlapping cron runs | [07 §3–4](docs/backend/07-integrations-jobs.md#3-messages-email-whatsapp-sms) |
| Webhooks | Razorpay events could be processed twice; the payment amount wasn't re-checked; `refund.failed` missing | [07 §1](docs/backend/07-integrations-jobs.md#1-razorpay) |
| Files | Upload keys depended on records not yet created; lifecycle rules and retention disagreed; files were addressed by raw R2 key | [07 §2](docs/backend/07-integrations-jobs.md#2-cloudflare-r2-files), [04](docs/backend/04-rest-api.md#uploads) |
| Missing endpoints and collections | Student ticket list, notifications list, announcements list, course content for editing, sign-out everywhere; `uploads`, `jobRuns`, `migrations`, `webhookEvents`, `authEvents` | [04](docs/backend/04-rest-api.md), [03](docs/backend/03-database.md#platform) |
| Next.js 16 | Cache Components is on, so `dynamic`/`revalidate` exports are refused and static GET handlers would be prerendered at build (touching the database) | [02 §6, §8](docs/backend/02-architecture.md#8-conventions) |
| CDN | `revalidateTag` doesn't empty the CDN, so a 5-minute `s-maxage` delayed admin edits | [04](docs/backend/04-rest-api.md), [08](docs/backend/08-performance-cost.md#2-speed-layer-by-layer) |
| Switch-over | Switching areas one by one in Production would have mixed browser and server data for real students | [10 §4](docs/backend/10-deployment.md#4-switching-the-app-from-browser-data-to-the-api) |
| M0 build (23 Dec 2026) | The seed's live watch logs keep one record per visit, so the planned unique index (one per student and session) failed | Seed folds visits into one record with summed `minutes`; [03](docs/backend/03-database.md#1-collections-and-indexes) |
| M0 build | Index fields that don't exist: `assessments.batchId`, `guestLectures.date`; `lessonProgress.courseId` and `submissions.batchId` missing | Indexes on `courseId` and `scheduledDate`; the seed adds the two fields; [03](docs/backend/03-database.md#1-collections-and-indexes) |
| M0 build | "Unique sparse" email/receipt indexes would reject the second record with an empty string | Unique indexes with a partial filter `{ $gt: "" }` |
| M0 build | `.env` names the production database (`feta_lms`) for local work | Seed refuses it; switch `.env` to `feta_lms_dev` (M0, owner) |
| Testing | Shared Preview database made parallel pull requests break each other; no race, parity or coverage gates; no VAPT | [09 §7–8](docs/backend/09-testing.md#8-quality-gates-no-known-bugs-at-launch), [11](docs/backend/11-vapt.md) |
| Numbers that disagreed between files | Speed goals, pool size, `maxDuration`, activity-log retention, backup retention, the permission table (guest lectures, trainer uploads, quiz resets) | [02](docs/backend/02-architecture.md), [03](docs/backend/03-database.md), [08](docs/backend/08-performance-cost.md), section 4 |
| Receipts | Numbers restarted each calendar year; Indian receipts and GST invoices run by financial year | [03](docs/backend/03-database.md#platform) |
| Security logs | Vercel keeps runtime logs only briefly; no place for sign-in and permission events | `authEvents` (180 days) in [03](docs/backend/03-database.md#platform), [11 §8](docs/backend/11-vapt.md#8-incident-response-and-breach-reporting) |
