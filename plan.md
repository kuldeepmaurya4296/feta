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
| `admin/courses`, `admin/courses/[id]`, `CourseForm`, `ModuleForm`, `LessonForm`, `CurriculumStudio`, `QuizManagerDialog`, `CategoryManager`, `LevelManager`, `SyllabusEditor` | course, module, lesson, quiz, category, level and syllabus edits | `catalogue` |
| `admin/batches`, `admin/batches/[id]` | batch edits, holidays, notices, attendance, lesson and unlock-rule edits | `people`, `attendance`, `catalogue` |
| `admin/attendance` | `setAttendanceStatus`, `markAllPresent` | `attendance` |
| `LiveSessionsPanel` | schedule, edit, delete, finalise live classes | `live` |
| `admin/students`, `admin/students/[id]` | student edits, notes, delete, enrol, quiz reset, certificate grade/revoke | `people`, `enrollment`, `learning`, `certificates` |
| `admin/fees` | `updateFeePayment`, `deleteFeePayment`, `logFeeReminder` | `payments` |
| `admin/faculty/[id]`, `FacultyForm`, `DeleteFacultyDialog` | trainer edits and assignments | `people` |
| `admin/assessments` | assessment edits and grading | `certificates` |
| `admin/guest-lectures` | guest lectures, support ticket replies | `people`, `learning` |
| `admin` (dashboard) | `addAnnouncement` | `people` |
| `admin/website`, `LandingContentForm` | website content edits | `website` |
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

