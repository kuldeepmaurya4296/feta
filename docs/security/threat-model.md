# Threat model: FETA LMS backend

Written in M0 (23 Dec 2026), as [11-vapt §2](../backend/11-vapt.md#2-what-we-protect-threat-model) asks. Update it whenever a feature adds an entry point, a stored field or an outside service. Every threat below names the control that answers it and the test that proves the control. A threat whose test doesn't exist yet is marked with the milestone that adds it.

## 1. What we protect

| Asset | Where it lives | Worst case |
|-------|----------------|------------|
| Money: fees, refunds, coupons, receipts | `fees`, `refunds`, `coupons`, `counters` | A course taken without paying; a refund paid twice; a fake receipt |
| Student personal data: name, phone, email, address, ID proof, photo | `students`, `users`, R2 objects listed in `uploads` | The student list or ID proofs leak |
| Accounts: admin, front desk, trainer, student | `users`, JWT cookie | Admin takeover |
| Learning integrity: quiz answers, module locks, certificates | `quizzes`, `quizAttempts`, `moduleOverrides`, `certificates` | Certificates without finishing the course |
| Availability and cost | Vercel functions, Atlas Free (100 ops/s, 0.5 GB), Gmail (about 500 emails a day), SMS/WhatsApp credit | Site down on admission day; a bill run up by OTP pumping |
| Secrets | `.env` (git-ignored, never committed: checked 23 Dec 2026), Vercel environment settings | Database or payment keys in public |

## 2. Trust boundaries and entry points

```text
 Browser ──(HTTPS, JWT cookie)──► Vercel functions ──(TLS, user/password)──► MongoDB Atlas
    │                               │   ▲   ▲
    │ presigned PUT/GET             │   │   └── Vercel Cron (Bearer CRON_SECRET)
    └──────────► Cloudflare R2 ◄────┘   └────── Razorpay webhook (HMAC signature)
                                        Google OAuth callback (state + PKCE, NextAuth)
                                        Gmail SMTP / WhatsApp / SMS (outbound only)
```

| Entry point | Who can reach it | First line of defence |
|-------------|------------------|-----------------------|
| `/api/v1/*` (REST) | Anyone on the internet | `handler()` wrapper: same-origin check on writes, session, role and ownership, strict zod input, body limit, rate limits |
| `/api/graphql` (queries only) | Signed-in users | Persisted operations in Production, depth/alias/cost limits, field-level permission checks (M4) |
| `/api/auth/*` (NextAuth) | Anyone | Rate limits, same answer for unknown accounts, OTP limits (M1) |
| `/api/webhooks/razorpay` | Razorpay | HMAC signature on the raw body, event id stored once (M3) |
| `/api/cron/*` | Vercel Cron | `Authorization: Bearer CRON_SECRET`, job lease so runs never overlap (M3, M7) |
| `/api/health` | Anyone | Read-only; returns status only, no versions of dependencies, no configuration (M0, built) |
| R2 presigned URLs | Holder of the URL | 10-minute expiry; size and content type bound into the signature (M2) |

## 3. Threats, controls and tests

Grouped by the OWASP API Security Top 10 (2023), the same grouping as `tests/security/`.

| # | Threat | Control | Test | Status |
|---|--------|---------|------|--------|
| T1 | A student changes an id in the URL to read another student's record (BOLA) | Ownership check in every service; `/me/*` ignores ids from the body | Permission matrix, `tests/security/api1-*` | M1 onward |
| T2 | Password guessing, OTP brute force, account enumeration | scrypt hashes; OTP HMAC, 5 tries, expiry; same message for unknown accounts; rate limits keyed by HMAC of the identifier and by IP | `tests/unit/server-basics` (hashes); `tests/integration/handler` (rate limits) | Hashes and rate limits built in M0; sign-in in M1 |
| T3 | Rate limits dodged with a forged `X-Forwarded-For` | Client IP from `ipAddress()` (the header Vercel sets); Semgrep rule `client-ip-from-forwarded-header` | `handler.test.ts` "a forged X-Forwarded-For…" | Built (M0) |
| T4 | Extra fields (`role`, `netFee`, `status`) saved through a form (mass assignment) | Object schemas made strict by `handler()`: unknown keys → 400 | `handler.test.ts` "unknown fields are refused" | Built (M0) |
| T5 | Cross-site form or script makes a signed-in user's browser write data (CSRF) | Writes need an `Origin` equal to the site; cookies `SameSite=Lax` (M1) | `handler.test.ts` "writes from another site…" | Built (M0) |
| T6 | Huge bodies, deep GraphQL queries or OTP pumping exhaust Atlas Free or the SMS bill | 1 MB body limit; OTP daily caps; GraphQL limits (M4); `EMAIL_DAILY_LIMIT` | `handler.test.ts` (413); M1/M4 tests | Body limit built (M0) |
| T7 | Staff-only action called by a student or front desk (function-level authorization) | `access` on every route, checked with `src/lib/permissions.ts` | `handler.test.ts` "signed out → 401; wrong role → 403" | Wrapper built (M0); matrix per route from M1 |
| T8 | Admin skips the emailed code (decision H) | `secondStepPending` refused by `handler()` on every non-public route | `handler.test.ts` "an admin who hasn't entered the emailed code…" | Wrapper built (M0); JWT claim in M1 |
| T9 | Price, coupon or amount changed in the browser | Server prices every order; Razorpay amount re-checked on verify and webhook | `tests/security/api6-*` | M3 |
| T10 | Two parallel requests both take the last seat, coupon use or refund | Conditional updates inside transactions; counters by atomic `$inc` | `database.test.ts` (50 parallel numbers, transaction all-or-nothing); race tests in M3/M4 | Counters and transactions built (M0) |
| T11 | Quiz answers in a response; time limit bypassed | Answers never projected for students; server start time and deadline | `tests/security/api3-*` | M4 |
| T12 | Error pages leak connection strings or stack traces | `handler()` returns a generic message with a reference; details only in logs; scripts strip `mongodb://…` from errors | `handler.test.ts` "crashes give a generic message…" | Built (M0) |
| T13 | Phone, email or OTP written to logs or rate-limit keys | `log` helpers take ids and masked values; rate-limit keys are HMACs; IPs masked in `authEvents` | `handler.test.ts` "no phone number is stored…", masking unit test | Built (M0) |
| T14 | Secret committed to git | `.env*` ignored; gitleaks in CI and as a pre-commit hook; GitHub secret scanning with push protection | `security.yml` → `secrets` job | Built (M0); push protection is a repo setting (see §5) |
| T15 | Vulnerable dependency | `npm audit`, OSV-Scanner nightly, Dependabot weekly; packages pinned to exact versions | `security.yml` | Built (M0) |
| T16 | Server code or secrets bundled for the browser | `import "server-only"` in every `src/server` file; Semgrep rules `server-file-without-server-only` and `shared-code-imports-server` | `security.yml` → `code` job | Built (M0) |
| T17 | Build connects to the database, or runs with wrong settings | Settings read lazily by `src/server/env.ts`; deployments without a database or secret fail with the variable's name | CI "Build without secrets"; env unit tests | Built (M0) |
| T18 | Forged Razorpay webhook or cron call | HMAC check on the raw body; event ids stored once; Bearer secret on cron | `tests/security/api5-*`, `api6-*` | M3, M7 |
| T19 | Seed or reset run against Production by mistake | `db:seed` refuses `feta_lms` and `VERCEL_ENV=production` | `database.test.ts` "the production database name is refused" | Built (M0) |

## 4. Residual risks we accept for now

| Risk | Why accepted | Revisit |
|------|--------------|---------|
| Atlas network access allows `0.0.0.0/0` | Vercel Pro functions have no fixed IPs; fixed egress needs an Enterprise add-on. Mitigated by a long random password, TLS and a `readWrite`-only user on one database. | If an auditor or client requires IP allowlisting |
| Atlas Free has no point-in-time restore | Decision E. Daily export of every collection to R2 (M7). | On moving to Flex/M10 |
| Gmail SMTP daily cap | Decision F. OTP and receipts go first; others wait for the next day. | When daily volume nears 500 |
| Auth.js v5 is published as a beta | Decision A. Exact version pinned; Dependabot ignores major bumps; advisories watched. | Each release |

## 5. Repository settings to turn on (one time, by the repo owner)

These are GitHub settings, not files, so they can't be set from the codebase:

1. **Settings → Code security:** Dependabot alerts and security updates on; secret scanning on; **push protection** on.
2. **Settings → Branches → `main`:** require a pull request, and require the `CI / checks` and `Security` checks to pass before merging.
3. **Each developer's clone:** `git config core.hooksPath .githooks` (runs gitleaks before every commit; needs `brew install gitleaks`).
