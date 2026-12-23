# FETA LMS

Learning management system for FETA (Fakhri eCommerce Training Academy): website and admissions, an admin panel for staff, and a student panel for classroom, live and recorded courses.

**Status:** the frontend is complete and runs entirely in the browser. Data starts from `src/data/` and changes are saved in `localStorage`. There is no backend yet. [plan.md](plan.md) describes the backend work (Next.js API route handlers + MongoDB, Razorpay, OTP sign-in).

## Run it

```bash
npm install
cp .env.example .env.local   # only NEXT_PUBLIC_DEMO_MODE and NEXT_PUBLIC_SITE_URL are used today
npm run dev                  # http://localhost:3000
```

| Script | What it does |
| :--- | :--- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint (includes the React Compiler rules) |
| `npm test` | Unit tests for the rules in `src/lib` (Node's test runner) |
| `npm run test:e2e` | Browser tests in `e2e/` (Playwright, uses the Chrome installed on the machine). Run `npm run build` first. |

## Demo sign-ins

Every seed account uses the password `feta@123`. One-time codes are shown in a toast while demo mode is on. After the password, the admin also enters a code sent to their email (`/login/verify`); the demo account switch skips it. Online registration asks for a code sent to the student's email before the account is created.

| Role | Sign in with | Can do |
| :--- | :--- | :--- |
| Admin | `admin@feta.academy` | Everything |
| Front desk | `frontdesk@feta.academy` | Admissions, enquiries, fees, students. No courses, website, staff or settings. |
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
- This Next.js version has breaking changes (see `AGENTS.md`). Read `node_modules/next/dist/docs/` before writing Next-specific code. For example, `middleware.ts` is now `proxy.ts`.