**M0 · Foundations (2–3 days)**
- [ ] Set up Development / Preview / Production values in Vercel ([01](docs/backend/01-env-review.md)). (`.env*` is ignored in git again, done 22 Dec 2026.)
- [ ] Atlas: two projects with one **Free** cluster each (Production; Development + Preview), both in the region the Vercel functions will use. `MONGODB_MAX_POOL_SIZE=5`. Run one test transaction on the Free cluster to prove multi-document transactions work there (payments rely on them).
- [ ] Install: `mongodb`, `@vercel/functions`, `next-auth@beta` (Auth.js v5, exact version pinned), `aws4fetch`, `nodemailer`, `sanitize-html`, `server-only`; dev: `vitest`, `mongodb-memory-server`.
- [ ] `src/server/env.ts` (zod), `db/client.ts`, `db/collections.ts`, `db/indexes.ts`, `db/counters.ts`, `db/seed.ts`, `http/handler.ts`, `http/errors.ts`, `http/rate-limit.ts`, `src/services/http.ts`.
- [ ] `/api/health`; `npm run db:seed`, `db:indexes`, `db:migrate` scripts.
- [ ] CI: lint, typecheck, Vitest unit + integration (move today's 15 tests), build, bundle-size check; Playwright against Preview, one database per pull request.
- [ ] Security from day one: Semgrep, gitleaks (CI + pre-commit), `npm audit` + OSV-Scanner, Dependabot, GitHub secret scanning with push protection; ZAP baseline on every Preview; threat model written ([11 §2](docs/backend/11-vapt.md#2-what-we-protect-threat-model)).
- [ ] Handler wrapper with strict zod, `ipAddress()` for the client IP, Origin check on writes, `authEvents` logging; test that `next build` works with no database variables set.
- [ ] Vercel **Pro** project, function region matching the Atlas cluster (decision D), Fluid compute on.

**M1 · Auth and sessions (5–6 days)**
- [ ] NextAuth (Auth.js v5) in `src/server/auth/`: handlers at `/api/auth/[...nextauth]`, `session: { strategy: "jwt" }` (required by Credentials providers), no database adapter: our code owns the `users` collection ([06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)).
- [ ] Credentials providers: `password` (email, phone or roll number + scrypt hash) and `otp` (code from `otpCodes`; email now, WhatsApp/SMS when keys exist). `POST /api/v1/auth/otp/request` sends the code.
- [ ] Google provider for everyone (decision B): verified email only; links an existing student or staff user by email; otherwise creates a `pending_profile` student who completes `/register/complete` → `POST /api/v1/me/complete-profile` (Student record + roll number). Staff are never created by Google. Stale pending users are deleted after 30 days.
- [ ] JWT holds role, ids, status and `tokenVersion`; re-checked against `users` every 5 minutes and on every admin or money write, so disabling an account or changing a password ends sessions. Staff 1 day, students `SESSION_TTL_DAYS`.
- [ ] Reset and change password; `proxy.ts` redirect for `/admin`, `/student` and pending profiles; `src/server/rbac.ts` with trainer batch scope.
- [ ] OTP and sign-in rate limits; same answer for unknown accounts (no enumeration); OTP HMAC; scrypt with a versioned format; common-password check.
- [ ] Google linking asks for an OTP first when the account's email was never verified ([06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)); `auth.signOutEverywhere`; admin second step (decision H): `secondStepPending` in the JWT, `/auth/second-step/request` and `/verify`, `/login/verify` redirect in `proxy.ts` ([06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)).
- [ ] Security tests for API2 (authentication) and the `/login?next=` redirect.
- [ ] Switch `src/services/auth.ts` (`signIn("password" | "otp" | "google")` from `next-auth/react`); tests from [09 §4 Auth](docs/backend/09-testing.md#4-key-scenarios-to-cover).

**M2 · Catalogue, website and uploads (3–4 days)**
- [ ] Public GETs (`/website`, `/courses`, `/categories`, `/levels`, `/certificates/verify`) with `use cache` + tags + CDN headers.
- [ ] Course, module, lesson, quiz, category, level, syllabus and website edits with `revalidateTag`.
- [ ] R2: presign (size and type bound into the URL) / complete (first-bytes check) / download by upload id; `uploads` collection; `uploadAdapter.ts` `r2` provider; bucket CORS and lifecycle.
- [ ] Security tests for file uploads (dangerous types, other students' files) and for XSS in course and website text.
- [ ] Switch `catalogue` and `website` services and move the admin course and website screens off the store (section 1 table).

**M3 · Registration, enrolment and payments (5–7 days)**
- [ ] `/registrations` (contact code checked in the request, decision G; post-registration sign-in token), `/students`, `/enrollments`, batch assignment, seat checks with `seatsTaken`, counters for roll numbers.
- [ ] Razorpay order → verify (fetch and compare the payment) → webhook (event ids once) → reconcile cron; auto-capture on; idempotency keys with body hash; transactions.
- [ ] Centre payments, edits, deletes, refunds (conditional `refundedAmount`, Razorpay refund API, `refund.failed`), coupons with conditional usage limits, GST receipts with financial-year numbering.
- [ ] Race tests (last seat, last coupon, double refund, webhook + verify together) and money property tests with fast-check.
- [ ] Outbox + email dispatcher (registration, receipt) over Gmail SMTP with the daily cap and priorities ([07 §3](docs/backend/07-integrations-jobs.md#3-messages-email-whatsapp-sms)), and the `outbox` cron.
- [ ] Switch `enrollment` and `payments` services and the fees screens.

**M4 · Learning (5–6 days)**
- [ ] Lesson content gate, progress, steps, bookmarks, notes, notifications read.
- [ ] Quiz start/submit with server grading, `deadlineAt` and one open attempt per student (partial unique index); attempts store answers; review rules; `learning.startQuiz`.
- [ ] Security tests: quiz answers never in a student response; locked module and certificate claim refused; double submit counted once.
- [ ] Practicals with R2 files, due dates and late flag; certificate claim; support tickets; profile, ID proof, privacy requests.
- [ ] GraphQL endpoint (Yoga + Pothos + DataLoader + limits + persisted operations, batching off, 120 operations a minute per user) with `me`, `myCourse`, `myFees`.
- [ ] Switch `learning` service and the student pages to these queries.

**M5 · Classroom (4–5 days)**
- [ ] Attendance (day grid, bulk mark), holidays, live sessions, join/leave, `live-reminders` and `live-finalize` crons.
- [ ] Announcements, practical review queue and reminders (`practical-reminders` cron), assessments and grading, staff certificate issue/revoke, guest lectures.
- [ ] GraphQL `batch` workspace.
- [ ] Switch `attendance`, `live`, `certificates` services and the batch and attendance screens.
- [ ] Security tests: a trainer can't act on another trainer's batch (REST and GraphQL); random certificate verify codes; verify endpoint rate limit.

**M6 · People, settings and admin (3–4 days)**
- [ ] Students list and edits, documents, consent, module overrides, quiz resets; faculty; batches; staff accounts.
- [ ] Enquiries, privacy requests (export, deletion incl. R2 objects), activity log, message log, academy/billing/notification settings.
- [ ] GraphQL `dashboard` and `student` (Student 360).
- [ ] Switch `people` and `settings` services and the remaining admin screens.
- [ ] Security tests: mass assignment on every PATCH; front desk refused on admin-only routes; privacy export only to the owner; deletion removes R2 files.

**M7 · Reports and remaining jobs (2–3 days)**
- [ ] `daily-stats` cron and `dailyStats` collection; GraphQL `report`; streamed CSV downloads with CSV-injection escaping.
- [ ] `fee-reminders`, `cleanup` (incl. stale `pending_profile` users and pending uploads), `backup-export` (daily, every collection, while on Atlas Free) crons; `jobRuns` leases and status on Settings → Messages; outbox claim so no message is sent twice.

**M8 · Hardening, internal security testing and performance (4–5 days)**
- [ ] Security headers and CSP (report-only on Preview, then enforced); CORS; full permission matrix for every route and role.
- [ ] ASVS 5.0 Level 2 checklist in `docs/security/asvs-l2.md`, every item marked; fix every failed item.
- [ ] ZAP full API scan (all roles) + graphql-cop + Nuclei on `feta_lms_vapt`; no High alerts left ([11 §4](docs/backend/11-vapt.md#4-layer-2-automated-scanning)).
- [ ] Load tests (k6) at admission-day volume; fix any route over budget ([08 §1](docs/backend/08-performance-cost.md#1-budgets)).
- [ ] Monitoring, uptime check, spend limits and alerts, including Atlas Free usage (storage, connections, ops/s), the daily email count, and security alerts (sign-in failures, 403/429 spikes, bad webhook signatures).
- [ ] Remove the localStorage store and the demo-only controls (section 1) on Preview; the release candidate is now API-only.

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
| Testing | Shared Preview database made parallel pull requests break each other; no race, parity or coverage gates; no VAPT | [09 §7–8](docs/backend/09-testing.md#8-quality-gates-no-known-bugs-at-launch), [11](docs/backend/11-vapt.md) |
| Numbers that disagreed between files | Speed goals, pool size, `maxDuration`, activity-log retention, backup retention, the permission table (guest lectures, trainer uploads, quiz resets) | [02](docs/backend/02-architecture.md), [03](docs/backend/03-database.md), [08](docs/backend/08-performance-cost.md), section 4 |
| Receipts | Numbers restarted each calendar year; Indian receipts and GST invoices run by financial year | [03](docs/backend/03-database.md#platform) |
| Security logs | Vercel keeps runtime logs only briefly; no place for sign-in and permission events | `authEvents` (180 days) in [03](docs/backend/03-database.md#platform), [11 §8](docs/backend/11-vapt.md#8-incident-response-and-breach-reporting) |
