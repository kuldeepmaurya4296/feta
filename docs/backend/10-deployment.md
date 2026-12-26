# 10 · Deployment on Vercel

Everything deploys as one Vercel project: pages, REST and GraphQL Route Handlers (serverless Node.js functions), webhooks and cron jobs. No separate API server.

## 1. One-time setup

| Step | Where | Detail |
|------|-------|--------|
| 1 | Vercel → New Project → import `kuldeepmaurya4296/feta` | Framework: Next.js. Root: repo root. Install: `npm ci`. Build: `npm run build`. |
| 2 | Project → Settings → Functions | Fluid compute **on**. Node.js 22 (or the newest LTS Vercel offers). Function region: same as the Atlas cluster (decision D), e.g. `bom1` Mumbai if the cluster is in AWS ap-south-1. |
| 3 | Project → Settings → Environment Variables | Add every variable from [01-env-review](01-env-review.md) for Development, Preview and Production separately. Mark secrets "Sensitive". Auth.js detects Vercel and trusts its host; set `AUTH_TRUST_HOST=true` only if sign-in fails with an `UntrustedHost` error. |
| 4 | Domains | Production domain **`learnatfeta.com`** on the Production environment, and `www.learnatfeta.com` as a permanent (308) redirect to it. At the domain registrar, add the DNS records Vercel shows (an `A` record for the apex, a `CNAME` for `www`). In Production set `NEXT_PUBLIC_SITE_URL=https://learnatfeta.com` and `NEXTAUTH_URL=https://learnatfeta.com`. |
| 5 | MongoDB Atlas | Create a separate Atlas project for Production with one **Free** cluster (decision E; one Free cluster per project), in the region chosen for the Vercel functions (do this before step 2). Turn on the free daily snapshot if Atlas offers it. `MONGODB_MAX_POOL_SIZE=5`. Database user with `readWrite` on `feta_lms` only. Network access: Vercel functions don't have fixed IPs on Pro, so allow `0.0.0.0/0` **and** rely on a long random password, TLS and the least-privilege user. (Fixed egress IPs need Vercel's Secure Compute, an Enterprise add-on.) |
| 6 | Cloudflare R2 | Create the buckets, CORS (site origins, `PUT`/`GET`), lifecycle rules, and an API token scoped to the bucket. |
| 7 | Razorpay | Webhook URL `https://learnatfeta.com/api/webhooks/razorpay` with events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`; copy the secret to `RAZORPAY_WEBHOOK_SECRET`. Use a separate test-mode webhook pointing at a fixed Preview alias. |
| 8 | Google Cloud Console | OAuth client (Web application). Authorised JavaScript origin `https://learnatfeta.com`. Redirect URIs: `https://learnatfeta.com/api/auth/callback/google`, the same path on the fixed Preview alias, and `http://localhost:3000/api/auth/callback/google`. Scopes `openid email profile`. Publish the consent screen (in Testing mode only listed test users can sign in). |
| 9 | Email (decision F) | Dedicated FETA Gmail account with 2-Step Verification and an app password; `SMTP_FROM` = that address; `EMAIL_DAILY_LIMIT=450`. Later, when moving to a transactional provider: verify the sending domain (SPF, DKIM, DMARC) and change the `SMTP_*` values. |
| 10 | Monitoring | Spend Management limits, uptime check on `https://learnatfeta.com/api/health`, Atlas alerts, optional Sentry. |

## 2. `vercel.json`

```json
{
  "regions": ["bom1"],
  "crons": [
    { "path": "/api/cron/outbox",              "schedule": "*/5 * * * *" },
    { "path": "/api/cron/live-reminders",      "schedule": "*/15 * * * *" },
    { "path": "/api/cron/live-finalize",       "schedule": "*/15 * * * *" },
    { "path": "/api/cron/reconcile",           "schedule": "15 * * * *" },
    { "path": "/api/cron/practical-reminders", "schedule": "30 3 * * *" },
    { "path": "/api/cron/fee-reminders",       "schedule": "30 4 * * 1" },
    { "path": "/api/cron/daily-stats",         "schedule": "0 19 * * *" },
    { "path": "/api/cron/cleanup",             "schedule": "0 20 * * *" },
    { "path": "/api/cron/backup-export",       "schedule": "0 21 * * *" }
  ]
}
```

