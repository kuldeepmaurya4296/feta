# FETA LMS

Live site: **https://learnatfeta.com** (`www.learnatfeta.com` redirects to it). Set-up steps: [docs/backend/10-deployment.md](docs/backend/10-deployment.md).

Learning management system for FETA (Fakhri eCommerce Training Academy): website and admissions, an admin panel for staff, and a student panel for classroom, live and recorded courses.

**Status:** the frontend is complete and runs entirely in the browser. Data starts from `src/data/` and changes are saved in `localStorage`. The backend is being built in `src/server/` (M0, foundations, is done: database layer, API wrapper, `/api/health`, tests and CI; M1, sign-in, is done: NextAuth with password, one-time code and Google, the admin email code, password reset and change, and `src/proxy.ts`; M2, courses, website and uploads, is done: public cached reads, admin edits, certificate check, Cloudflare R2 uploads; M3, registration and payments, is done: website and centre registration, enrolment and batches with seat counts, Razorpay order, verify, webhook and reconcile, centre payments, refunds, coupons, receipts and the email outbox; M4, student learning, is done: lesson gate, progress, quizzes graded on the server, practicals, doubts, profile, certificate claim, and GraphQL `me`, `myCourse` and `myFees` at `/api/graphql`; M5, the classroom, is done: attendance, live classes with watch time and automatic attendance, notices, guest lectures, practical review, assessments, certificates, and GraphQL `batch`; M6, people, settings and admin, is done: student editing, ID proof, consent and deletion, batches, trainers, staff logins, enquiries, settings, privacy requests and data download, and GraphQL `dashboard` and `student`; M7, reports and jobs, is done: reports and CSV downloads from the server, GraphQL `report`, daily numbers, daily fee reminders, clean-up and a daily backup to R2 with `npm run db:restore`; M8 is done except what needs the Preview deployment: security headers and CSP, a permission test for every route and role, a bundle check in CI, an API-only mode that keeps nothing personal in the browser, the ASVS 5.0 Level 2 checklist ([docs/security/asvs-l2.md](docs/security/asvs-l2.md)), first ZAP, Nuclei and graphql-cop scans, k6 load tests in `tests/load/` (`npm run db:seed -- --load-students=N` makes their logins), and an hourly security and health email to admins). Turn on the API-only mode with every `NEXT_PUBLIC_API_*` flag and `NEXT_PUBLIC_DEMO_MODE=false`. Sign-in uses the API only when `NEXT_PUBLIC_API_AUTH=true`, courses, the website and uploads only when `NEXT_PUBLIC_API_CATALOGUE=true` as well, registration and payments only when `NEXT_PUBLIC_API_PAYMENTS=true` on top of both (set `RAZORPAY_FAKE=true` to pay with a pretend gateway outside Production), and a student's lessons, progress, quizzes, practicals, doubts, profile and certificate claim only when `NEXT_PUBLIC_API_LEARNING=true` on top of all three, and the fees and progress screens read GraphQL only when `NEXT_PUBLIC_API_GRAPHQL=true` as well, and attendance, live classes, notices, guest lectures, practical review, grades and certificates go through the API only when `NEXT_PUBLIC_API_CLASSROOM=true` on top of `NEXT_PUBLIC_API_LEARNING`, and student editing, batches, trainers, staff logins, enquiries, settings and privacy requests go through the API only when `NEXT_PUBLIC_API_ADMIN=true` on top of that (Development and Preview; seed the database first with `npm run db:seed`); otherwise, and for everything else, the app runs on browser data. [plan.md](plan.md) describes the backend work (Next.js API route handlers + MongoDB, Razorpay, OTP sign-in).

## Run it

```bash
npm install
cp .env.example .env.local   # pages use only NEXT_PUBLIC_*; the database scripts and /api/health use MONGODB_*
npm run dev                  # http://localhost:3000
```

| Script | What it does |
| :--- | :--- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint (includes the React Compiler rules) |
| `npm test` | Unit tests (`tests/unit`, Vitest): rules, schemas, password hashes, env, counters |
| `npm run test:integration` | API and database tests (`tests/integration`) on an in-memory MongoDB replica set. The first run downloads a MongoDB binary. |
| `npm run typecheck` | TypeScript check |
| `npm run db:status` / `db:indexes` / `db:seed` / `db:migrate` | Database tasks (`scripts/db.ts`). Read `.env.local` then `.env`. `db:seed -- --reset` drops the database first; `--db=name` picks another database. Seeding refuses the production database `feta_lms`. |
| `npm run test:e2e` | Browser tests in `e2e/` (Playwright, uses the Chrome installed on the machine). Run `npm run build` first. |

