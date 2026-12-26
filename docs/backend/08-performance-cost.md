# 08 · Performance and cost

## 1. Budgets

Checked in Preview by load tests ([09-testing §6](09-testing.md#6-performance-and-load-tests)) and in Production by Vercel Observability. A change that breaks a budget doesn't merge.

| Kind | p50 | p95 | Notes |
|------|-----|-----|-------|
| Public cached GET (catalogue, website, verify) | < 50 ms | < 150 ms | Served by the CDN or `use cache` |
| Signed-in read (REST list, GraphQL screen) | < 150 ms | < 400 ms | |
| Write (progress save, attendance mark) | < 200 ms | < 500 ms | |
| Payment verify / registration | < 400 ms | < 900 ms | Includes a transaction |
| Cold start (first request on a new instance) | — | < 800 ms | Keep bundles small |
| DB query | < 20 ms | < 80 ms | Atlas profiler flags anything over 100 ms |
| GraphQL response size | — | < 50 KB | Screen queries |
| Function bundle per route | — | < 3 MB | Checked in CI from `.next` output |

## 2. Speed, layer by layer

### Network and region
- Vercel function region set to the region closest to the Atlas cluster and to students (Mumbai, `bom1`, if the cluster is in AWS ap-south-1). Same region = 1–3 ms per DB round trip instead of 100+ ms. `preferredRegion` in code is deprecated, so set it in Vercel project settings or `vercel.json` `regions`. Decision D: create the Atlas cluster first, then set the Vercel region to match it.
- Static pages and assets stay on Vercel's CDN as today.

### Caching (cheapest request is the one that never runs)

| Layer | What | Invalidation |
|-------|------|--------------|
| CDN (`s-maxage=60`) | Public GETs: website, catalogue, course page, categories, levels, certificate verify | Expires after 60 s (`revalidateTag` refreshes the `use cache` data behind it, not the CDN copy), so edits show within about a minute |
| `use cache` + `cacheTag` | Server helpers that read settings, catalogue, course outlines (shared by REST, GraphQL and pages) | Same tags: `website`, `catalogue`, `course:<id>`, `settings` |
| JWT session cookie | Session read from the cookie, no DB call; the user is re-checked every 5 minutes | A `tokenVersion` bump ends sessions within 5 minutes, and at once on admin and money routes |
| DataLoader | Per-request de-duplication in GraphQL | Per request |
| Browser | `useServiceData` keeps last data while reloading (already built) | Reload after writes |

`use cache` is in-memory per instance. That's fine here because the cached data is small and changes rarely. A remote cache handler (`use cache: remote`) isn't needed at this scale, so there's no extra cost.

### Database
- Every query hits an index (CI runs `explain()` on the main queries in integration tests and fails on a `COLLSCAN` for collections that can grow).
- Projections always; never return lesson bodies, quiz answers or documents in lists.
- Keyset pagination (`_id > cursor`), not `skip` on large collections.
- `bulkWrite` for "mark all present", attendance grids and seeding.
- Counters with `$inc`, not "find max + 1". Transactions that take a receipt, refund, roll or certificate number wait in one line per server process (`withTransaction(…, { inLine: "numbers" })`). Without it, 50 payments at once aborted each other on the shared counter and verify took 2.45 s at p95; with it, 0.66 s and no aborts ([09 §6](09-testing.md#6-performance-and-load-tests)). The receipt number is taken as late as possible inside the transaction.
- Pre-computed `dailyStats` for dashboards instead of scanning payments and attendance on every load.
- Pool size 5 on Atlas Free (10 after moving to Flex/M10) and `attachDatabasePool`, so a traffic spike doesn't exhaust Atlas connections.

### Functions
- Node.js runtime with Fluid compute (one instance handles many concurrent requests).
- Small bundles: `fetch` instead of the AWS/Razorpay SDKs; `nodemailer` imported only in the outbox and OTP senders (dynamic `import()`); GraphQL libraries only in `/api/graphql`.
- `maxDuration`: 10 s for normal APIs, 30 s for reports and CSV exports, 60 s for cron jobs, 300 s for `backup-export`. Anything longer becomes a cron batch.
- Slow side work (activity log, revalidation, first send attempt) moves into `after()`.

### Client
- The service switch keeps today's optimistic UI where it exists; progress saves are debounced (every 30 s of video while on Atlas Free, on step complete, on leave).
- GraphQL screen queries replace several REST calls; persisted operations make requests tiny.
- Razorpay Checkout script loads only when the payment dialog opens.

## 3. Cost: what you pay for and how to keep it low

Prices below are approximate planning figures from December 2026. Check current pricing on each provider's site before committing.

| Service | Plan | Approx. monthly cost | What drives the cost | How we keep it low |
|---------|------|----------------------|----------------------|--------------------|
| Vercel | Pro (Hobby is non-commercial) | ~$20 per member | Function active CPU time, invocations, data transfer | CDN caching of public GETs, JWT sessions, small bundles, Fluid compute, no per-minute polling from the browser |
| MongoDB Atlas | **Free** now (decision E) → Flex → M10 | $0 → ~$8–30 → ~$57+ | On Free: storage (0.5 GB), ops/second (100), connections (500) | Indexes, projections, `dailyStats`, JWT sessions (no session reads), CDN for public data, TTLs on logs. Upgrade triggers below. |
| Cloudflare R2 | Pay as you go | Free up to 10 GB storage and generous operation quotas; then ~$0.015 per GB-month | Storage and operations; **no egress fees** | Lifecycle rules, image shrinking, no duplicate uploads |
| Razorpay | Standard | ~2% per online payment | Transaction value | Centre payments (cash/UPI at desk) cost nothing |
| Email | **Gmail SMTP** now (decision F) → Amazon SES / Brevo / Resend when volume nears ~500/day | $0 → a few dollars per 10,000 emails | Volume | Only event emails, daily cap `EMAIL_DAILY_LIMIT`, OTP and receipts first |
| WhatsApp | Meta Cloud API | Per template message (India rates) | Every OTP and reminder | Off by default; caps on OTP; email first where acceptable |
| SMS | MSG91 | Per SMS (~₹0.15–0.25) | Every OTP | Rate limits, daily OTP cap per number, prefer email/WhatsApp OTP |
| Error tracking | Sentry free tier (optional) | $0 | Events | Sample 10% of performance traces |

**Expected total at launch** (hundreds of students): roughly **$20–25 per month** (Vercel Pro; Atlas Free, R2's free tier and Gmail cost nothing) plus Razorpay fees and per-message SMS/WhatsApp costs. After moving to Atlas Flex and a transactional email provider: about **$30–60**. At a few thousand active students on M10: roughly **$100–150**.

### Atlas Free tier: limits and upgrade triggers

Decision E keeps Production on Atlas Free for now. These are its limits, how the plan stays inside them, and when to upgrade.

| Limit on Free | Value | How we stay inside it | Upgrade when |
|---------------|-------|-----------------------|--------------|
| Storage | 0.5 GB | TTLs on `activityLog` and `outbox`, files in R2 | Data + indexes pass ~400 MB |
| Throughput | 100 operations per second | CDN and `use cache` for public reads, JWT sessions, `dailyStats`, DataLoader, progress saves every 30 s | Peak ops/s passes ~70 in a normal week, or the admission-day load test can't stay under it |
| Connections | 500 | `MONGODB_MAX_POOL_SIZE=5`, `attachDatabasePool` | Peak connections pass ~350 |
| Data transfer | 10 GB in and 10 GB out per rolling 7 days | Projections, paging, small GraphQL responses | Transfer passes ~7 GB in a week |
| Backups | A daily snapshot only if Atlas offers it on Free (check in M0); no point-in-time restore | Daily `backup-export` cron to R2 ([03 §5](03-database.md#5-seed-migrations-and-backups)) | Losing up to a day of payments in a restore is no longer acceptable |
| Monitoring | Basic metrics only; Performance Advisor and Query Profiler need M10 | `dbMs` in logs, `explain()` checks in tests | — |
| Collections | 500 per cluster, all databases together (seen on 26 Dec 2026: the project's cluster was already full, so a new collection failed with "already using 500 collections of 500") | The app needs about 47 collections per database. Keep Production alone on its cluster; put dev, Preview, VAPT and load-test databases on another cluster, and drop old ones (each Preview database `feta_lms_pr_<n>` adds ~47) | Before adding a database to a cluster with fewer than ~50 collections free |
| Idle pause | Atlas may pause idle Free clusters | Production has daily traffic and cron runs | — |
| Server-side JavaScript | Not supported | Not used (`$where`, `$function`) | — |

The upgrade is done in place from the Atlas UI with no code change. Afterwards, check whether the connection string changed (update `MONGODB_URI` in Vercel if so) and raise `MONGODB_MAX_POOL_SIZE` to 10.

### Cost guardrails
- Vercel **Spend Management** with an alert and a hard limit.
- Atlas alerts on the Free cluster: storage over 400 MB and connections over 350, plus a weekly look at peak ops/s (triggers above). After moving to Flex: billing alerts and an alert at 70% of Flex's ops/s limit.
- Email count: admin alert at about 400 emails in a day ([07 §3](07-integrations-jobs.md#3-messages-email-whatsapp-sms)).
- R2 usage alert in Cloudflare.
- OTP and message caps ([06 §3](06-auth-security.md#3-abuse-and-rate-limits)) so a bot can't run up the SMS bill.
- Monthly review: Vercel usage page, Atlas metrics, R2 storage, message counts from `outbox`.

## 4. Monitoring

| Tool | What |
|------|------|
| Vercel Observability / Logs | p50/p95 per route, errors, cold starts, cron runs |
| Vercel Speed Insights | Real-user page speed |
| Atlas metrics (on Free: ops/s, connections, storage); Performance Advisor + Query Profiler after moving to M10 | Usage against the Free limits; slow queries and index suggestions later |
| `Server-Timing` header | DB, auth and total time per request (visible in browser DevTools) |
| `/api/health` + an uptime checker (e.g. Better Stack or UptimeRobot free tier) | Up/down alerts |
| `security-alerts` cron (hourly, built M8) | Emails admins on sign-in failure, 403 or 429 spikes, bad signatures, database at 80% of `ATLAS_STORAGE_LIMIT_MB`, email at 80% of the daily cap, failed mail and stopped jobs ([07 §4](07-integrations-jobs.md#4-scheduled-jobs-vercel-cron)) |
| Structured logs `{ requestId, route, userRole, ms, dbMs, status }` | No personal data in logs |
