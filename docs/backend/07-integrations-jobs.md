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
5. Server   HMAC check → marks paid in one transaction:
            fee.status = success, receipt number from counters, enrolment created/updated,
            coupon usedCount $inc, outbox: receipt email
6. Razorpay POST /api/webhooks/razorpay  payment.captured  → same "mark paid" function, idempotent
            (whichever arrives first wins; the second is a no-op because razorpayPaymentId is unique)
```

- The amount always comes from the server, never from the page (as the frontend service already does).
- `payment.failed` → fee `failed` with Razorpay's reason (the failed-payment screen already exists).
- **Reconciliation cron** (hourly): pending orders older than 15 minutes are fetched from Razorpay and settled, so a lost webhook never leaves a paid student locked out.
- **Refunds:** online payments call Razorpay's refund API; `refund.processed` webhook confirms. Centre payments record the refund only.
- **Centre payments** (cash/UPI at the desk) don't touch Razorpay.
- Test mode in Development and Preview; live keys only in Production.

## 2. Cloudflare R2 (files)

| Item | Plan |
|------|------|
| Buckets | One private bucket per environment (`feta-lms-media[-dev|-preview]`). Optional public bucket `feta-lms-public` on a custom domain for thumbnails, reel covers and logos (served by Cloudflare's CDN for free). |
| Upload | `POST /uploads/presign` → presigned `PUT` URL (5 min) signed with `aws4fetch` → browser uploads straight to R2 → `POST /uploads/complete` checks the object with `HEAD` and saves the key. |
| Download | `GET /files/:key` checks permission and redirects to a presigned `GET` URL (10 min). |
| Keys | `courses/<courseId>/lessons/<lessonId>/<uuid>.mp4`, `students/<id>/id-proof/<uuid>.jpg`, `practicals/<submissionId>/<uuid>.<ext>` |
| Limits | Checked at presign (content type, size per purpose) and again at complete (actual size). |
| CORS on the bucket | Allow `PUT` and `GET` from the site's origins only. |
| Lifecycle | Delete `tmp/` uploads never completed after 1 day; Preview bucket objects after 7 days; backup exports after 12 weeks. |
| Video | MP4 (H.264) served from presigned URLs with HTTP range requests, which the existing player supports. Keep YouTube/Drive links as an option. If students need adaptive quality later, add Cloudflare Stream for videos only. |
| Images | Shrink in the browser before upload (already done in `uploadAdapter.ts`). |
| Client change | `src/lib/uploadAdapter.ts` gets an `r2` provider that calls presign → PUT → complete. Pages already go through it. |

R2 has no egress fees, so video watching does not grow the bill with traffic; only storage (cents per GB per month) and operations count.

## 3. Messages (email, WhatsApp, SMS)

**Dispatcher** (`src/server/integrations/dispatch.ts`):

1. A service calls `queueMessage({ event, studentId | userId, data })`.
2. It looks up which channels are configured (env keys present) and enabled for that event (`settings.notifications.events`), as decision 4 says: SMTP only → email only.
3. It renders the template per channel and inserts one `outbox` row per channel with `status: "queued"`.
4. It then tries to send right away inside `after()`, so the user's request isn't delayed.
5. Whatever fails stays `queued` with `nextAttemptAt` (backoff 1 m, 5 m, 30 m, 2 h, then `failed`). The **outbox cron** (every 5 min) retries it.

OTP codes are the exception: they are sent inside the request (the user is waiting) with a 5 s timeout, then fall back to the next channel.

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

## 4. Scheduled jobs (Vercel Cron)

Declared in `vercel.json`. Each job is a Route Handler under `/api/cron/<job>` that checks `CRON_SECRET`, does a bounded amount of work (batches of 100), and returns a summary. Times are UTC (IST = UTC + 5:30). Per-minute schedules need Vercel Pro.

| Job | Schedule (UTC) | IST | What it does |
|-----|----------------|-----|--------------|
| `outbox` | `*/5 * * * *` | every 5 min | Retry queued messages |
| `live-reminders` | `*/15 * * * *` | every 15 min | Queue reminders for live classes starting in the next 60 min (once per class) |
| `live-finalize` | `*/15 * * * *` | every 15 min | Finalise attendance for live classes that ended (≥ live present % watched → present) |
| `payments-reconcile` | `0 * * * *` | hourly | Settle pending Razorpay orders |
| `practical-reminders` | `30 3 * * *` | 09:00 | Remind students of practicals due tomorrow / overdue (decision 6) |
| `fee-reminders` | `30 4 * * 1` | Mon 10:00 | Weekly due reminders, if switched on in Settings |
| `daily-stats` | `0 19 * * *` | 00:30 | Write yesterday's numbers to `dailyStats` (dashboard, reports) |
| `cleanup` | `0 20 * * *` | 01:30 | Expire stale pending payments, remove orphaned upload records, delete `pending_profile` users older than 30 days |
| `backup-export` | `0 21 * * *` | 02:30 daily | Export every collection to R2 while on Atlas Free ([03-database §5](03-database.md#5-seed-migrations-and-backups)) |

Every job is **idempotent** (safe to run twice) and records its last run in a `jobRuns` collection, shown on Settings → Messages for admins.

## 5. `after()` vs outbox vs a workflow engine

| Work | Use |
|------|-----|
| Activity log entry, analytics, cache revalidation | `after()`: fine to lose rarely |
| Emails, WhatsApp, SMS, receipts, reminders | Outbox + cron: never lost, retried |
| Payment confirmation | Synchronous (verify) + webhook + reconcile cron |
| Long multi-step jobs (none today) | Consider Vercel Workflow SDK later; not needed now, so no extra cost |