## Demo sign-ins

Every seed account uses the password `feta@123`. One-time codes are shown in a toast while demo mode is on. After the password, the admin also enters a code sent to their email (`/login/verify`); the demo account switch skips it. Online registration asks for a code sent to the student's email before the account is created.

| Role | Sign in with | Can do |
| :--- | :--- | :--- |
| Admin | `admin@learnatfeta.com` | Everything |
| Front desk | `frontdesk@learnatfeta.com` | Admissions, enquiries, fees, students. No courses, website, staff or settings. |
| Trainer | `abdul.quadir@feta.example` | Own batches: attendance, practical reviews, assessments |
| Student | Roll number, e.g. `FETA-2026-001` | Own courses, fees, certificates, profile |

`NEXT_PUBLIC_DEMO_MODE=false` hides the demo helpers: the "Signed in as" switch, quick-fill sign-ins, demo codes, Backup/Restore/Reset and the simulated payment failure.

## How the code is organised

```text
src/
├── app/            Pages: website, /admin/*, /student/*
├── components/     layout (AppShell, nav, route guard), admin, student, shared, ui
├── services/       What pages call to read or change data. One module per area.
├── context/        LMSContext: the browser store (state, localStorage, slices/)
├── data/           Seed collections shaped like MongoDB documents (types.ts is the model)
├── server/         Backend only (every file imports "server-only"): env, db (client, collections, indexes,
│                   counters, seed), http (handler wrapper, errors, rate limits), auth, log
├── app/api/        Route handlers: /api/health now, /api/v1/* as each milestone lands
├── hooks/          useAction (pending/error/sign-in redirect), useServiceData (loading/error/retry), …
└── lib/
    ├── schemas/        zod schemas: forms use them now, the API will use the same ones
    ├── permissions.ts  roles and what each may do (can, canOpenAdminPath)
    ├── learningRules.ts unlock, quiz and certificate rules
    ├── result.ts       Result<T> and error codes shared by services and the API
    └── …               money, GST, ids, uploads, messaging, validation
```

### Data flow

```text
page ──► useServices() ──► service (checks role + zod) ──► store (today)
                                                     └──► fetch("/api/…") (later)
```

- Services return `Promise<Result<T>>` and check the permission and input first, as the API will.
- Students act only on themselves: student services take no student id.
- The quiz service sends questions without answers and grades the attempt itself. The correct answers come back only after a pass or the last attempt.
- Prices are worked out from the course and coupon, never taken from the page.
- Money is in whole rupees. Only the Razorpay order will be in paise.

Main flows already go through services: sign-in, registration, checkout and payments, quizzes, practicals, certificates, live classes, enquiries, profile, privacy requests, settings, staff, coupons, refunds and the activity log. Admin editing screens (courses, batches, website, attendance and similar) still call the store directly. plan.md lists them, and each one moves when its API is ready.

## Things to know

- Changing anything in `src/data/` resets the saved browser data on the next load, because the app compares a hash of the seed data.
- Uploaded images and small PDFs (ID proofs, practical files) are kept as data URLs in the browser. Uploaded videos and large files last only until the page is reloaded, so use links for those until storage is connected.
- While saved data loads, the shell keeps the page mounted but hidden. A page that redirects based on data must wait for `hydrated` from `useLMS()`.
- Every API route uses `handler()` from `src/server/http/handler.ts`, which checks the origin, sign-in, permission, input and rate limits the same way everywhere. Route files hold no business logic.
- Security checks run in CI (`.github/workflows/security.yml`). Turn on the gitleaks pre-commit hook once per clone: `git config core.hooksPath .githooks`. The threat model is in `docs/security/threat-model.md`.
- This Next.js version has breaking changes (see `AGENTS.md`). Read `node_modules/next/dist/docs/` before writing Next-specific code. For example, `middleware.ts` is now `proxy.ts`.
