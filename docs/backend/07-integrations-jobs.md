# 07 · Integrations and background jobs

All integrations live in `src/server/integrations/`, use `fetch` (no heavy SDKs), and are called only from server services. Each has a fake for tests ([09-testing](09-testing.md)).

## 1. Razorpay

### Online payment (course purchase or full due)

```text
1. Browser  POST /api/v1/payments/order { courseId, couponCode? }        (student)
2. Server   prices it: course.offerPrice − valid coupon → rupees → paise
            creates Razorpay order (receipt = our pending payment id), saves fee { status: "pending", razorpayOrderId }
            returns { orderId, amountPaise, keyId, prefill }
3. Browser  opens Razorpay Checkout (script loaded only on checkout)
4. Browser  POST /api/v1/payments/verify { orderId, paymentId, signature }
5. Server   HMAC check → fetches the payment from Razorpay (amount, currency, order id, status)
            → marks paid in one transaction:
            fee.status = success, receipt number from counters, enrolment created/updated,
            batch seatsTaken + coupon usedCount (conditional updates), outbox: receipt email
6. Razorpay POST /api/webhooks/razorpay  payment.captured  → same "mark paid" function, idempotent
            (whichever arrives first wins; the second is a no-op because razorpayPaymentId is unique)
```

- The amount always comes from the server, never from the page (as the frontend service already does).
- **Auto-capture** is switched on in the Razorpay dashboard, so a successful payment is captured, not left "authorized". The reconcile cron captures or flags any that are.
- **Coupon or seat gone after the student paid** (two people paid at the same moment for the last use or last seat): the payment is kept, the student is enrolled, the coupon use or extra seat is honoured, and admins see it on the dashboard. Refusing after money is taken would be worse for the student.
- **Webhook handling:** answer 2xx quickly; process each `x-razorpay-event-id` once (`webhookEvents`); ignore events for orders we don't know.
- `payment.failed` → fee `failed` with Razorpay's reason (the failed-payment screen already exists).
- **Reconciliation cron** (hourly): pending orders older than 15 minutes are fetched from Razorpay and settled, so a lost webhook never leaves a paid student locked out.
- **Refunds:** the refund row and the payment's `refundedAmount` change in one transaction with a conditional update, so two staff refunding at once can't pass the limit. Online payments then call Razorpay's refund API with our refund id as the idempotency reference; `refund.processed` confirms, `refund.failed` marks it failed and alerts admins. Centre payments record the refund only.
- **Centre payments** (cash/UPI at the desk) don't touch Razorpay.
- Test mode in Development and Preview; live keys only in Production.

**As built in M3 (2026-12-23)** — [razorpay.ts](../../src/server/integrations/razorpay.ts), [payments.ts](../../src/server/services/payments.ts), [webhooks.ts](../../src/server/services/webhooks.ts):

