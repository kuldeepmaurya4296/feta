# FETA LMS: plan to finish the frontend and prepare for the backend

Audit date: 22 Dec 2026, on commit `deecd43` (Next 16.5, React 19, 37k lines in `src/`).

> **Progress, 22 Dec 2026:** Phases 1–3 are done (frontend only, no backend code). Sections 1–3 below describe the app as it was at the audit. Section 7 shows what was done and what is left. The next step is Phase 4, the backend.

## 1. Where the app stands

The app works end to end as a demo, all inside one browser:

- **Public site:** home, course catalogue, course page, registration, contact, certificate verify, legal pages.
- **Student panel:** home, my courses, explore, lesson player, quiz, progress, library, attendance, fees, certificates, support, profile.
- **Admin panel:** dashboard, batches, students, faculty, attendance, fees, courses, practicals, assessments, guests and support, website content.

How it is built today:

- All data lives in one store, `src/context/LMSContext.tsx`: 2,700 lines, about 30 collections and 122 actions.
- 69 files read and write the store directly through `useLMS()`.
- The store is seeded from `src/data/*` and saved to the browser's localStorage.
- Learning rules sit in shared files: `src/lib/learningRules.ts` and `src/data/lookup.ts`.
- The build, type check, lint and 15 unit tests pass.

**The main gap:** everything a server must own is done in the browser today. That covers sign-in, permissions, quiz grading, payments, file storage, and roll, receipt and certificate numbers. Anyone can open `/admin`, any password works, and the quiz answers are part of the data sent to the browser.

---

## 2. What the app does not need (14 items)

### Demo-only controls: remove when real sign-in arrives (6)

| # | What | Where | Action |
|---|------|-------|--------|
| 1 | Admin / Student switch in the header | `AppShell.tsx` (`showDemoSwitcher`) | Remove. A user's role comes from their account. |
| 2 | "Viewing as (demo)" trainer and student picker | `AppShell.tsx`, `adminViewerId` in the store | Remove. A trainer signs in as themself. |
| 3 | Backup, Restore and "Restore demo data" buttons | `AppShell.tsx`, `exportStateJson` / `importStateJson` / `resetDemoData` | Remove from the panel. Database backups are a server job. |
| 4 | Login that accepts any password, with demo IDs filled in ("one-click demo fill") | `src/app/login/page.tsx` | Replace with real sign-in (section 3, item 1). |
| 5 | Opening `/admin` or `/student` turns you into that role | `AppShell.tsx` (`setRole(portal)`) | Replace with a route guard (section 3, item 2). |
| 6 | "Simulate a failed payment" checkbox and the demo gateway note | `PaymentDialog.tsx` | Replace with the real payment gateway. |

### Heavy extras that don't help learning (4)

| # | What | Where | Action |
|---|------|-------|--------|
| 7 | 3D model on the login page | `Hero3DCanvas.tsx`; `three` and `@types/three` packages (6.6 MB) | Remove; show the logo and a short line instead. |
| 8 | Smooth scrolling on the home page | `LenisWrapper.tsx`; `lenis` package | Remove; normal browser scrolling. |
| 9 | Home page "Student vs Admin portal preview" with an admin button | `InteractiveShowcase.tsx` (portals part); `landing.portals` in data and in the Website CMS form | Remove. Visitors only need "Login" and "Register"; staff use `/login`. |
| 10 | Home page demo quiz that "unlocks" a module with confetti | `InteractiveShowcase.tsx` (quiz demo); `landing.demoQuiz` | Remove (recommended). The methodology section already explains the unlock idea. Keep it only if you see it bringing admissions. |

### Unused code and duplicate data (4)

