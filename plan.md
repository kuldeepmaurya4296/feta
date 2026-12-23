# FETA LMS: remaining work and backend plan

Updated 22 Dec 2026. Phases 1–3 (clean-up, missing screens, service layer, schemas, browser tests) are finished and removed from this plan. Every screen exists and runs on browser data; see [README.md](README.md) for how the code is organised.

What is left: a small frontend tidy-up (section 1), then the backend: REST + GraphQL APIs as serverless functions on Vercel, MongoDB Atlas, Razorpay, Cloudflare R2 and messaging (sections 2–5), then launch.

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
| [09-testing.md](docs/backend/09-testing.md) | Unit, integration, permission matrix, contract, E2E, load and security tests; CI |
| [10-deployment.md](docs/backend/10-deployment.md) | Vercel setup, `vercel.json` (regions, crons), release flow, switch-over, go-live checklist |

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

### Demo-only controls to remove once the backend is live

All of these are hidden when `NEXT_PUBLIC_DEMO_MODE=false`. Delete them in Phase 4.

| What | Where |
|------|-------|
| "Signed in as (demo)" account switch and the Admin/Student portal switch | `AppShell.tsx` |
| Backup, Restore and Reset buttons | `AppShell.tsx`, `exportStateJson` / `importStateJson` / `resetDemoData` |
| Shared demo password (`feta@123`), quick-fill sign-ins, one-time code shown in a toast | `src/app/login/page.tsx`, `src/lib/demoAuth.ts`, `src/context/slices/auth.ts` |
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
| Testing | Vitest unit + integration on an in-memory MongoDB replica set, permission matrix, Playwright on Preview, k6 load tests | [09](docs/backend/09-testing.md) |

### What only the server can finish

The screens for these exist. The server must store the data and enforce the rules.

1. **Sign-in and sessions:** password hashes, OTP sending, expiry and limits, httpOnly JWT session cookie, sign-out, Google sign-in with profile completion for new users.
2. **Roles on the server:** every request checks role and ownership (student = own data, trainer = assigned batches), using `src/lib/permissions.ts`.
3. **Payments:** Razorpay orders, signature checks, webhook, receipt numbers made by the server.
4. **File storage:** R2 presigned uploads and downloads; replace `src/lib/uploadAdapter.ts`'s local preview.
5. **Quiz grading:** answers stay on the server; time limit checked from a server start time; attempts store chosen answers.
6. **Messages:** real delivery by configured providers, retried from the outbox.
7. **Records the server writes:** activity log, message log, report figures, refunds, privacy request outcomes.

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

---

## 4. Who can use what (summary)

Full endpoint list: [04-rest-api.md](docs/backend/04-rest-api.md). `R` = read, `W` = create, edit or delete, `own` = only their own records, `—` = no access.

| Resource | Public | Student | Trainer | Front Desk | Admin |
|----------|--------|---------|---------|------------|-------|
| Auth (login, OTP, reset, me, logout) | W | W | W | W | W |
| Courses, modules, lessons (published) | R (no lesson content, only free previews) | R (full content of enrolled courses) | R (assigned courses) | R | W |
| Quizzes | — | R (questions only) / submit attempt | R | — | W |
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
| Guest lectures | — | R | R | R | W |
| Enquiries | W (contact form) | — | — | R/W | W |
| Website content (home text, reels, FAQs, roadmap) | R | R | — | — | W |
| Settings, coupons, staff accounts | — | — | — | — | W |
| Privacy requests | — | W own (export, deletion) | — | — | W |
| Uploads (signed upload URL) | — | W (practicals, photo, ID proof) | W | W (student photo, ID proof) | W |
| Reports, activity log | — | — | R own batches | R (fee/enquiry reports) | R |

---

## 5. Work plan

Keep the current look and page structure: small changes in place, no redesign. Estimates are for one full-time developer and are rough.

### Phase 4: build the backend

