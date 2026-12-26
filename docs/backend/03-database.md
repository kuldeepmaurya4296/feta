# 03 · Database (MongoDB Atlas)

The browser store already holds one array per collection, shaped like MongoDB documents (`src/data/types.ts`). The server keeps the same shapes, with the changes below.

## 1. Collections and indexes

Every index below backs a real query in a screen or a rule. Don't add indexes "just in case": each one costs storage and slows writes.

**Built in M0:** `src/server/db/indexes.ts` holds every index in this section (90 on 47 collections; `npm run db:indexes`). "Unique sparse" below is built as a unique index with a partial filter `{ field: { $gt: "" } }`, so records without the field **or with an empty string** don't collide (a plain sparse index treats `""` as a value). The seed (`src/server/db/seed.ts`) adds the server fields: `students.nameLower` and 10-digit phones, `batches.seatsTaken`, `coupons.usedCount`, `fees.refundedAmount`, `lessonProgress.courseId`, `submissions.batchId`, and folds the browser's one-log-per-visit `liveWatchLogs` into one document per student and session with summed `minutes`. Seeded browser collections keep their ISO date strings for now (the shared rules compare strings, and seed `paidAt`/`joinedAt` mix date-only and date-time values); each area converts its timestamps to `Date` when its repo is written. Server-only collections (`users`, `otpCodes`, logs, `outbox`, `rateLimits`) use `Date`, which TTL indexes need.

### Sign-in and people

| Collection | Notes | Indexes |
|------------|-------|---------|
| `users` | Replaces `accounts`. Fields: `role`, `status` (`active` · `disabled` · `pending_profile` for new Google users), `name`, `email`, `emailVerified`, `phone`, `phoneVerified`, `passwordHash?` (scrypt), `googleSub?`, `tokenVersion` (bumped to end sessions), `studentId?`, `facultyId?`, `lastSignInAt` | `{ email: 1 }` unique sparse · `{ phone: 1 }` unique sparse · `{ googleSub: 1 }` unique sparse · `{ studentId: 1 }` sparse · `{ facultyId: 1 }` sparse · `{ status: 1, createdAt: 1 }` (cleanup of stale pending users) |
| `otpCodes` | One-time codes for sign-in and password reset: identifier, purpose, code hash, attempts, `expiresAt`. No sessions collection: sessions are JWT cookies (decision A). | `{ identifier: 1, purpose: 1 }` · TTL on `expiresAt` (`expireAfterSeconds: 0`) |
| `students` | Profile, consent, documents (`documents[]` holds file ids from `uploads`, not URLs). A soft-deleted student keeps the phone, so registering the same phone again gives 409 and staff restore the old record instead (history kept). | `{ rollNo: 1 }` unique · `{ phone: 1 }` unique · `{ email: 1 }` unique sparse · `{ status: 1, createdAt: -1 }` · text-free search: `{ nameLower: 1 }` (store a lowercased copy for prefix search) |
| `faculty` | Trainer profiles | `{ status: 1 }` |
| `enrollments` | One per student + course; holds `batchId`, `netFee`, `discount` | `{ studentId: 1, courseId: 1 }` unique · `{ courseId: 1, batchId: 1 }` · `{ batchId: 1 }` · `{ batchId: 1, status: 1 }` (only if status is added) |
| `enquiries` | Website enquiries + follow-up | `{ status: 1, nextFollowUpOn: 1 }` · `{ createdAt: -1 }` · `{ phone: 1 }` |
| `privacyRequests` | DPDP export / deletion | `{ status: 1, createdAt: -1 }` · `{ studentId: 1 }` |

### Catalogue

