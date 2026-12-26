# 04 · REST API

All paths start with `/api/v1`. Every route uses the handler wrapper from [02-architecture](02-architecture.md#6-the-handler-wrapper). The last column names the client service function in `src/services/*` that will call it, so moving a page to the API means changing only that function.

**Access:** `public` · `signed_in` · `student` (acts on self only) · a permission from `src/lib/permissions.ts` (e.g. `fees.collect`). Trainers are also limited to their own batches by `src/server/rbac.ts`.

**Cache:** `cdn-1m` = `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` plus `use cache` with a tag, revalidated on admin edits; the short CDN time means an admin edit shows on the public site within about a minute even though `revalidateTag` doesn't empty the CDN · `private` = `private, no-store` · `none` = `no-store`.

**Every route** also has: strict zod input (unknown keys → 400), the per-user limit of 300 requests a minute unless a row says otherwise, an entry in the permission matrix, and the security tests in [11 §3](11-vapt.md#3-layer-1-security-tests-in-the-codebase-every-push).

## Auth (`/auth`)

NextAuth (Auth.js v5, decision A) serves its own routes at `/api/auth/*` from `src/app/api/auth/[...nextauth]/route.ts`, outside `/api/v1`. The browser calls them with `signIn()` and `signOut()` from `next-auth/react`. Rows marked *NextAuth* below give the full path.

| Method | Path | Access | Rate limit | Client function |
|--------|------|--------|------------|-----------------|
| GET | `/auth/channels` | public | — | `auth.otpChannels` (cdn-1m): OTP channels that are on, and whether Google is on |
| — | — | — | — | Unknown account and wrong password get the same answer; OTP request always answers "if this account exists, a code was sent" (no account enumeration) |
| POST | *NextAuth* `/api/auth/callback/password` | public | 10 / 15 min per IP + identifier, checked in `authorize()` | `auth.signInWithPassword` → `signIn("password")` |
| POST | `/auth/otp/request` | public | 1 / 60 s and 10 / day per identifier; 30 / hour per IP | `auth.requestOtp` · `purpose`: `sign-in`, `reset` or `registration` (decision G: the only purpose that sends to an address with no account yet) |
| POST | *NextAuth* `/api/auth/callback/otp` | public | 5 wrong codes then the code is void | `auth.verifyOtp` → `signIn("otp")` |
| GET | *NextAuth* `/api/auth/signin/google` → `/api/auth/callback/google` | public | — | `auth.signInWithGoogle` → `signIn("google")` (decision B: links an existing user by verified email, or creates a `pending_profile` student) |
| POST | `/auth/password/reset` | public | as OTP verify | `auth.resetPassword` |
| POST | `/auth/password/change` | signed_in | 5 / 15 min | `auth.changePassword` (needs the current password; bumps `tokenVersion`, so other devices are signed out) |
| POST | `/auth/sign-out-everywhere` | signed_in | 5 / hour | `auth.signOutEverywhere` (new; bumps `tokenVersion`) |
| POST | `/auth/second-step/request` | admin with `secondStepPending` | 1 / 60 s, 10 / day | `auth.requestSecondStep` (new, decision H): emails a 6-digit code to the admin's own address |
| POST | `/auth/second-step/verify` | admin with `secondStepPending` | 5 wrong codes then the code is void | `auth.verifySecondStep` (new): clears `secondStepPending`; the page then calls `update()` so the cookie carries it |
| POST | *NextAuth* `/api/auth/signout` | signed_in | — | `auth.signOut` → `signOut()` |
| GET | `/auth/me` | signed_in | — | (session for AppShell, including `status`) |
| POST | `/me/complete-profile` | signed_in, status `pending_profile` | 10 / hour per user | `people.completeMyProfile`: phone (unique), profile fields, consent → Student + roll number, status `active` (one transaction) |

A user with status `pending_profile` gets 403 `profile_incomplete` from every other signed-in route. An admin with `secondStepPending` gets 403 `second_step_required` from every route except the two second-step routes, `/auth/me` and sign-out (decision H).

## Website and catalogue (public, cached)

| Method | Path | Access | Cache | Client function |
|--------|------|--------|-------|-----------------|
| GET | `/website` | public | cdn-1m, tag `website` | landing, reels, FAQs, roadmap, academy (public fields) |
| GET | `/courses?category=&format=&level=&q=&cursor=` | public | cdn-1m, tag `catalogue` | `catalogue.listCourses` |
| GET | `/courses/:slugOrId` | public | cdn-1m, tag `course:<id>` | course page (outline only, free-preview lessons only) |
| GET | `/categories`, `/levels` | public | cdn-1m, tag `catalogue` | filters |
| GET | `/batches/open?courseId=` | public | 60 s | registration batch picker (seats left) |
| GET | `/certificates/verify/:code` | public | none (no-store) | `certificates.verifyCertificate`, `/verify` page; rate limit 30 / min per IP |
| POST | `/enquiries` | public | none | `people.submitEnquiry` · rate limit 5 / hour per IP · honeypot field |

**As built in M2 (2026-12-23)**
- `GET /catalogue` (public, cdn-1m, tag `catalogue`) was added: one bundle with published courses, published categories, levels, their modules, lesson outlines (bodies only for free previews) and day plans. The site loads this once instead of five requests. About 126 KB, 14 KB compressed, with the seed data.
- The certificate check works only with the verify code printed on the certificate (any case). It never looks up a certificate number, because those run in order and would let anyone list every student's name. The answer has the certificate number, name, course, date and grade: no roll number, phone or email. It is not cached, so a revoked certificate stops verifying at once.
- The browser service decides which copy to load ([catalogueApi.ts](../../src/services/catalogueApi.ts) `syncCatalogue`): visitors, students and an admin who hasn't entered the email code get `/catalogue` + `/website`; staff get `/admin/catalogue` (+ `/admin/website` with `website.manage`).

## Registration, enrolment, payments

Built in M3 (2026-12-23), every route below answers 503 while `NEXT_PUBLIC_API_PAYMENTS` is off. Receipt numbers are `FETA/26-27/0001` and refund numbers `FRF/26-27/0001` (restart each financial year, at most 16 characters for GST); pending and failed online attempts keep `FETA-TXN-n`.

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| POST | `/registrations` | public (website) | `enrollment.register` (`channel: "online"`) · Idempotency-Key · 5 / hour per IP · decision G: the body carries `contactCode`, the code sent by `POST /auth/otp/request` with `purpose: "registration"` to the typed email; a missing, wrong, expired or used code → 400, and the code must belong to the same email. The place is only reserved: online payment is ₹0 or the full fee, paid next through `/payments/order` (`paymentPending: true`); a recorded course is enrolled when paid. Returns a one-time sign-in token (120 s, hashed in `otpCodes` with purpose `post_registration`) that the client passes to `signIn("registration", { token })`. A duplicate phone or email gets a generic message. |
| POST | `/students` | `students.register` | `enrollment.register` (`channel: "centre"`) · Idempotency-Key · may record the first payment; a duplicate shows the roll number |
| POST | `/enrollments` | `students.register` | `enrollment.enrollStudent` |
| PATCH | `/enrollments/:id/batch` | `students.edit` | `enrollment.assignBatch` (takes a seat in the new batch, frees the old one; a full batch → 409) |
| GET | `/students/:id/files/:which` | the student or `students.view` | photo (`which` = `photo`) or a document such as the ID proof (`which` = its document id), `nosniff`, sandbox CSP; lists carry this link instead of the file |
| GET | `/admin/people` | `students.view` | students, enrolments, fees, refunds, reminders and coupons for staff (`ApiDataSync`); a trainer gets only their batches' students and no money; coupons only with `coupons.manage` · private, never cached |
| GET | `/me/account` | student | the student's own record, enrolments, fees and refunds (`ApiDataSync`) |
| POST | `/payments/order` | student | `payments.purchaseCourse` / `payments.payFullOnline` step 1: `{ kind: "purchase" \| "due", courseId, couponCode? }`; the server prices it (course − coupon, or the full due), reuses an open order of the same kind for 30 min, and returns `{ orderId, amountPaise, keyId, prefill }`. A 100% coupon settles at once and returns `settled` (its use limit is strict). 20 / hour per user. |
| POST | `/payments/verify` | student | step 2: `{ orderId, paymentId, signature }` → HMAC check, fetch the payment from Razorpay, compare order id, amount and INR, mark paid (idempotent with the webhook and reconcile) |
| POST | *full path* `/api/webhooks/razorpay` | Razorpay signature | `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`; raw body up to 256 KB; each `x-razorpay-event-id` processed once (`webhookEvents`) |
| GET | `/payments?status=&channel=&courseId=&studentId=&q=&cursor=` | `fees.view` | `payments.listPayments` (cursor `createdAt\|_id`) · the fees screen still reads the synced list |
| GET | `/payments/:id/receipt` | owner or `fees.view` | receipt data (GST breakup from billing settings, computed server-side) |
| POST | `/payments/centre` | `fees.collect` | `payments.collectAtCentre` · Idempotency-Key · never more than the due |
| PATCH | `/payments/:id` | `fees.edit` | `payments.updatePayment` (online payments: note only; the total stays within the fee and above what was refunded) |
| DELETE | `/payments/:id` | `fees.edit` | `payments.deletePayment` (only centre entries without refunds) |
| POST | `/payments/reminders` | `fees.collect` | `payments.logFeeReminder` (logs it and queues the email from the Settings template) |
| GET | `/payments/:id/refundable` | `fees.refund` | `payments.refundableAmount` (the screen still works it out from the synced list) |
| POST | `/refunds` | `fees.refund` | `payments.recordRefund` (Razorpay refund API for online payments) · Idempotency-Key |
| POST | `/coupons/check` | public | `payments.checkCoupon` · rate limit 20 / min per IP · answers only `{ code, percent }` |
| GET/POST | `/coupons` | `coupons.manage` | list / `payments.addCoupon` |
| PATCH/DELETE | `/coupons/:id` | `coupons.manage` | `payments.updateCoupon` / `deleteCoupon` |

## Learning (student)

Built in M4 (2026-12-23) except the rows marked *later*; every built route answers 503 while `NEXT_PUBLIC_API_LEARNING` is off. The unlock and quiz rules are the browser's own (`src/lib/learningRules.ts`), fed from the database, so page and server always agree.

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| GET | `/me/learning` | student | `ApiDataSync`: own progress, bookmarks, notes, activity days, overrides, quiz attempts (no answers), practicals, doubts, certificates and notification reads · private, never cached |
| GET | `/me/lessons/:lessonId` | student (enrolled, published, module unlocked) | `learning.openLesson` (new): the full lesson for the player; a locked module → 403 with the reason |
| PUT | `/me/progress/:lessonId` | student (lesson open) | `learning.saveLessonProgress` (step changes only; `watchedPercent` only goes up; marks today's activity day) · 120 / min |
| POST | `/me/progress/:lessonId/steps` | student (lesson open) | `learning.markStepComplete` with `{ step }`: the steps come from the lesson, not the page; a practical step needs the practical sent; the lesson completes once every step is done · 120 / min |
| PUT/DELETE | `/me/bookmarks/:lessonId` | student (enrolled) | `learning.toggleBookmark` |
| PUT | `/me/notes/:lessonId` | student (enrolled) | `learning.saveNote` (plain text up to 5,000 characters; empty deletes) |
| POST | `/me/notifications/read` | signed_in | `learning.markNotificationsRead` (`{ ids }`, up to 200; once per account) |
| GET | `/me/quizzes/:moduleId` | student | `learning.getQuiz`: questions without answers, access, the open attempt; the review only once passed or out of attempts; an attempt abandoned past its time is closed as unanswered |
| POST | `/me/quizzes/:moduleId/start` | student (module unlocked, attempts left) | `learning.startQuiz` (new): the one open attempt (partial unique index), `startedAt` and `deadlineAt` from the time limit; racing starts give back the same attempt |
| POST | `/me/quizzes/:moduleId/submit` | student (own open attempt) | `learning.submitQuiz` with `{ answers }`: graded here once (a second submit gets the same result); answers after `deadlineAt` + 30 s are graded as unanswered (`late`); returns the next module if this pass opened it |
| POST | `/me/practicals/:lessonId` | student (lesson open, has a practical) | `learning.submitPractical`: a web link and/or up to 3 files (the student's own R2 practical upload, or a photo or PDF under 700 KB inline; body up to 3.5 MB); due date and late flag worked out here; a second send waits for "needs changes" |
| POST | `/me/certificates/:courseId/claim` | student | `certificates.claimMyCertificate` (recorded courses: quizzes passed, practicals approved, fee cleared; one per student and course; number from the counter, verify code from a secure random source) |
| POST | `/me/live/:sessionId/join`, `/leave` | *later (M5)* · student (own batch) | `live.join` / `live.leave` |
| GET | `/me/support` | student | own tickets and replies |
| POST | `/me/support` | student (enrolled in the course; the lesson must be in it) | `learning.createSupportTicket` · 10 / day |
| GET | `/me/notifications?cursor=` | *later (with GraphQL `me`)* · signed_in | notification list (the count comes from GraphQL `me`) |
| PATCH | `/me/profile` | student | `people.updateMyProfile`: only the fields the profile page edits (strict); a phone in use → 409; a new phone moves the login too; photo as a file link, https link or small picture · body up to 500 KB (a code to the new phone comes once SMS/WhatsApp is on) |
| POST | `/me/documents/id-proof` | *later (M6)* · student | `people.addIdProof` (after upload) |
| POST | `/me/privacy/deletion` | *later (M6)* · student | `settings.requestMyDataDeletion` |
| GET | `/me/privacy/export` | *later (M6)* · student | `settings.exportMyData` (JSON download; rate limit 3 / day) |

## Uploads

| Method | Path | Access | What |
|--------|------|--------|------|
| POST | `/uploads/presign` | signed_in + purpose check | Body `{ purpose, fileName, contentType, size }`. Creates a `pending` record in `uploads` and returns `{ uploadId, uploadUrl, expiresIn }`; the URL is signed for that exact content type and size. Purpose decides who may upload and the limit: `lesson-video` (`courses.manage`, 2 GB, `video/mp4`), `lesson-pdf` (`courses.manage`, 50 MB, PDF), `thumbnail` (`courses.manage` or `website.manage`, 2 MB, JPEG/PNG/WebP), `practical` (student, own lesson, 20 MB, PDF/JPEG/PNG/ZIP), `id-proof` (the student, or `students.edit`, 5 MB, JPEG/PNG/PDF), `photo` (the student, or `students.edit`, 2 MB, JPEG/PNG/WebP). SVG, HTML and scripts are never allowed. 30 presigns / hour per user. |
| POST | `/uploads/complete` | the uploader | Checks the object with `HEAD` (size, type) and its first bytes (magic number matches the type), marks the upload `complete`, returns the `uploadId` to save on the record. A mismatch deletes the object. |
| GET | `/files/:uploadId` | owner or permission for that purpose | Redirects (302) to a 10-minute signed download URL with the stored content type. Thumbnails are public (`max-age=300`); everything else is `private, no-store` with `Referrer-Policy: no-referrer`. Lesson files: staff, students enrolled in the course, or anyone for a published free-preview lesson. Unknown, pending and forbidden ids all return 404. |

As built in M2: PDFs, videos and pictures open inline (the player and viewer need that; the type is fixed by the upload purpose and checked by first bytes, and SVG/HTML are never accepted). Only ZIP files download as attachments.

Files go **browser → R2 directly**. They never pass through a Vercel function, which avoids the 4.5 MB request body limit and function time and cost.

## Staff: students, batches, faculty

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| GET | `/students?q=&status=&courseId=&batchId=&cursor=` | `students.view` (trainer: own batches) | `people.listStudents` |
| GET | `/students/:id` | `students.view` | (Student 360 uses GraphQL) |
| PATCH | `/students/:id` | `students.edit` | `people.updateStudent` |
| DELETE | `/students/:id` | `students.delete` | `people.deleteStudent` |
| POST | `/students/:id/notes` | `students.edit` | `people.addStudentNote` |
| POST | `/students/:id/documents` | `students.edit` | `people.addIdProof` |
| POST | `/students/:id/documents/:docId/verify` | `students.edit` | `people.verifyDocument` |
| DELETE | `/students/:id/documents/:docId` | `students.edit` | `people.removeDocument` |
| POST | `/students/:id/consent` | `students.edit` | `people.recordConsent` |
| POST | `/students/:id/modules/:moduleId/override` | `courses.manage` | `learning.toggleStudentModuleOverride` |
| DELETE | `/students/:id/quizzes/:quizId/attempts` | `assessments.manage` | `learning.resetQuizAttempts` |
| GET/POST | `/batches` | `batches.view` / `batches.manage` | list / `people.addBatch` |
| PATCH/DELETE | `/batches/:id` | `batches.manage` | `people.updateBatch` / `deleteBatch` |
| PUT | `/batches/:id/holidays` | `batches.manage` | `attendance.updateBatchHolidays` |
| GET | `/announcements?batchId=` | signed_in (student: own batches) | notice list |
| GET/POST | `/faculty` | `faculty.view` / `faculty.manage` | list / `people.addFaculty` |
| PATCH/DELETE | `/faculty/:id` | `faculty.manage` | `people.updateFaculty` / `deleteFaculty` |
| PUT | `/faculty/:id/assignments` | `faculty.manage` | `people.setFacultyAssignments` |

**As built (M6, 2026-12-25):** every route here answers 503 until `NEXT_PUBLIC_API_ADMIN` is on. Changed from the table:
- No list routes for students, batches or faculty. Staff screens load one copy: `GET /admin/people` (M3), `GET /admin/classroom` (M5) and `GET /admin/office` (M6: faculty, staff logins, enquiries, privacy requests, activity log, messages log and settings, each part only for the role that may see it). Student 360 is the GraphQL `student(id)` query.
- `POST /students/:id/documents` is also open to the student for their own ID proof (signed_in, checked in the service) until the centre has checked it.
- `DELETE /faculty/:id` takes `{ reassignToId? }` in the body.
- Front desk has `students.edit` but not `students.delete`, `batches.manage`, `faculty.manage`, `staff.manage`, `settings.manage` or `privacy.manage`.

## Classroom

*As built (M5, 2026-12-25, behind `NEXT_PUBLIC_API_CLASSROOM`):* every route below exists, plus the rows marked *added*. Each service function checks the permission itself as well as the route. A trainer's "own batch" means a batch whose `facultyIds` include them; anything else answers 404. A malformed date in the path answers 404, like a bad id. The practicals list takes `?status=&studentId=` (no cursor yet; 500 newest). Practical reminders have their own limit (300 an hour per user), live reminders 30 an hour, join and leave 60 a minute.

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| GET | `/admin/classroom` *added* | `batches.view` | `syncClassroom` (staff copy: batches, 180 days of attendance, live classes and watch time, notices, lectures, grades, certificates, practicals, tickets, attempts, overrides; a trainer only their batches and students) |
| GET | `/me/classroom` *added* | student | `syncClassroom` (own batches' classes without links, notices, lectures, own marks, grades, certificates) |
| POST | `/me/live/:id/join` *added* | student | `live.join` → `{ joinUrl, logs }` (15 min before start until the end, own batch) |
| POST | `/me/live/:id/leave` *added* | student | `live.leave` |
| PUT | `/batches/:id/holidays` *added* | `batches.manage` | `attendance.updateBatchHolidays` |
| DELETE | `/students/:id/quizzes/:quizId/attempts` *added* | `assessments.manage` | `learning.resetQuizAttempts` |
| POST | `/students/:id/modules/:moduleId/override` *added* | `courses.manage` | `learning.toggleStudentModuleOverride` (`unlock` / `lock` / `clear`) |
| GET | `/batches/:id/attendance?date=` | `attendance.mark` (own batch) | attendance grid for a day |
| PUT | `/batches/:id/attendance/:date/:studentId` | `attendance.mark` | `attendance.setAttendanceStatus` |
| POST | `/batches/:id/attendance/:date/all-present` | `attendance.mark` | `attendance.markAllPresent` (one `bulkWrite`) |
| GET/POST | `/live-sessions` | `attendance.mark` | list / `live.addLiveSession` |
| PATCH/DELETE | `/live-sessions/:id` | `attendance.mark` | `live.updateLiveSession` / `deleteLiveSession` |
| POST | `/live-sessions/:id/finalize` | `attendance.mark` | `live.finalizeLiveSession` (also run by cron after the class ends) |
| POST | `/live-sessions/:id/remind` | `attendance.mark` | `live.sendLiveReminder` |
| GET/POST | `/announcements` | `attendance.mark` | list / `people.addAnnouncement` |
| PATCH/DELETE | `/announcements/:id` | `attendance.mark` | update / delete |
| GET | `/practicals?status=&batchId=&cursor=` | `practicals.review` (own batches) | review queue |
| POST | `/practicals/:id/review` | `practicals.review` | `learning.reviewPractical` |
| POST | `/practicals/reminders` | `practicals.review` | `learning.sendPracticalReminder` |
| GET/POST | `/assessments` | `assessments.manage` | list / add |
| PATCH/DELETE | `/assessments/:id` | `assessments.manage` | update / delete |
| PUT | `/assessments/:id/results/:studentId` | `assessments.manage` | `certificates.gradeAssessment` |
| POST | `/certificates` | `certificates.manage` | `certificates.issueCertificate` |
| PATCH | `/certificates/:id` | `certificates.manage` | `certificates.updateCertificate` |
| POST | `/certificates/:id/revoke` | `certificates.manage` | `certificates.revokeCertificate` |
| GET/POST | `/guest-lectures` | `support.manage` | list / add |
| PATCH/DELETE | `/guest-lectures/:id` | `support.manage` | update / delete |
| PUT | `/guest-lectures/:id/attendance/:studentId` | `support.manage` | `people.toggleGuestLectureAttendance` |
| GET | `/support?status=&cursor=` | `support.manage` | ticket list |
| PATCH | `/support/:id` | `support.manage` | `learning.updateSupportTicket` |

## Catalogue editing (`courses.manage`)

| Method | Path | Client function |
|--------|------|-----------------|
| GET | `/admin/catalogue` | built in M2 instead of `/admin/courses/:id/content`: every course with lesson bodies and quizzes, for all staff; quiz answers only for `courses.manage` (others get `correctIndex: -1`). The per-trainer course scope comes with `rbac.ts` and the first batch routes. |
| POST · PATCH · DELETE | `/courses`, `/courses/:id` | `catalogue.addCourse` / `updateCourse` / `deleteCourse` |
| POST | `/courses/:id/publish` | `catalogue.toggleCoursePublish` |
| POST · PATCH · DELETE | `/modules`, `/modules/:id` | `addModule` / `updateModule` / `deleteModule` |
| PUT | `/modules/:id/rule` | `updateModuleRule` |
| POST · PATCH · DELETE | `/lessons`, `/lessons/:id` | `addLesson` / `updateLesson` / `deleteLesson` |
| PUT | `/quizzes/:moduleId/settings` | `updateQuizSettings` |
| POST · PATCH · DELETE | `/quizzes/:moduleId/questions[/:qid]` | `addQuizQuestion` / `updateQuizQuestion` / `deleteQuizQuestion` |
| POST · PATCH · DELETE | `/categories[/:id]`, POST `/categories/:id/move` | category actions |
| POST · PATCH · DELETE | `/levels[/:id]`, POST `/levels/:id/move` | level actions |
| PUT | `/courses/:id/syllabus` | `updateSyllabus` |
| PUT · DELETE | `/courses/:id/syllabus/days/:day` | `saveCurriculumDay` / `deleteCurriculumDay` |

Every write here calls `revalidateTag("catalogue", "max")` and `revalidateTag("course:<id>", "max")`, so the public pages refresh without a redeploy.

As built in M2:
- Writes return the saved record, and the browser puts it in its store; deletes, moves and renames that touch other records also run the store's own action, so browser-only data (enrolments, attendance) follows the same rules. Only a new course reloads the whole staff catalogue (the server also makes its first module and day plan).
- `DELETE /courses/:id` answers 409 when the course has fee payments or certificates (unpublish it instead). Otherwise it removes, in one transaction, its modules, lessons, quizzes, enrolments, assessments, submissions, attempts, day plan, roadmap steps, live classes, tickets, guest lectures, attendance, reminders and every student's progress on it.
- `DELETE /categories/:id` and `/levels/:id` take `?reassignToId=` only when courses use the item.
- `PUT /quizzes/:moduleId/settings` takes `maxAttempts: 0` for unlimited (the field is removed). The quiz screen saves each setting when the field is left, not on every key press.

## Website editing (`website.manage`)

| Method | Path | Client function |
|--------|------|-----------------|
| PUT | `/website/landing` | `website.updateLanding` |
| POST · PATCH · DELETE | `/website/reels[/:id]`, POST `/website/reels/:id/publish` | reel actions |
| POST · PATCH · DELETE | `/website/faqs[/:id]` | FAQ actions |
| POST · PATCH · DELETE | `/website/roadmap[/:id]` | roadmap actions |

Each write calls `revalidateTag("website", "max")`.

## Settings, staff, privacy, logs

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| GET/PUT | `/settings/academy` | `settings.manage` (GET public fields: public) | `settings.updateAcademy` |
| GET/PUT | `/settings/billing` | `settings.manage` | `settings.updateBilling` |
| GET/PUT | `/settings/notifications` | `settings.manage` | `settings.updateNotificationSettings` (shows which providers have keys; never returns the keys) |
| GET/POST | `/staff` | `staff.manage` | list / `people.addStaffAccount` |
| PATCH | `/staff/:id` | `staff.manage` | `people.updateAccount` |
| POST | `/staff/:id/status` | `staff.manage` | `people.setAccountStatus` (also bumps `tokenVersion`, which ends that user's sessions) |
| POST | `/staff/:id/password` | `staff.manage` | `people.setAccountPassword` |
| POST | `/enquiries` | public (5 an hour per address) | `people.submitEnquiry` (answers `{ received: true }` only) |
| GET | `/enquiries?view=&q=&cursor=` | `enquiries.manage` | `people.listEnquiries` |
| PATCH/DELETE | `/enquiries/:id` | `enquiries.manage` | `people.updateEnquiry` / `deleteEnquiry` |
| POST | `/enquiries/:id/notes` | `enquiries.manage` | `people.addEnquiryNote` |
| GET | `/privacy-requests?status=` | `privacy.manage` | panel list |
| GET | `/privacy-requests/:id/export` | `privacy.manage` | `settings.exportStudentData` |
| POST | `/privacy-requests/:id/resolve` | `privacy.manage` | `settings.resolvePrivacyRequest` |
| GET/POST | `/me/privacy-requests` | student (POST 5 a day) | own requests / `settings.requestMyDataDeletion` |
| GET | `/me/export` | student (10 a day) | `settings.exportMyData` (no staff notes, quiz answers, gateway ids or hashes) |
| GET | `/activity?entity=&actorId=&from=&to=&q=&cursor=` | `activity.view` | `settings.listActivity` |
| GET | `/messages?channel=&q=&cursor=` | `settings.manage` | `settings.listMessages` |
| | | | **As built (M6):** the privacy, activity and messages lists come in `GET /admin/office` (500 newest activity rows and messages, 1,000 privacy requests); `/privacy-requests/:id/export` takes the **student** id. The settings PUT routes take the whole section or part of it; `configured` on message channels is worked out from the server's keys and refused if sent. |
| GET | `/admin/jobs` | `settings.manage` | `settings.jobStatus` (each job's last run and status, today's email count) — built M7 |
| GET | `/reports/:name.csv` | `reports.view` (`reports.finance` for money reports; trainers only their batches) | CSV download, streamed; cells starting with `=`, `+`, `-` or `@` are prefixed with `'` (CSV injection) |
| | | | **As built (M7):** names `admissions`, `collection`, `payment-modes`, `courses`, `batches`, `enquiries`; `?from=&to=` (IST dates, three years at most); 60 an hour per user; `collection` and `payment-modes` need `reports.finance`, `enquiries` needs `enquiries.manage`; private, not cached; one shared CSV builder with the injection escaping. |

## Platform

| Method | Path | Access | What |
|--------|------|--------|------|
| GET | `/api/health` | public | `{ ok, db: "up", version }` with a 1 s DB ping; used by uptime checks |
| GET | `/api/cron/<job>` | `Authorization: Bearer $CRON_SECRET` | see [07-integrations-jobs](07-integrations-jobs.md) |

## API documentation

Generate an OpenAPI 3.1 document from the zod schemas (zod 4 `z.toJSONSchema()`), served at `/api/v1/openapi.json` in Development and Preview only (404 in Production). CI fails if a route has no schema. The same document drives the ZAP API scan ([11 §4](11-vapt.md#4-layer-2-automated-scanning)).