- Razorpay is called with `fetch` (Basic auth with `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, 10 s timeout); no SDK. Signatures are HMAC-SHA256 hex compared with `timingSafeEqual`; the webhook uses `RAZORPAY_WEBHOOK_SECRET`.
- The order call reuses an open order of the same kind (same student, course, amount and coupon) for 30 minutes, so a reload doesn't make another. A 100% coupon never reaches Razorpay: it settles at once, and its use limit is strict there (no money moved, so a use past the limit is refused, not honoured).
- Webhook events handled: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`. The event id comes from the `x-razorpay-event-id` header; it is released if handling throws, so Razorpay's retry runs it again.
- Reconcile (`/api/cron/reconcile`, hourly at :15 UTC): pending orders 15 minutes to 7 days old, 100 a run. A captured payment settles; all attempts failed for over an hour → `failed`; no attempt after 24 hours → the pending row is removed (checkout was opened and closed).
- **Pretend gateway** for Development, tests and smoke runs: `RAZORPAY_FAKE=true` (refused on Production by the env check). No script loads; the order answer carries `fake: { paymentId, signature, failPaymentId, failSignature }` and the page sends one back as if Checkout had. The demo "simulate a failed payment" box uses the decline. Tests swap the gateway with `setGatewayForTests`.
- The browser loads `checkout.razorpay.com/v1/checkout.js` only when Checkout opens ([razorpayCheckout.ts](../../src/lib/razorpayCheckout.ts)); the payment dialogs stop being modal while it is open, so Razorpay's window gets focus. Closing Checkout → "Payment cancelled. You have not been charged."
- Not tried yet: real Razorpay test mode (needs the owner's go-ahead and the webhook set up in the dashboard).

## 2. Cloudflare R2 (files)

| Item | Plan |
|------|------|
| Buckets | One private bucket per environment (`feta-lms-media[-dev|-preview]`). Optional public bucket `feta-lms-public` on a custom domain such as `media.learnatfeta.com` for thumbnails, reel covers and logos (served by Cloudflare's CDN for free). |
| Upload | `POST /uploads/presign` records a `pending` upload and returns a presigned `PUT` URL (5 min) signed with `aws4fetch` for that exact `Content-Type` and `Content-Length` → browser uploads straight to R2 → `POST /uploads/complete` checks the object with `HEAD` and a ranged `GET` of its first bytes, then marks it `complete`. |
| Download | `GET /files/:uploadId` checks permission and redirects to a presigned `GET` URL (10 min) with `response-content-type` from our record and `response-content-disposition: attachment` for non-images. |
| Keys | `courses/<courseId>/lessons/<lessonId>/<uuid>.mp4`, `students/<studentId>/id-proof/<uuid>.jpg`, `practicals/<studentId>/<lessonId>/<uuid>.<ext>`. Keys are random and never shown to users; the app refers to files by upload id. |
| Limits | Checked at presign (content type, size per purpose), bound into the signed URL, and checked again at complete (actual size and first bytes). |
| CORS on the bucket | Allow `PUT` and `GET` from the site's origins only. |
| Lifecycle | The `cleanup` cron deletes uploads still `pending` after 1 day (record and object). R2 lifecycle rules: Preview bucket objects after 7 days; `backups/` after 30 days ([03 §5](03-database.md#5-seed-migrations-and-backups)). |
| Video | MP4 (H.264) served from presigned URLs with HTTP range requests, which the existing player supports. Keep YouTube/Drive links as an option. If students need adaptive quality later, add Cloudflare Stream for videos only. |
| Images | Shrink in the browser before upload (already done in `uploadAdapter.ts`). |
| Client change | `src/lib/uploadAdapter.ts` gets an `r2` provider that calls presign → PUT → complete. Pages already go through it. |

R2 has no egress fees, so video watching does not grow the bill with traffic; only storage (cents per GB per month) and operations count.

**As built in M2 (2026-12-23)**
- [r2.ts](../../src/server/integrations/r2.ts) signs with `aws4fetch` (path-style `R2_S3_ENDPOINT/bucket/key`). Keys are `<purpose>/<year>/<uploadId>.<ext>`, made by the server only; the file name never reaches the key.
- [uploadAdapter.ts](../../src/lib/uploadAdapter.ts) `r2` provider, used when `NEXT_PUBLIC_API_CATALOGUE=true`: presign → `PUT` with exactly the signed `content-type` (the browser sets the length) → complete. Pictures are redrawn as WebP (max 1280 px) before upload. The file picker offers only what the server takes (MP4, PDF, JPEG/PNG/WebP). Without R2 settings the server answers "File uploads aren't set up yet. Paste a link instead." and nothing is recorded.
- Course and website media only. ID proofs and practicals move with their records in M3/M4.
- The `cleanup` job for uploads left `pending` comes in M7.

**Bucket CORS (owner, before switching uploads on).** In Cloudflare → R2 → the bucket → Settings → CORS policy, allow the site's own origins only, for example:

```json
[
  {
    "AllowedOrigins": ["https://learnatfeta.com", "https://<preview domain>", "http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

Preview deployments with a new URL each time need a stable preview domain listed here. When a Content-Security-Policy is added (M8), the R2 endpoint host must be in `connect-src` (upload) and `img-src` / `media-src` / `frame-src` (viewing).

## 3. Messages (email, WhatsApp, SMS)

**Dispatcher** (`src/server/integrations/dispatch.ts`):

1. A service calls `queueMessage({ event, studentId | userId, data })`.
2. It looks up which channels are configured (env keys present) and enabled for that event (`settings.notifications.events`), as decision 4 says: SMTP only → email only.
3. It renders the template per channel and inserts one `outbox` row per channel with `status: "queued"` and a `dedupeKey` (for example `receipt:<paymentId>:email`); the unique index means the same message is never queued twice.
4. It then tries to send right away inside `after()`, so the user's request isn't delayed.
5. Whatever fails stays `queued` with `nextAttemptAt` (backoff 1 m, 5 m, 30 m, 2 h, then `failed`). The **outbox cron** (every 5 min) retries it.
6. Every sender (the `after()` attempt and the cron) first **claims** a row with one atomic update (`queued` → `sending`, `lockedUntil` = now + 2 min). Only the claimer sends, so a message is never sent twice; a row stuck in `sending` past `lockedUntil` goes back to `queued`.

OTP codes are the exception: they are sent inside the request (the user is waiting) with a 5 s timeout, then fall back to the next channel. The answer to the browser is the same whether or not the account exists.

| Channel | Provider | Notes |
|---------|----------|-------|
| Email | Nodemailer over Gmail SMTP (`SMTP_*`, decision F) | Daily cap below. Plain-text + simple HTML templates. A transactional provider replaces Gmail when volume nears ~500/day; only the `SMTP_*` values change. |
| WhatsApp | Meta WhatsApp Cloud API (`WHATSAPP_*`) | Pre-approved templates only (OTP, receipt, reminder). Off until the token is set. |
| SMS | MSG91 (`SMS_*`) | DLT-registered templates required in India. Off until the key is set. |

Templates live in `src/server/messages/templates/<event>.ts` (one function per channel). The message log screen (Settings → Messages) reads `outbox`.

**Gmail daily cap (decision F)**

A personal Gmail account sends to about 500 recipients a day. The dispatcher keeps under it:

| Rule | Detail |
|------|--------|
| Count | `counters` doc `email:<YYYY-MM-DD>` (IST day), atomic `$inc` before each send; one recipient per email. |
| Priority | 1 OTP and password reset · 2 payment receipts and admission · 3 live class and practical reminders · 4 fee reminders and notices. |
| Normal | Below `EMAIL_DAILY_LIMIT` (default 450): send everything. |
| Near the cap | At about 400: one alert to admins (banner on Settings → Messages and one email). |
| At the cap | Priority 3–4 stay `queued` with `nextAttemptAt` set to 07:00 IST the next day. Priority 1–2 may use the remaining ~50. Past that, email OTP falls back to WhatsApp/SMS if set up; password sign-in still works. |
| Gmail refusal | A quota error (`550 5.4.5`) marks the day as full. |
| Bulk sends | `fee-reminders` and notices send at most 100 per run, so a big batch spreads over days instead of using the cap. |
| Time to switch | 7-day average above ~350 a day, or the cap is hit twice in a month: move to a transactional provider (Amazon SES, Brevo or Resend). |

**As built in M3 (2026-12-23)** — [outbox.ts](../../src/server/services/outbox.ts), [messages.ts](../../src/server/services/messages.ts), [mail.ts](../../src/server/integrations/mail.ts): email only, over Nodemailer. Messages are queued inside the same transaction as the change they announce (`dedupeKey`: `registration:<studentId>`, `receipt:<feeId>`, `batch:<key>`, `reminder:<key>`), so a rolled-back payment never emails a receipt. Events built: registration, fee receipt, batch assigned, fee reminder (Settings template with `{name} {amount} {course} {academy}`). Simpler than the table above for now: priority 1 is codes, password reset and receipts; everything else past `EMAIL_DAILY_LIMIT` waits until the next IST midnight; a warning is logged at 90% of the limit (the admin banner comes with Settings → Messages in M7). No SMTP settings → the message is marked `failed` with `not_configured`. Templates are inline in `messages.ts` until WhatsApp and SMS need per-channel files.

## 4. Scheduled jobs (Vercel Cron)

Declared in `vercel.json`. Each job is a Route Handler under `/api/cron/<job>` that checks `CRON_SECRET`, does a bounded amount of work (batches of 100), and returns a summary. Times are UTC (IST = UTC + 5:30). Per-minute schedules need Vercel Pro.

| Job | Schedule (UTC) | IST | What it does |
|-----|----------------|-----|--------------|
| `outbox` (built M3) | `*/5 * * * *` | every 5 min | Retry queued messages |
| `live-reminders` (built M5) | `*/15 * * * *` | every 15 min | Queue reminders for live classes starting in the next 60 min (once per class) |
| `live-finalize` (built M5) | `*/15 * * * *` | every 15 min | Finalise attendance for live classes that ended (≥ live present % watched → present) |
| `reconcile` (built M3) | `15 * * * *` | hourly at :45 | Settle pending Razorpay orders |
| `practical-reminders` (built M5) | `30 3 * * *` | 09:00 | Remind students of practicals due tomorrow / up to 7 days overdue, once a day each (decision 6); at most 500 a run |
| `fee-reminders` (built M7) | `30 4 * * *` | daily 10:00 | Due reminders, at most once a week per student and course and 100 a run; off with the fee-reminder message setting (daily instead of weekly so a long list spreads over days) |
| `daily-stats` (built M7) | `0 19 * * *` | 00:30 | Write yesterday's numbers to `dailyStats` (dashboard, reports) |
| `cleanup` (built M7) | `0 20 * * *` | 01:30 | Uploads unfinished after a day (record and file), `pending_profile` users older than 30 days, failed messages older than 90 days (stale pending payments are the reconcile job's) |
| `security-alerts` (built M8) | `55 * * * *` | hourly at :55 | Counts the last hour's failed sign-ins (alert at 50), wrong codes (50), 403s (100), 429s (200) and bad signatures (webhook 1, checkout 5, cron secret 5), database size (80% of `ATLAS_STORAGE_LIMIT_MB`), today's email (80% of `EMAIL_DAILY_LIMIT`), failed mail in the last day (5) and jobs that failed or stopped. Emails every active admin once a day per kind (`security_alert`, sent even past the email cap; admins can switch it off in Settings). Bad signatures are counted in hourly `rateLimits` counters, never one record each, so junk can't fill the database |
| `backup-export` (built M7) | `0 21 * * *` | 02:30 daily | Every collection except short-lived codes, grants, limits and retry keys, as gzipped canonical EJSON plus `manifest.json`, to R2 `backups/<date>/` ([03-database §5](03-database.md#5-seed-migrations-and-backups)); restore with `npm run db:restore -- --from=<folder> --db=<empty database>` |

Every job is **idempotent** (safe to run twice), takes a lease in `jobRuns` first (`lockedUntil`; if another run holds it, this run exits), and records its last run there, shown on Settings → Messages for admins. Each job's `maxDuration` is 60 s, except `backup-export` (300 s, streams one collection at a time) and `daily-stats` (120 s).

## 5. `after()` vs outbox vs a workflow engine

| Work | Use |
|------|-----|
| Activity log entry, analytics, cache revalidation | `after()`: fine to lose rarely |
| Emails, WhatsApp, SMS, receipts, reminders | Outbox + cron: never lost, retried |
| Payment confirmation | Synchronous (verify) + webhook + reconcile cron |
| Long multi-step jobs (none today) | Consider Vercel Workflow SDK later; not needed now, so no extra cost |