| Collection | Notes | Indexes |
|------------|-------|---------|
| `courses` | | `{ slug: 1 }` unique · `{ published: 1, categoryId: 1 }` |
| `modules` | | `{ courseId: 1, order: 1 }` |
| `lessons` | Body HTML, resources (R2 keys or links) | `{ moduleId: 1, order: 1 }` · `{ courseId: 1 }` |
| `quizzes` | Questions embedded, **with answers** (server only) | `{ moduleId: 1 }` unique |
| `categories`, `levels`, `syllabi` | Small, read often, cached | `{ order: 1 }` / `{ courseId: 1 }` |
| `batches` | Add `seatsTaken`. Enrolling increases it with a conditional update (`{ _id, seatsTaken: { $lt: capacity } }` → `$inc`) inside the enrolment transaction, so the last seat can't be sold twice. Dropping out decreases it. | `{ status: 1, startDate: 1 }` · `{ assignedCourseIds: 1 }` · `{ facultyIds: 1 }` |

### Learning

| Collection | Notes | Indexes |
|------------|-------|---------|
| `lessonProgress` | One per student + lesson; `completedSteps[]` inside | `{ studentId: 1, lessonId: 1 }` unique · `{ studentId: 1, courseId: 1 }` (store `courseId` on the doc for course-level progress) |
| `bookmarks`, `lessonNotes` | | `{ studentId: 1, lessonId: 1 }` unique |
| `activityDays` | Streaks | `{ studentId: 1, date: 1 }` unique |
| `moduleOverrides` | Who unlocked/locked what | `{ studentId: 1, moduleId: 1 }` unique |
| `quizAttempts` | `POST …/start` inserts `{ status: "in_progress", startedAt, deadlineAt }` (server clock); submit grades it and sets `status: "submitted"`, `answers`, `score`. Start refuses when submitted attempts ≥ the limit. The partial unique index allows one open attempt per student and quiz, so racing tabs can't get extra attempts. | `{ studentId: 1, quizId: 1, attemptedAt: -1 }` · `{ studentId: 1, quizId: 1 }` unique, partial `{ status: "in_progress" }` |
| `submissions` | Practicals; files as R2 keys | `{ studentId: 1, lessonId: 1 }` unique · `{ status: 1, submittedAt: 1 }` (review queue) · `{ batchId: 1, status: 1 }` (trainer queue; store `batchId` on submit) |
| `notificationReads` | | `{ userId: 1, notificationId: 1 }` unique |

### Classroom