- Built so far (M3): `outbox` and `reconcile` are in `vercel.json`; the others are added with their milestones.
- Cron jobs run on Production deployments only. Vercel sends `Authorization: Bearer $CRON_SECRET`.
- Time limits are set in each route file with `export const maxDuration`: 10 (normal), 30 (reports, CSV exports), 60 (cron), 300 (`backup-export`). With Cache Components on, `maxDuration` is the only route segment config used.
- Pick the region code that matches your Atlas cluster; `bom1` is right only if the cluster is in Mumbai.

## 3. Release flow

```text
feature branch ──push──► Vercel Preview (own URL, own DB feta_lms_pr_<n>, preview bucket, Razorpay test)
      │                       └─ CI: checks + security + ZAP baseline + e2e against the Preview URL
      └──PR merged──► main ──► Production deploy
                                  └─ smoke test: /api/health, sign in, catalogue
```

- **Database changes:** expand → deploy → contract. Add new fields/indexes first (old code ignores them), deploy code that uses them, remove old fields in a later release. Run `npm run db:migrate` and `npm run db:indexes` against Production before promoting a release that needs them.
- **Rollback:** Vercel Instant Rollback to the previous deployment. Because of expand/contract, the old code still works with the database.
- **Kill switches:** `settings.features.onlinePayments` (and similar) lets an admin pause online payments or registrations during an incident without a deploy ([11 §8](11-vapt.md#8-incident-response-and-breach-reporting)).

## 4. Switching the app from browser data to the API

Do it area by area (order in plan.md), **on Preview and Development only**. Production shows the public website only, with sign-in and registration turned off, until every area is on the API and the launch gates pass (M10). Real students never use a half-switched app where some data is in the browser and some on the server. For each area:

1. Build and test the endpoints (integration + permission tests green).
2. Change the area's client service in `src/services/` from the store to `http.ts` / `gqlFetch`.
3. Deploy to Preview; Playwright passes against it.
4. Merge to `main`; the area stays behind the closed sign-in in Production.
5. When every area is on the API: delete the localStorage store, the demo controls, and set `NEXT_PUBLIC_DEMO_MODE=false`.

Data already entered in the browser demo is not migrated. Production starts from the seed (catalogue, settings, website content) plus real registrations.

## 5. Go-live checklist

- [ ] `.env*` ignored in git; no secrets in the repo history (gitleaks over the full history).
- [ ] VAPT launch gate passed ([11 §6](11-vapt.md#6-severity-fix-times-and-the-launch-gate)); quality gates passed ([09 §8](09-testing.md#8-quality-gates-no-known-bugs-at-launch)); UAT signed off.
- [ ] Fresh Production credentials (not the ones used in development).
- [ ] `NEXT_PUBLIC_DEMO_MODE=false`; demo controls removed.
- [ ] Atlas Production Free cluster in its own project, same region as the Vercel functions; daily `backup-export` succeeded; restore drill done from an export.
- [ ] Razorpay live keys + live webhook; one real ₹1 payment and refund tested.
- [ ] Gmail SMTP sends from the FETA address; OTP email arrives in under 30 s; the daily cap tested with a low `EMAIL_DAILY_LIMIT` on Preview.
- [ ] Google sign-in works for an existing student, an existing staff member and a new user (who lands on `/register/complete`); consent screen published.
- [ ] R2 CORS and lifecycle rules set; upload and download of each file type tested.
- [ ] All cron jobs show a successful run.
- [ ] Load test passed on Preview at expected admission-day traffic.
- [ ] Two-step sign-in on GitHub, Vercel, Atlas, Cloudflare, Razorpay, Google Cloud and the FETA Gmail account.
- [ ] Incident runbook written with names and phone numbers; kill switches tested.
- [ ] Permission matrix and Playwright suite green against Production-like Preview.
- [ ] Spend limits and alerts on (Vercel, Atlas, Cloudflare).
- [ ] Privacy policy version set; consent screen live.
