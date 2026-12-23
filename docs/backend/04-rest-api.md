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
| GET | `/certificates/verify/:code` | public | cdn-1m | `/verify` page; rate limit 30 / min per IP |
| POST | `/enquiries` | public | none | `people.submitEnquiry` · rate limit 5 / hour per IP · honeypot field |

## Registration, enrolment, payments

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| POST | `/registrations` | public (website) | `enrollment.register` (`channel: "online"`) · Idempotency-Key · 5 / hour per IP · decision G: the body carries `contactCode`, the code sent by `POST /auth/otp/request` with `purpose: "registration"` to the email (or phone once SMS/WhatsApp is on); a missing, wrong, expired or used code → 400, and the code must belong to the same email or phone as the registration. Returns a one-time sign-in token (60 s, hashed in `otpCodes` with purpose `post-registration`) that `auth.signInAfterRegistration` passes to `signIn("otp")`. |
| POST | `/students` | `students.register` | `enrollment.register` (`channel: "centre"`) |
| POST | `/enrollments` | `students.register` | `enrollment.enrollStudent` |
| PATCH | `/enrollments/:id/batch` | `students.edit` | `enrollment.assignBatch` |
| POST | `/payments/order` | student | `payments.purchaseCourse` / `payments.payFullOnline` step 1: server prices the order (course + coupon), creates the Razorpay order, returns `{ orderId, amountPaise, keyId }` |
| POST | `/payments/verify` | student | step 2: checks the Razorpay signature, marks paid (idempotent with the webhook) |
| POST | *full path* `/api/webhooks/razorpay` | Razorpay signature | source of truth for `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`; each event id processed once (`webhookEvents`) |
| GET | `/payments?status=&channel=&courseId=&studentId=&q=&cursor=` | `fees.view` | `payments.listPayments` |
| GET | `/me/payments` | student | student fees page |
| GET | `/payments/:id/receipt` | owner or `fees.view` | receipt data (GST breakup computed server-side) |
| POST | `/payments/centre` | `fees.collect` | `payments.collectAtCentre` · Idempotency-Key |
| PATCH | `/payments/:id` | `fees.edit` | `payments.updatePayment` |
| DELETE | `/payments/:id` | `fees.edit` | `payments.deletePayment` (only centre entries without refunds) |
| POST | `/payments/:id/reminder` | `fees.collect` | `payments.logFeeReminder` (queues a message) |
| GET | `/payments/:id/refundable` | `fees.refund` | `payments.refundableAmount` |
| POST | `/refunds` | `fees.refund` | `payments.recordRefund` (Razorpay refund API for online payments) · Idempotency-Key |
| POST | `/coupons/check` | public | `payments.checkCoupon` · rate limit 20 / min per IP |
| GET/POST | `/coupons` | `coupons.manage` | list / `payments.addCoupon` |
| PATCH/DELETE | `/coupons/:id` | `coupons.manage` | `payments.updateCoupon` / `deleteCoupon` |

## Learning (student)

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
| GET | `/me/courses/:courseId/lessons/:lessonId` | student (enrolled, module unlocked) | lesson player content (signed file URLs, 10 min) |
| PUT | `/me/progress/:lessonId` | student | `learning.saveLessonProgress` (debounced by the client; upsert) |
| POST | `/me/progress/:lessonId/steps` | student | `learning.markStepComplete` |
| PUT/DELETE | `/me/bookmarks/:lessonId` | student | `learning.toggleBookmark` |
| PUT | `/me/notes/:lessonId` | student | `learning.saveNote` |
| POST | `/me/notifications/read` | signed_in | `learning.markNotificationsRead` |
| GET | `/me/quizzes/:moduleId` | student | `learning.getQuiz` (no answers; review only when over) |
| POST | `/me/quizzes/:moduleId/start` | student (module unlocked, attempts left) | `learning.startQuiz` (new): creates the `in_progress` attempt with `startedAt` and `deadlineAt`; returns the open attempt if one exists |
| POST | `/me/quizzes/:moduleId/attempts/:attemptId/submit` | student (own open attempt) | `learning.submitQuiz` (graded on the server; after `deadlineAt` + 30 s grace the attempt is scored as it was saved) |
| POST | `/me/practicals/:lessonId` | student | `learning.submitPractical` (submit or resubmit) |
| POST | `/me/certificates/:courseId/claim` | student | `certificates.claimMyCertificate` |
| POST | `/me/live/:sessionId/join`, `/leave` | student (own batch) | `live.join` / `live.leave` |
| GET | `/me/support` | student | own tickets and replies |
| POST | `/me/support` | student | `learning.createSupportTicket` · 10 / day |
| GET | `/me/notifications?cursor=` | signed_in | notification list (the count comes from GraphQL `me`) |
| PATCH | `/me/profile` | student | `people.updateMyProfile` (only the fields the profile page edits; phone change needs an OTP to the new number when SMS/WhatsApp is on) |
| POST | `/me/documents/id-proof` | student | `people.addIdProof` (after upload) |
| POST | `/me/privacy/deletion` | student | `settings.requestMyDataDeletion` |
| GET | `/me/privacy/export` | student | `settings.exportMyData` (JSON download; rate limit 3 / day) |