| Collection | Notes | Indexes |
|------------|-------|---------|
| `attendance` | One per student + batch + day | `{ batchId: 1, date: 1, studentId: 1 }` unique · `{ studentId: 1, date: -1 }` |
| `liveSessions` | | `{ batchId: 1, startAt: 1 }` · `{ startAt: 1 }` (reminder cron) |
| `liveWatchLogs` | One doc per student per session: `joinedAt` of the open visit and summed `minutes` (join/leave update it) | `{ sessionId: 1, studentId: 1 }` unique |
| `announcements` | | `{ batchId: 1, createdAt: -1 }` |
| `assessments`, `assessmentResults` | Assessments belong to a course (no `batchId` field) | `{ courseId: 1 }` / `{ assessmentId: 1, studentId: 1 }` unique |
| `certificates` | `verifyCode` is random, not a counter ([02 §8](02-architecture.md#8-conventions)) | `{ verifyCode: 1 }` unique · `{ certificateNo: 1 }` unique · `{ studentId: 1, courseId: 1 }` unique |
| `guestLectures`, `supportTickets` | Guest lectures are dated by `scheduledDate` | `{ scheduledDate: -1 }` · `{ batchId: 1 }` / `{ status: 1, createdAt: -1 }` · `{ studentId: 1 }` |

### Money

| Collection | Notes | Indexes |
|------------|-------|---------|
| `fees` (payments) | Add `razorpayOrderId?`, `razorpayPaymentId?`, `refundedAmount` (refunds raise it with a conditional update so the total never passes `amount`) | `{ receiptNo: 1 }` unique sparse · `{ studentId: 1, paidAt: -1 }` · `{ enrollmentId: 1 }` · `{ status: 1, paidAt: -1 }` · `{ razorpayOrderId: 1 }` unique sparse · `{ razorpayPaymentId: 1 }` unique sparse |
| `refunds` | | `{ paymentId: 1 }` · `{ createdAt: -1 }` |
| `coupons` | `usedCount` kept on the doc, increased in the payment transaction with a conditional update (`usedCount < maxUses`). Codes stored uppercase. | `{ code: 1 }` unique |
| `feeReminders` | | `{ studentId: 1, sentAt: -1 }` |

### Platform

| Collection | Purpose | Indexes |
|------------|---------|---------|
| `counters` | `{ _id: "receipt-FY2026-27", seq }` for roll, receipt, refund and certificate numbers. Receipt and refund numbers restart each Indian financial year (April–March) and are taken inside the payment or refund transaction, so an aborted payment leaves no gap. Also the daily email count `email:<YYYY-MM-DD>`. | `_id` only. Increase with `findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" })`. |
| `outbox` | Messages to send (email, WhatsApp, SMS) with `status` (`queued` · `sending` · `sent` · `failed`), `attempts`, `nextAttemptAt`, `lockedUntil`, and a `dedupeKey` such as `receipt:<paymentId>:email` | `{ status: 1, nextAttemptAt: 1 }` · `{ dedupeKey: 1 }` unique · TTL on `sentAt` after 90 days |
| `activityLog` | Audit trail of staff and student actions, written in `after()` (money and personal-data actions are written inside the request instead, so they are never lost) | `{ at: -1 }` · `{ entity: 1, at: -1 }` · `{ actorId: 1, at: -1 }` · TTL on `at` after 2 years |
| `authEvents` | Security log: sign-in success/failure, OTP requests, Google links, password changes, permission denials, with masked identifier and IP ([11 §8](11-vapt.md#8-incident-response-and-breach-reporting)) | `{ at: -1 }` · `{ userId: 1, at: -1 }` · TTL on `at` after 180 days |
| `rateLimits` | Fixed-window counters. The identifier in the key is hashed, so no phone or email is stored here. | `{ _id: "otp:<sha256>:2026-12-22T10" }` · TTL on `expiresAt` |
| `idempotencyKeys` | Stored responses for retried POSTs, keyed by user (or IP for public routes) + route + key, with a hash of the body: the same key with a different body → 409 | `_id` = that composite key · TTL on `createdAt` after 24 h |
| `webhookEvents` | Razorpay event ids already processed (`x-razorpay-event-id`) | `_id` = event id · TTL on `receivedAt` after 30 days |
| `uploads` | One per file: `key`, `purpose`, `ownerType`, `ownerId`, `contentType`, `size`, `status` (`pending` · `complete`), `uploadedBy` | `{ status: 1, createdAt: 1 }` (cleanup of pending uploads) · `{ ownerType: 1, ownerId: 1 }` |
| `jobRuns` | Last run and a lease per cron job (`lockedUntil`), so two runs of the same job never overlap | `_id` = job name |
| `migrations` | Applied migration scripts | `_id` = script name |
| `dailyStats` | Pre-computed dashboard/report numbers per day | `{ date: -1 }` |
| `settings` | One doc each: `academy`, `billing`, `notifications`, `landing` | `_id` only. Cached with `use cache` + tag. |
| `reels`, `faqs`, `roadmap` | Website content | `{ order: 1 }` |

## 2. What changes from the browser data

| Browser today | Server |
|---------------|--------|
| `_id` like `stu_01`, made with `Date.now()` | Still a string: seed docs keep their ids, new docs get an ObjectId hex string ([02 §8](02-architecture.md#8-conventions)). |
| Numbers made by scanning arrays (`nextSequence`) | `counters` collection, atomic `$inc` |
| `accounts` with demo password | `users` with `passwordHash` (scrypt from `node:crypto`) |
| Files as data URLs | R2 objects recorded in `uploads`; records hold the upload id; URLs signed on request |
| `quizAttempts` without answers | Add `status`, `startedAt`, `deadlineAt`, `answers` |
| `outbox` only logged | Real delivery status, attempts, error text |
| Everything loaded at once | Each screen loads only what it shows (GraphQL or paged REST) |

## 3. Size and growth (planning numbers)

Assume 2,000 students a year, 90 class days, 20 lessons per course.

| Collection | Docs / year | Size / year |
|------------|-------------|-------------|
| attendance | ~180,000 | ~40 MB |
| lessonProgress | ~60,000 | ~15 MB |
| activityLog | ~100,000 | ~30 MB |
| liveWatchLogs | ~50,000 | ~8 MB |
| fees + refunds | ~6,000 | ~3 MB |
| everything else | | < 20 MB |
| **Total incl. indexes** | | **~250 MB / year** |

Atlas Free allows 0.5 GB (decision E), so at this rate plan the move to Flex (5 GB) within about 18 months, sooner if growth beats the estimate. To stretch Free: TTL on `activityLog` (2 years), `authEvents` (180 days) and `outbox` (90 days), and one `liveWatchLogs` doc per student per session with summed minutes. Upgrade triggers are in [08](08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers). Files (videos, PDFs, photos) live in R2, not MongoDB.

## 4. Data rules

- **Validation:** zod in the service before every write. Optionally add MongoDB `$jsonSchema` validators on `fees`, `enrollments` and `certificates` as a second guard for money and certificates.
- **Deletes:** students are soft-deleted (`status: "deleted"`) first; a DPDP deletion request hard-deletes personal fields and files after the admin confirms, keeping fee records (legal requirement) with the name replaced by the roll number.
- **Transactions:** payment capture (fee + enrolment + batch `seatsTaken` + coupon use + receipt counter), centre admission (student + enrolment + seat + roll counter + first payment), refund (refund + payment `refundedAmount` + refund counter), quiz submit (attempt + module unlock), certificate issue (certificate + counter), student deletion (all owned collections), Google profile completion (student + user + roll counter). Each transaction retries on `TransientTransactionError`. Atlas Free runs as a replica set, so transactions should work; M0 proves it with a test against the real Free cluster before payments are built.
- **Read preference:** primary for everything (small cluster; avoids stale reads after a write).
- **Write concern:** `majority` for money and certificates, default elsewhere.

## 5. Seed, migrations and backups

| Task | How |
|------|-----|
| Seed | `npm run db:seed -- --env=dev` runs `src/server/db/seed.ts`, which imports `src/data/*` and inserts it, then creates indexes. CI seeds each pull request's database (`feta_lms_pr_<number>`); `feta_lms_load` and `feta_lms_vapt` are seeded the same way for load and security tests. |
| Indexes | `npm run db:indexes` runs `src/server/db/indexes.ts`. Also run in CI before integration tests. Index builds on Atlas are online, so no downtime. |
| Migrations | Plain scripts in `scripts/migrations/2027-01-10-add-batch-to-submissions.ts`, each idempotent, recorded in a `migrations` collection. Run with `npm run db:migrate`. |
| Backups | **While on Atlas Free (decision E):** turn on the free daily snapshot in the cluster's Backup tab if Atlas offers it (its docs differ; check in M0). There is no point-in-time restore. The `backup-export` cron runs **daily** and exports **every collection** as gzipped EJSON with the driver (Vercel has no `mongodump` binary) to the private R2 bucket, kept 30 days by an R2 lifecycle rule; the whole database is under 0.5 GB, so this costs cents. **After moving to Flex:** Flex has daily snapshots and Dedicated clusters add point-in-time restore; the cron can drop to weekly for the money collections (`fees`, `refunds`, `enrollments`, `certificates`). |
| Restore drill | Once before launch and every quarter: download a day's folder from R2 `backups/<date>/`, run `npm run db:restore -- --from=<folder> --db=feta_lms_restore` (it needs an empty database, builds the indexes, and refuses a production name without `--into-production`), then point a Preview at it and check sign-in, a student's fees and a batch's attendance. Built in M7; the round trip (dates kept) is tested in `reports-jobs.test.ts`. |