| # | What | Action |
|---|------|--------|
| 11 | `togglePortfolioItem` action and `Student.portfolioCompleted`: no screen uses them | Delete both. |
| 12 | Old fields kept beside their replacements: `Course.category` (use `categoryId`), `Course.deliveryMode` (use `format`), `Batch.instructor` (use `facultyIds`), `CourseModule.passingScore` (a copy of `Quiz.passingScore`), `Student.totalFee` (use each enrollment's `netFee`), `Reel.views` as free text | Move every screen to the new field, then delete the old one. This keeps the database schema clean. |
| 13 | Home page text split across two records: `HeroConfig` and `LandingContent` | Merge into one "home page content" record. |
| 14 | README describes removed features (3D, coupon codes, old routes) | Rewrite after Phase 1. |

---

## 3. What a real LMS needs but this app lacks (24 items)

### Must have before real students use it (9)

1. **Real sign-in.** Sign-in via **Phone OTP, WhatsApp OTP, Email OTP, or Password**, a session that survives reloads, and sign-out that ends it. Also needed: forgot password, change password, and a first password for students that admin registers.
2. **Route protection and roles.** Four roles: `admin`, `front_desk`, `trainer`, and `student`. Only admins open full `/admin` settings/courses; `front_desk` can register students, handle enquiries, and collect fees (no course/website/staff edits); trainers see only their own batches and students; a student sees only their own data. These checks must run on the server, not only in the UI.
3. **Staff accounts.** A screen to create admin, front-desk, and trainer logins, link a trainer login to a Faculty record, and switch an account off. Today trainers exist only as profiles.
4. **Real payments.** **Razorpay** checkout, a server webhook that confirms the payment, and receipt numbers made by the server. Today's `payFullOnline` only pretends.
5. **Real file storage.** Lesson videos, PDFs, thumbnails and photos go to storage (S3, Vercel Blob or similar). Today videos and PDFs uploaded from the computer disappear on reload. Students can also only submit a practical as a link, never as a file upload.
6. **Quiz grading on the server.** Correct answers never reach the student's browser. The server scores the attempt, counts attempts and unlocks the next module.
7. **Messages outside the app (dynamic by integration).** Email, SMS, and WhatsApp for: registration done, fee receipt, batch assigned, live class reminder, OTP, password reset, and fee reminder. Uses a dynamic channel dispatcher: if only SMTP is configured, send Email only; when WhatsApp API and/or SMS are configured, send on those channels as well.
8. **Coupon management.** Coupons are hard-coded in `src/data/options.ts`. Admin needs a screen to add a code, set the percent, expiry and usage limit, and switch it off.
9. **A separate Settings page.** Academy details, rules (certificate attendance %, live present %, reminder template, signatory), **dynamic GST billing config**, and **notification channel settings (SMTP / WhatsApp / SMS status)** sit in Admin → Settings, next to staff accounts and coupons.

### Decided & remaining optional features (9)

10. **Due dates on practicals (Confirmed):** a due date per practical, a `"late"` tag, and a reminder.
11. **Admin to-do alerts:** a bell or list for a new enquiry, submission, support ticket or online payment. The dashboard shows some of these today but has no alerts.
12. **Reports page:** fees collected by month and by course, dues by age, batch completion, quiz pass rate and attendance by batch, each downloadable.
13. **Activity log:** who changed a fee, an attendance mark, a certificate or a student record, and when.
14. **Enquiry follow-up:** notes, a next follow-up date, and "convert to student" (fills in the registration form).
15. **Refunds:** a refund with reason, amount and date recorded as its own entry, instead of editing the payment's status.
16. **Dynamic GST invoice (Confirmed — dynamic):** configurable in Admin → Settings (enable/disable GST, GSTIN, HSN/SAC code, tax rate/split). When enabled, receipts include GSTIN, HSN/SAC, and tax split; when disabled, standard receipts are issued.
17. **Student documents (Confirmed):** ID proof and photo uploaded at admission (stored via signed upload URLs and viewable on the student's profile).
18. **Privacy requests (Confirmed — DPDP Act):** consent checkbox at registration, and a way for a student to ask for their data export or deletion.

### Technical pieces the frontend needs before a backend can plug in (6)

19. **A data access layer.** Pages call the store directly today. Put a typed service layer between pages and data, so each service can switch from browser data to API calls one at a time.
20. **Loading, error and retry states.** Every action is instant today. With a server, every list, form and button needs a loading state, an error message and a retry. The app also needs one way to handle "session expired".
21. **Shared validation rules.** One schema per form (zod is a good fit), used by both the form and the API. Today's checks live inside each page.
22. **Server-side lists.** Paging, search and filters run in memory today. Lists such as students, fees, attendance and submissions need page and filter parameters sent to the API.
23. **Environment settings.** An `.env.example` listing the API URL, payment keys, storage keys and the demo-mode flag.
24. **End-to-end tests.** Browser tests for the main flows: register, pay, learn, quiz, certificate, attendance and admin fee entry. Today there are only 15 unit tests of the rules.

---

## 4. Data model changes for the backend

The types in `src/data/types.ts` are already shaped like MongoDB documents (`_id`, `createdAt`). Before building the API, make these changes:

| Today | Change to | Why |
|-------|-----------|-----|
| Login identity lives inside `Student` (email and roll number) | A `User` collection (phone, email, password hash, role: `admin`, `front_desk`, `trainer` or `student`, status) that links to `Student` or `Faculty` | Sign-in and staff accounts |
| `Student.batchId`: one batch per student | `Enrollment.batchId`: one batch per course enrollment | Students can take several courses |
| `Student.totalFee` | Sum of `Enrollment.netFee` | One source of truth for fees |
| Progress arrays inside `Student` (`completedLessonIds`, `completedStepIds`, `lessonProgress`, `bookmarkedLessonIds`, `lessonNotes`, `readNotificationIds`, `activityDates`) | Their own collections: `LessonProgress`, `Bookmark`, `LessonNote`, `NotificationRead`, `ActivityDay`. **Built:** completed steps are kept inside `LessonProgress.completedSteps` (one document per student and lesson), so there is no separate `StepCompletion` collection. | These grow without limit; separate collections make small writes possible |
| `unlockedModuleOverrides` / `lockedModuleOverrides` on `Student` | A `ModuleOverride` collection (student, module, action, by, at) | Shows who unlocked what |
| `Quiz.questions[].correctIndex` sent to every page | Answers stored only on the server; attempts also store the chosen answers. **Built:** the quiz service strips answers and grades attempts; storing the chosen answers is left for the server. | Stops cheating |
| Ids and numbers made in the browser (`Date.now()`, `Math.random()`) | The server creates `_id`, roll number, receipt number, certificate number and verify code, with counters | Prevents duplicates and guessable codes |
| Money as rupee numbers | **Decided: keep whole rupees** (integers). Fees are always whole rupees; convert to paise only when creating a Razorpay order. GST amounts are worked out in paise for receipts (`formatPaise`). | No rounding errors, fewer conversions |
| Date-only fields (attendance, holidays) as `YYYY-MM-DD` strings | Keep the format, but define the time zone as Asia/Kolkata on the server | Attendance falls on the correct day |
| Lesson notes as HTML, cleaned in the browser (`sanitizeHtml.ts`) | Also cleaned on the server before saving | Security |
| `Student` registration/profile fields | Add `documents` (ID proof type, file URL, uploadedAt) alongside `photoUrl` | Tracks admission ID proof uploads |
| Old fields from section 2, item 12 | Removed | Clean schema |

---

## 5. Rules the server must own

These rules run in the browser today and must move to the server, with the same behaviour. Keep their unit tests and run them against the server code.

| Rule | Code today |
|------|------------|
| Module unlock (open, quiz-gated, completion-gated, manual lock, admin overrides) | `src/lib/learningRules.ts` → `moduleAccess` |
| Quiz attempts, time limit, scoring, pass mark | `quizAccess`, `submitQuizAttempt` |
| Step completion and the sequential lesson order | `markStepComplete` |
| Fee summary, dues, "full due only" online payment, centre part payments | `getCourseFeeSummary`, `payFullOnline`, `addFeePayment` |
| Coupons and discounts | `purchaseCourse`, `CheckoutModal` |
| Seat counts and open batches | `seatsTaken`, `openBatchesForCourse` |
| Attendance (offline days, holidays, students who joined later) | `setAttendanceStatus`, `isBatchClassDay`, `enrolledByDate` |
| Live attendance (≥ 50% watched → present) | `joinLiveSession`, `leaveLiveSession`, `finalizeLiveSession` |
| Certificate eligibility, issue, grade, revoke, public verify | `getCertificateStatus`, `issueCertificate`, `/verify` |
| Duplicate phone and email check | `src/lib/validation.ts` → `findDuplicateStudent` |
| Courses waiting for a batch | `coursesWaitingForBatch` |

---

## 6. API resources and who can use them

`R` = read, `W` = create, edit or delete, `own` = only their own records, `—` = no access.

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
| Certificates | R verify by code | R own | R | R | W |
| Announcements | — | R | W assigned | R | W |
| Support tickets | — | W own | R/W assigned | R/W | W |
| Guest lectures | — | R | R | R | W |
| Enquiries | W (contact form) | — | — | R/W | W |
| Website content (home text, reels, FAQs, roadmap) | R | R | — | — | W |
| Settings, coupons, staff accounts | — | — | — | — | W |
| Uploads (signed upload URL) | — | W (practicals, photo) | W | W (student photo) | W |
| Reports, activity log | — | — | R own batches | R (fee/enquiry reports) | R |

---

## 7. Work plan

Keep the current look and page structure throughout: small changes in place, no redesign.

### Phase 1: clean up — done
- [x] Remove items 7–11 from section 2 (3D login, smooth scroll, portal preview, demo quiz, portfolio code), and their packages and CMS fields.
- [x] Move every screen off the old fields in item 12, then delete those fields; merge `HeroConfig` into `LandingContent` (item 13).
- [x] Keep items 1–6 for now, but hide them all behind one setting, `NEXT_PUBLIC_DEMO_MODE`, so a production build never shows them.
- [x] Bump the storage key so saved demo data resets cleanly (`feta_lms_state_v17`).
- [x] Rewrite the README.

### Phase 2: finish the missing screens, still on browser data — done
- [x] Login with Phone/WhatsApp/Email OTP or password, forgot and reset password, change password in the profile (section 3, item 1). Sessions, route guard and role-filtered menus.
- [x] Admin → Settings page: academy details and rules moved from Website Content, dynamic GST billing (GSTIN, HSN/SAC, tax split), messages and providers, staff logins, coupons, privacy requests.
- [x] Practical due dates (`late` tag & reminders) and a file-upload option on submissions (items 5, 10).
- [x] Admin alerts list (item 11), enquiry follow-up (item 14), refund entry (item 15).
- [x] Reports page (item 12) and activity log view (item 13).
- [x] DPDP registration consent checkbox and student data export/deletion request flow (item 18).
- [x] Student ID proof upload at admission and display on the student detail/profile screen (item 17).

### Phase 3: make the frontend ready for an API — done
- [x] Add `src/services/`: auth, catalogue, enrollment, payments, learning, attendance, live, certificates, people, website, settings. `useServices()` gives them to pages.
- [x] First version of each service calls today's store, so nothing changes for users. Each service checks the role (`src/lib/permissions.ts`) and the input (zod) first, as the API will.
- [x] Move the main flows from `useLMS()` actions to services: sign-in, registration (website, quick enrol, centre admission), checkout and online payment, centre payments, refunds, coupons, quiz (no answers on the page), practical submit and review, certificates, live class join/leave, contact form, profile, password, ID proof, privacy requests, settings, staff, enquiries, activity log. Screens still on the store are listed below.
- [x] Loading, error and retry states (`useServiceData`, `LoadState`); action errors and "session expired → sign in and come back" in one place (`useAction`) (item 20).
- [x] zod schemas in `src/lib/schemas/`, used by the services now and by the API later (item 21).
- [x] List services take `page`, `pageSize`, `search` and filters and return a `Page<T>` (item 22). The activity log already loads this way.
- [x] Apply the data model changes from section 4 to `src/data/types.ts` and the seed data.
- [x] `.env.example` with every key for Phase 4 (item 23).
- [x] Browser tests for the main flows in `e2e/` (Playwright, system Chrome), plus a sweep of every page per role at desktop and phone width (item 24). `npm run build && npm run test:e2e`.

**Screens that still call store actions directly** (move each when its API exists; the service functions are already there):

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

Read-only lookups (`getCourseFeeSummary`, `getQuizAccess` on roadmap cards, and similar) still come from `useLMS()`; they become API reads area by area in Phase 4.

### Phase 4: build the backend (Next.js API + MongoDB)
- [ ] Database collections from section 4 in MongoDB, with indexes (phone, email, roll number, receipt number, verify code, enrollment by student and course).
- [ ] Seed script built from `src/data/*`.
- [ ] Auth and sessions inside this Next.js app: check roles in `proxy.ts` (Next 16's new name for `middleware.ts`) for quick redirects, and check them again in every data function (see `node_modules/next/dist/docs/app/guides/authentication.md`).
- [ ] API for each resource in section 6, with the server rules from section 5.
- [ ] Payment gateway with webhook; storage with signed upload URLs; email, SMS or WhatsApp provider.
- [ ] Switch each service from browser data to the API, area by area, in this order: auth → catalogue → registration and payments → learning and quizzes → attendance and live → certificates → admin screens → website content.
- [ ] Remove localStorage saving and demo items 1–6 once every area runs on the API.

### Phase 5: launch checks
- [ ] Browser tests pass against the real API.
- [ ] A student can't read another student's data, and a trainer can't open another trainer's batch (permission tests).
- [ ] Backups, error logging and uptime checks are set up.

---

## 8. Decisions (All Confirmed — 22 Dec 2026)

1. **Backend stack:** Next.js API (Route Handlers inside this app) + **MongoDB**.
2. **Sign-in method:** Phone OTP, WhatsApp OTP, Email OTP, and Password.
3. **Payment gateway:** Razorpay.
4. **Messages / Notifications:** Dynamic by integrated providers — send Email only when only SMTP is configured; also send on WhatsApp and SMS when those integrations are configured.
5. **Front desk role:** Yes (`front_desk` role — can register students, handle enquiries, and collect fees, without editing courses, website, or staff/settings).
6. **Item 10 (Practical due dates, `"late"` tag, reminders):** Yes.
7. **Item 16 (GST invoice):** Dynamic — configurable toggle and fields (GSTIN, HSN/SAC, tax split) in Admin → Settings.
8. **Item 17 (Student documents):** Yes — collect ID proof and photo at admission.
9. **Item 18 (Privacy requests / DPDP Act):** Yes — registration consent checkbox and student data export / deletion request.