Each milestone ends with: endpoints built, their tests green (definition of done in [09 §3](docs/backend/09-testing.md#3-what-every-endpoint-must-have-definition-of-done)), the matching client services switched from the browser store to the API, and Playwright passing on the Preview deployment.

**M0 · Foundations (2–3 days)**
- [ ] Set up Development / Preview / Production values in Vercel ([01](docs/backend/01-env-review.md)). (`.env*` is ignored in git again, done 22 Dec 2026.)
- [ ] Atlas: two projects with one **Free** cluster each (Production; Development + Preview), both in the region the Vercel functions will use. `MONGODB_MAX_POOL_SIZE=5`. Run one test transaction on the Free cluster to prove multi-document transactions work there (payments rely on them).
- [ ] Install: `mongodb`, `@vercel/functions`, `next-auth@beta` (Auth.js v5, exact version pinned), `aws4fetch`, `nodemailer`, `sanitize-html`, `server-only`; dev: `vitest`, `mongodb-memory-server`.
- [ ] `src/server/env.ts` (zod), `db/client.ts`, `db/collections.ts`, `db/indexes.ts`, `db/counters.ts`, `db/seed.ts`, `http/handler.ts`, `http/errors.ts`, `http/rate-limit.ts`, `src/services/http.ts`.
- [ ] `/api/health`; `npm run db:seed`, `db:indexes`, `db:migrate` scripts.
- [ ] CI: lint, typecheck, Vitest unit + integration (move today's 15 tests), build, bundle-size check; Playwright against Preview.
- [ ] Vercel **Pro** project, function region matching the Atlas cluster (decision D), Fluid compute on.

**M1 · Auth and sessions (5–6 days)**
- [ ] NextAuth (Auth.js v5) in `src/server/auth/`: handlers at `/api/auth/[...nextauth]`, `session: { strategy: "jwt" }` (required by Credentials providers), no database adapter: our code owns the `users` collection ([06 §1](docs/backend/06-auth-security.md#1-sign-in-nextauth--authjs-v5-decision-a)).
- [ ] Credentials providers: `password` (email, phone or roll number + scrypt hash) and `otp` (code from `otpCodes`; email now, WhatsApp/SMS when keys exist). `POST /api/v1/auth/otp/request` sends the code.
- [ ] Google provider for everyone (decision B): verified email only; links an existing student or staff user by email; otherwise creates a `pending_profile` student who completes `/register/complete` → `POST /api/v1/me/complete-profile` (Student record + roll number). Staff are never created by Google. Stale pending users are deleted after 30 days.
- [ ] JWT holds role, ids, status and `tokenVersion`; re-checked against `users` every 5 minutes and on every admin or money write, so disabling an account or changing a password ends sessions. Staff 1 day, students `SESSION_TTL_DAYS`.
- [ ] Reset and change password; `proxy.ts` redirect for `/admin`, `/student` and pending profiles; `src/server/rbac.ts` with trainer batch scope.
- [ ] OTP and sign-in rate limits.
- [ ] Switch `src/services/auth.ts` (`signIn("password" | "otp" | "google")` from `next-auth/react`); tests from [09 §4 Auth](docs/backend/09-testing.md#4-key-scenarios-to-cover).

**M2 · Catalogue, website and uploads (3–4 days)**
- [ ] Public GETs (`/website`, `/courses`, `/categories`, `/levels`, `/certificates/verify`) with `use cache` + tags + CDN headers.
- [ ] Course, module, lesson, quiz, category, level, syllabus and website edits with `revalidateTag`.
- [ ] R2: presign / complete / file download; `uploadAdapter.ts` `r2` provider; bucket CORS and lifecycle.
- [ ] Switch `catalogue` and `website` services and move the admin course and website screens off the store (section 1 table).

**M3 · Registration, enrolment and payments (5–7 days)**
- [ ] `/registrations`, `/students`, `/enrollments`, batch assignment, seat checks, counters for roll numbers.
- [ ] Razorpay order → verify → webhook → reconcile cron; idempotency keys; transactions.
- [ ] Centre payments, edits, deletes, refunds (Razorpay refund API), coupons with usage limits, GST receipts.
- [ ] Outbox + email dispatcher (registration, receipt) over Gmail SMTP with the daily cap and priorities ([07 §3](docs/backend/07-integrations-jobs.md#3-messages-email-whatsapp-sms)), and the `outbox` cron.
- [ ] Switch `enrollment` and `payments` services and the fees screens.

**M4 · Learning (5–6 days)**
- [ ] Lesson content gate, progress, steps, bookmarks, notes, notifications read.
- [ ] Quiz start/submit with server grading and time limit; attempts store answers; review rules.
- [ ] Practicals with R2 files, due dates and late flag; certificate claim; support tickets; profile, ID proof, privacy requests.
- [ ] GraphQL endpoint (Yoga + Pothos + DataLoader + limits + persisted operations) with `me`, `myCourse`, `myFees`.
- [ ] Switch `learning` service and the student pages to these queries.

**M5 · Classroom (4–5 days)**
- [ ] Attendance (day grid, bulk mark), holidays, live sessions, join/leave, `live-reminders` and `live-finalize` crons.
- [ ] Announcements, practical review queue and reminders (`practical-reminders` cron), assessments and grading, staff certificate issue/revoke, guest lectures.
- [ ] GraphQL `batch` workspace.
- [ ] Switch `attendance`, `live`, `certificates` services and the batch and attendance screens.

**M6 · People, settings and admin (3–4 days)**
- [ ] Students list and edits, documents, consent, module overrides, quiz resets; faculty; batches; staff accounts.
- [ ] Enquiries, privacy requests (export, deletion incl. R2 objects), activity log, message log, academy/billing/notification settings.
- [ ] GraphQL `dashboard` and `student` (Student 360).
- [ ] Switch `people` and `settings` services and the remaining admin screens.

**M7 · Reports and remaining jobs (2–3 days)**
- [ ] `daily-stats` cron and `dailyStats` collection; GraphQL `report`; streamed CSV downloads.
- [ ] `fee-reminders`, `cleanup` (incl. stale `pending_profile` users), `backup-export` (daily, every collection, while on Atlas Free) crons; `jobRuns` status on Settings → Messages.

**M8 · Hardening and performance (3–4 days)**
- [ ] Security headers and CSP; full permission matrix; ZAP baseline scan.
- [ ] Load tests (k6) at admission-day volume; fix any route over budget ([08 §1](docs/backend/08-performance-cost.md#1-budgets)).
- [ ] Monitoring, uptime check, spend limits and alerts, including Atlas Free usage (storage, connections, ops/s) and the daily email count.

**M9 · Switch-over (2 days)**
- [ ] Remove the localStorage store and the demo-only controls (section 1); `NEXT_PUBLIC_DEMO_MODE=false`.
- [ ] Go-live checklist in [10 §5](docs/backend/10-deployment.md#5-go-live-checklist).

**Total: about 34–44 working days.**

### Phase 5: launch checks
- [ ] Browser tests (`npm run test:e2e`) pass against Production-like Preview.
- [ ] Permission tests: a student can't read another student's data; a trainer can't open another trainer's batch.
- [ ] Load test passed; p95 budgets met in Vercel Observability for a week.
- [ ] Backups, restore drill, error logging and uptime checks in place.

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
