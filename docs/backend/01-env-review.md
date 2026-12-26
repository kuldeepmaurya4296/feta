# 01 · Environment review (`.env`)

Reviewed 22 Dec 2026. This file names variables only. It never copies a value. Real values live in `.env` on your machine and in Vercel's environment settings, never in git.

## 1. Fix before anything else

| # | Problem | Risk | Action |
|---|---------|------|--------|
| 1 | **Fixed 22 Dec 2026.** `.gitignore` had `.env*` commented out | A `git add .` would have pushed every secret to GitHub | `.env*` and `!.env.example` are back; `git check-ignore -v .env` confirms `.env` is ignored. Keep it that way. |
| 2 | The values in `.env` were opened during an AI-assisted session on 22 Dec 2026 | Low, but secrets left the machine once | Before go-live, create fresh production credentials (Mongo user, R2 key, Razorpay live keys, Gmail app password, Google secret, `AUTH_SECRET`, `CRON_SECRET`). Keep today's values for development only. |
| 3 | One set of credentials is used for every purpose | A dev mistake can touch production data | Use three environments: Development, Preview, Production, each with its own database, R2 bucket and Razorpay mode (see section 4) |

## 2. Variable by variable

| Variable | Status | Used for | Notes / action |
|----------|--------|----------|----------------|
| `NEXT_PUBLIC_SITE_URL` | Set | Sitemap, robots, page metadata, the verify address printed on certificates, links in emails (`src/lib/site.ts`) | Keep. Production: `https://learnatfeta.com`. Development: `http://localhost:3000`. Preview: unset, so pages fall back to `https://learnatfeta.com`. |
| `NEXT_PUBLIC_APP_URL` | Set | Same as above | **Duplicate** of `NEXT_PUBLIC_SITE_URL`. Remove one; keep `NEXT_PUBLIC_SITE_URL` (already used in `src/app/sitemap.ts`). |
| `NEXT_PUBLIC_DEMO_MODE` | `true` | Demo helpers | Must be `false` in Preview and Production once the API is live. |
| `APP_TIMEZONE` | `Asia/Kolkata` | Attendance dates, cron times, receipts | Keep. All date-only fields are computed in this zone on the server. |
| `MONGODB_URI` | Set (Atlas, 3-host replica set string) | Database | Works. Prefer the shorter `mongodb+srv://` form from Atlas. Add `appName=feta-lms` for Atlas monitoring. Do **not** put pool options in the URI; set them in code (see [02-architecture](02-architecture.md)). |
| `MONGODB_DB_NAME` | `feta_lms` | Database name | `feta_lms_dev` (Development), `feta_lms` (Production). Preview derives `feta_lms_pr_<number>` from `VERCEL_GIT_PULL_REQUEST_ID` ([09 §7](09-testing.md#7-ci-github-actions)); load tests use `feta_lms_load`, security scans `feta_lms_vapt`. |
| `AUTH_SECRET` | Set | Signing and encrypting the NextAuth JWT session cookie | Keep (decision A). NextAuth v5 reads `AUTH_SECRET`; `src/server/env.ts` also passes it as `secret` explicitly. Generate a new one for Production; changing it signs everyone out. |
| `NEXTAUTH_SECRET` | Set, same value as `AUTH_SECRET` | Older NextAuth name for the same secret | Keep, equal to `AUTH_SECRET` (decision A). `env.ts` accepts either name, so one can be dropped later without a code change. |
| `NEXTAUTH_URL` | Set | Base URL for NextAuth callbacks | Keep (decision A). Development: `http://localhost:3000`. Production: `https://learnatfeta.com`. Preview: leave it unset (Auth.js trusts the Vercel host) or set the fixed Preview alias that Google allows. NextAuth routes stay at the default `/api/auth/*`, so no path goes in this value. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Set | Google sign-in for everyone (decision B) | Keep. Redirect URIs in Google Cloud Console: `https://learnatfeta.com/api/auth/callback/google` for Production, the fixed Preview alias and `http://localhost:3000`. Scopes `openid email profile` only. Use a separate OAuth client for Production. |
| `SESSION_TTL_DAYS` | `7` | Session length | Keep. Staff sessions could be shorter (1 day); see [06-auth-security](06-auth-security.md). |
| `OTP_EXPIRY_MINUTES` | `5` | OTP expiry | Keep. |
| `OTP_MAX_ATTEMPTS` | `5` | Wrong-code limit | Keep. Add `OTP_RESEND_SECONDS=60` and `OTP_DAILY_LIMIT=10` (per identifier) to cap SMS/WhatsApp cost. |
| `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Test keys | Checkout | Same value twice is fine (the public one is meant for the browser). Live keys only in Production. |
| `RAZORPAY_KEY_SECRET` | Test secret | Creating orders, verifying signatures | Server only. |
| `RAZORPAY_WEBHOOK_SECRET` | **Empty** | Verifying webhooks | **Required** before payments go live. Create the webhook in the Razorpay dashboard (events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`) and paste its secret. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_S3_ENDPOINT` | Set | File storage | Scope the R2 API token to the one bucket with Object Read & Write only. |
| `R2_BUCKET_NAME` | `feta-lms-media` | Bucket | One bucket per environment: `feta-lms-media-dev`, `-preview`, `feta-lms-media`. |
| `R2_PUBLIC_URL` | Empty | Public files | Fine for a private bucket. Optional later: a second, **public** bucket on a custom domain for thumbnails and reel covers so they are served by Cloudflare's CDN for free (see [07-integrations-jobs](07-integrations-jobs.md)). |
| `SMTP_HOST`/`PORT`/`SECURE`/`USER`/`PASS`/`FROM` | Gmail, port 465 | Email in every environment for now (decision F) | Keep. A personal Gmail account sends to about **500 recipients a day** (Google Workspace about 2,000). Use a dedicated FETA Gmail account with 2-Step Verification and an app password, not a personal inbox. `SMTP_FROM` must be that Gmail address (or an alias verified in Gmail's "Send mail as"), or Gmail rewrites it. The dispatcher caps sending at `EMAIL_DAILY_LIMIT` ([07 §3](07-integrations-jobs.md#3-messages-email-whatsapp-sms)). When daily volume nears ~500, move to a transactional provider by changing only these values. |
| `SUPPORT_EMAIL` | Set | Reply-to, contact page | Keep. |
| `WHATSAPP_*` | Provider set, token **empty** | WhatsApp | Empty means the channel is off: the dispatcher sends email only (decision 4). |
| `SMS_*` | Provider set, key **empty** | SMS / phone OTP | Same: off until a key is added. Phone OTP falls back to email/WhatsApp codes while off. DLT registration is required in India before SMS templates work. |
| `CRON_SECRET` | Set | Vercel Cron auth | Keep. Vercel sends it as `Authorization: Bearer <CRON_SECRET>`. |

## 3. Variables to add

| Variable | Why |
|----------|-----|
| `EMAIL_DAILY_LIMIT` (default `450`) | Keeps Gmail under its ~500/day limit, with room for OTP and receipts (decision F). |
| `ATLAS_STORAGE_LIMIT_MB` (default `512`) | The Atlas plan's storage. The hourly `security-alerts` job emails admins at 80%. Set 5120 after moving to Flex. |
| `OTP_RESEND_SECONDS`, `OTP_DAILY_LIMIT` | Cost and abuse caps for OTP. |
| `MONGODB_MAX_POOL_SIZE` (`5` on Atlas Free, `10` after moving to Flex/M10) | Atlas Free allows 500 connections in total across all function instances. |
| `GRAPHQL_PERSISTED_ONLY` (`true` in Production) | Only allow known GraphQL operations (cost and safety). |
| `LOG_LEVEL` (`info` / `debug`) | Quieter logs in Production. |
| `SENTRY_DSN` (optional) | Error tracking on the free tier. |
| `E2E_BASE_URL` (CI only) | Run browser tests against a Preview URL. |

Server-only variables must never start with `NEXT_PUBLIC_`. Read them through one typed module, `src/server/env.ts`, which validates them with zod at start-up and fails fast if one is missing.

## 4. Environments

| | Development (your machine) | Preview (every pull request) | Production |
|---|---|---|---|
| Database | Atlas Free cluster in the non-production Atlas project, `feta_lms_dev` | Same Free cluster, one database per pull request (`feta_lms_pr_<number>`), seeded by CI and dropped when the PR closes | Atlas **Free** cluster in its own Atlas project (decision E; Atlas allows one Free cluster per project), `feta_lms`. Flex or M10 when an [upgrade trigger](08-performance-cost.md#atlas-free-tier-limits-and-upgrade-triggers) is hit. |
| R2 bucket | `feta-lms-media-dev` | `feta-lms-media-preview` (lifecycle rule: delete after 7 days) | `feta-lms-media` |
| Razorpay | Test keys | Test keys | Live keys |
| Email | Gmail SMTP or a log-only transport | Log-only transport (no real emails) | Gmail SMTP with the daily cap (decision F); a transactional provider when volume nears ~500/day |
| WhatsApp / SMS | Off | Off | On when keys are added |
| `NEXT_PUBLIC_DEMO_MODE` | `true` until the API replaces it | `false` | `false` |

Set Preview and Production values in **Vercel → Project → Settings → Environment Variables**, and pull them locally with `vercel env pull .env.local`.