## Uploads

| Method | Path | Access | What |
|--------|------|--------|------|
| POST | `/uploads/presign` | signed_in + purpose check | Body `{ purpose, fileName, contentType, size }`. Creates a `pending` record in `uploads` and returns `{ uploadId, uploadUrl, expiresIn }`; the URL is signed for that exact content type and size. Purpose decides who may upload and the limit: `lesson-video` (`courses.manage`, 2 GB, `video/mp4`), `lesson-pdf` (`courses.manage`, 50 MB, PDF), `thumbnail` (`courses.manage` or `website.manage`, 2 MB, JPEG/PNG/WebP), `practical` (student, own lesson, 20 MB, PDF/JPEG/PNG/ZIP), `id-proof` (the student, or `students.edit`, 5 MB, JPEG/PNG/PDF), `photo` (the student, or `students.edit`, 2 MB, JPEG/PNG/WebP). SVG, HTML and scripts are never allowed. 30 presigns / hour per user. |
| POST | `/uploads/complete` | the uploader | Checks the object with `HEAD` (size, type) and its first bytes (magic number matches the type), marks the upload `complete`, returns the `uploadId` to save on the record. A mismatch deletes the object. |
| GET | `/files/:uploadId` | owner or permission for that purpose | Redirects (302) to a 10-minute signed download URL with the stored content type and, for non-images, `Content-Disposition: attachment`. Unknown and forbidden ids both return 404. Never cached publicly. |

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

## Classroom

| Method | Path | Access | Client function |
|--------|------|--------|-----------------|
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
| GET | `/admin/courses/:id/content` | full course for editing: lessons with bodies, quizzes **with answers** (only for `courses.manage`; trainers get the same without answers for their assigned courses) |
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
| GET | `/enquiries?view=&q=&cursor=` | `enquiries.manage` | `people.listEnquiries` |
| PATCH/DELETE | `/enquiries/:id` | `enquiries.manage` | `people.updateEnquiry` / `deleteEnquiry` |
| POST | `/enquiries/:id/notes` | `enquiries.manage` | `people.addEnquiryNote` |
| GET | `/privacy-requests?status=` | `privacy.manage` | panel list |
| GET | `/privacy-requests/:id/export` | `privacy.manage` | `settings.exportStudentData` |
| POST | `/privacy-requests/:id/resolve` | `privacy.manage` | `settings.resolvePrivacyRequest` |
| GET | `/activity?entity=&actorId=&from=&to=&q=&cursor=` | `activity.view` | `settings.listActivity` |
| GET | `/messages?channel=&q=&cursor=` | `settings.manage` | `settings.listMessages` |
| GET | `/reports/:name.csv` | `reports.view` (`reports.finance` for money reports; trainers only their batches) | CSV download, streamed; cells starting with `=`, `+`, `-` or `@` are prefixed with `'` (CSV injection) |

## Platform

| Method | Path | Access | What |
|--------|------|--------|------|
| GET | `/api/health` | public | `{ ok, db: "up", version }` with a 1 s DB ping; used by uptime checks |
| GET | `/api/cron/<job>` | `Authorization: Bearer $CRON_SECRET` | see [07-integrations-jobs](07-integrations-jobs.md) |

## API documentation

Generate an OpenAPI 3.1 document from the zod schemas (zod 4 `z.toJSONSchema()`), served at `/api/v1/openapi.json` in Development and Preview only (404 in Production). CI fails if a route has no schema. The same document drives the ZAP API scan ([11 §4](11-vapt.md#4-layer-2-automated-scanning)).
