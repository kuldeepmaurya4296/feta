# OWASP ASVS 5.0 Level 2: FETA LMS backend checklist

Checked on 26 Dec 2026 against the code in this repository (milestone M8). [11-vapt.md](../backend/11-vapt.md) §1 makes ASVS 5.0 Level 2 the standard for this backend.

**How to read this**
- Each row is a requirement in our own words, under its ASVS 5.0 chapter. The M9 tester maps the rows to the official 5.0.0 item IDs.
- **Pass**: built, with the test or file named as evidence.
- **Partial**: built, with a gap that is written down.
- **Open**: not built yet, with an owner.
- **N/A**: the feature doesn't exist.
- A Fail found while writing this list was fixed the same day and is marked *(fixed 26 Dec)*.

## Summary

| Status | Rows |
|--------|------|
| Pass | 81 (8 of them fixed, improved or added on 26 Dec) |
| Partial | 8 |
| Open | 0 |
| N/A | 1 (plus SAML and client certificates, at the end) |

**Open before launch**
- None — breached-password check (6.3) and R2 30-day `backups/` lifecycle rule (14.4) are both complete.

**Partial, accepted with a reason**
- 3.1: CSP keeps `'unsafe-inline'`.
- 3.3: frames, images and media allow any https source.
- 5.6: uploads are not virus-scanned.
- 6.8: only admins have a second sign-in step.
- 7.3: sessions have no idle timeout.
- 13.6: demo seed data stays in the browser bundle until cut-over.
- 16.5: Vercel keeps runtime logs only briefly.

**Partial, waiting on the owner**
- 10.3: Google redirect URIs, once the Production domain is known.

## V1 Encoding and sanitization

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 1.1 | Output to HTML is encoded by default | Pass | React escapes text. The one raw-HTML spot, `RichNotesRenderer.tsx`, runs `sanitizeHtml` first |
| 1.2 | Rich text from users is cleaned with an allow-list on the server | Pass | `src/server/sanitize.ts` (sanitize-html) for lesson notes and website content. Sanitiser tests in `tests/unit/core.test.ts` |
| 1.3 | No query injection into MongoDB | Pass | Every input is a zod type (strings, never objects, where an id is expected). No `$where` anywhere. Path ids are checked by regex in `src/server/http/params.ts`. Semgrep rule `regex-from-input-without-escape` |
| 1.4 | Exported spreadsheets can't run formulas | Pass | `src/lib/csv.ts` prefixes `= + - @ tab CR` with `'`. Test in `tests/unit/security-headers.test.ts` |
| 1.5 | Email headers can't be injected | Pass *(fixed 26 Dec)* | `queueMessage` now turns line breaks in the subject into spaces. nodemailer builds the headers |

## V2 Validation and business logic

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 2.1 | Every API input is checked on the server, unknown fields refused | Pass | `handler()` runs a strict zod schema before `run`. `tests/integration/handler.test.ts` |
| 2.2 | Prices, discounts and amounts are set by the server, never the browser | Pass | `createOrder` prices from the course and coupon. `tests/integration/payments.test.ts` |
| 2.3 | Business limits are enforced on the server: refund ≤ paid, receipt edits ≤ fee, seats, quiz attempts, unlock rules | Pass | `payments.ts`, `office.ts`, `learning.ts`. Their integration tests |
| 2.4 | A payment is recorded once, even when checkout, webhook and reconcile arrive together | Pass | `settlePaid` guard. k6 `payment-spike.js`: `double_fee_entries` 0 with 50 students at once |
| 2.5 | Automated abuse is slowed: sign-in, codes, registration, enquiries, orders, coupons, uploads | Pass | Rate limits in `src/server/http/rate-limit.ts`, listed in [06](../backend/06-auth-security.md) |
| 2.6 | Steps happen in order: code before registration, admin code before admin pages | Pass | `tests/integration/registration.test.ts`, `auth-routes.test.ts` "admin second step" |

## V3 Web frontend security

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 3.1 | Content-Security-Policy on every response | Partial | `src/lib/securityHeaders.ts`. `'unsafe-inline'` stays in `script-src` and `style-src`: Partial Prerendering can't use nonces (Next.js CSP guide, "Without Nonces"). ZAP reports both as Medium, accepted |
| 3.2 | Framing by other sites is blocked | Pass | `frame-ancestors 'none'` and `X-Frame-Options: DENY` |
| 3.3 | Frames, images and media load only from trusted places | Partial | `https:` is allowed because the centre embeds videos and images from any https host. Only admins add these links. ZAP "wildcard directive" Medium, accepted |
| 3.4 | `nosniff`, Referrer-Policy, Permissions-Policy, COOP set | Pass | `securityHeaders()`. Checked with curl on the Preview-shaped build |
| 3.5 | HSTS on deployments | Pass | Sent when `VERCEL_ENV` is set (2 years, subdomains) |
| 3.6 | Session cookie is HttpOnly, Secure on https, SameSite | Pass | Auth.js defaults (`__Secure-` prefix on https). SameSite is Lax, not Strict, so Google sign-in can return (Nuclei info, accepted) |
| 3.7 | Cross-site writes are refused | Pass | Origin check in `handler()` for every write, Auth.js CSRF token, SameSite Lax. `auth-routes.test.ts` "writes from another site" |
| 3.8 | No personal data kept in browser storage | Pass | API-only mode saves only public keys (`publicPart()` in `LMSContext.tsx`). Smoke run with `CHECK_STORAGE=1` |
| 3.9 | Third-party scripts limited | Pass | Only Razorpay Checkout is allowed in `script-src`. It has no versioned file, so no SRI is possible |

## V4 API and web service

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 4.1 | GraphQL accepts only the app's own queries on deployments | Pass | Persisted documents by sha256 (`src/lib/graphql/documents.ts`). graphql-cop 12/12 on the Preview build |
| 4.2 | GraphQL depth, alias, token and cost limits; no batching; no introspection or suggestions on deployments | Pass | `src/server/graphql/yoga.ts`. `tests/integration/graphql.test.ts` |
| 4.3 | GraphQL is read-only (no mutations) | Pass | Schema has queries only. graphql-cop "mutation over GET" ok |
| 4.4 | Request size limited | Pass | 1 MB REST, 16 KB GraphQL |
| 4.5 | Responses with personal data are not cached by a CDN | Pass | `cache: "private"` → `private, no-store`. Public catalogue only is `cdn-1m` |
| 4.6 | Only the HTTP methods a route defines are answered | Pass | Route files export only their handlers (405 otherwise) |

## V5 File handling

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 5.1 | Upload types and sizes are allow-listed per purpose | Pass | `src/server/services/uploads.ts` `TYPES` and rules. `uploads.test.ts` |
| 5.2 | Uploaded bytes match the claimed type (magic bytes), size and type checked after upload | Pass | `completeUpload` and `looksLike` read the first 16 bytes from R2 |
| 5.3 | Files are private; downloads use short presigned links | Pass | R2 private bucket, presigned GET |
| 5.4 | Downloads of archives are attachments, never rendered | Pass | `Content-Disposition: attachment` for zip |
| 5.5 | Unfinished uploads are removed | Pass | `cleanup` cron (pending uploads older than 1 day) |
| 5.6 | Uploaded files scanned for malware | Partial | No scanner. Files are never run on the server, are served from the R2 domain (not ours), and come only from signed-in students and staff. Revisit if public uploads are added |

## V6 Authentication

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 6.1 | Passwords of 8 to 128 characters of any kind | Pass *(fixed 26 Dec)* | `passwordSchema` had a "letters and a number" rule. ASVS allows no composition rules, so it was removed. `tests/unit/auth-basics.test.ts` "password rules" |
| 6.2 | Common passwords refused | Pass *(fixed 26 Dec)* | `common-passwords.ts` now holds every 8+ character entry of SecLists 10k (2,100). The old list skipped pure-letter and pure-digit passwords |
| 6.3 | New passwords checked against breached passwords | Pass *(fixed 26 Dec)* | `isBreachedPassword` (`password.ts`) queries Have I Been Pwned k-anonymity range API (only 5 SHA-1 hex chars leave the server, fails open on timeout/error) on reset, change and staff passwords (`auth.ts`, `office.ts`). `tests/unit/auth-basics.test.ts` |
| 6.4 | Passwords stored with a slow hash | Pass | scrypt N=2^15, r=8, p=3 (`password.ts`), `needsRehash` for later |
| 6.5 | Guessing is slowed without locking people out | Pass | 10 tries per address+account per 15 min. After 10 failures in an hour the account signs in by code only (`sign-in.ts`) |
| 6.6 | One-time codes: random, hashed, short-lived, few tries, single use | Pass | `otp.ts`: 6 digits, HMAC-hashed, `OTP_EXPIRY_MINUTES` (5), `OTP_MAX_ATTEMPTS` (5) counted atomically, deleted on use (`findOneAndDelete`). `auth.test.ts` |
| 6.7 | Sign-in doesn't reveal whether an account exists | Pass | `auth.test.ts` "a wrong password and an unknown account get the same answer" and "the same answer for unknown accounts" (codes) |
| 6.8 | Admins use a second factor | Partial | Emailed code after every admin sign-in (decision H). Students, trainers and front desk use one factor, by decision |
| 6.9 | Password reset by emailed code ends other sessions | Pass | `resetPassword` bumps `tokenVersion`. `auth.test.ts` |
| 6.10 | Changing the password needs the current one | Pass | `changePassword`. `auth-routes.test.ts` |

## V7 Session management

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 7.1 | Session tokens are random and protected | Pass | Encrypted Auth.js JWT with a random `sessionId` (18 bytes). `AUTH_SECRET` ≥ 32 characters |
| 7.2 | Sessions end after a fixed time | Pass | Students `SESSION_TTL_DAYS` (7), staff 24 hours (`claims.ts`) |
| 7.3 | Inactivity timeout set by risk | Partial | No idle timeout. Decision: students use shared phones less than staff; staff sessions already end daily. Revisit after UAT |
| 7.4 | Sign-out ends the session on the server | Pass *(fixed 26 Dec)* | Sign-out only cleared the cookie, so a copied cookie kept working for 7 days. Now `events.signOut` records `revoked:<sessionId>`: refused on every write and within 5 minutes on reads. `auth-routes.test.ts` "signing out through Auth.js" |
| 7.5 | Sign out everywhere, and password change, end all sessions | Pass | `tokenVersion`. `auth-routes.test.ts` |
| 7.6 | A switched-off account stops at once on writes | Pass | `verifyClaims` re-reads the user on writes. `auth-routes.test.ts` |
| 7.7 | The browser never sees session internals | Pass | The `session` callback returns ids, role and status only |

## V8 Authorization

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 8.1 | Deny by default: every route states who may call it | Pass | `handler({ access })`. The permission matrix reads every route file and fails on one it can't classify. Semgrep rule `route-segment-config-not-allowed` keeps route files to handlers |
| 8.2 | Every route × every role behaves as the permission table says | Pass | `tests/integration/permission-matrix.test.ts` (all routes × visitor, student, trainer, front desk, admin) |
| 8.3 | People see only their own records (no IDOR) | Pass | `studentScope`, `batchScope`, `assertStudentInScope` in `rbac.ts`. Route tests per area |
| 8.4 | Fields are limited both ways (no mass assignment, no extra data out) | Pass | Strict schemas in. Projections out never include `passwordHash`, `tokenVersion` or quiz answers |
| 8.5 | The last admin can't be removed or demoted | Pass | `keepOneAdmin` in `office.ts`. `office.test.ts` |
| 8.6 | Staff actions on money and people are recorded | Pass | `activityLog` via `audit()` |

## V9 Self-contained tokens

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 9.1 | Tokens are signed and encrypted with a server secret | Pass | Auth.js JWE. Tampered or foreign tokens refused (`auth-routes.test.ts`) |
| 9.2 | Claims are validated before use | Pass | `claimsSchema` (strict). Unknown claims refused |
| 9.3 | Tokens can be revoked | Pass | `tokenVersion`, staff expiry, `revoked:` grants |

## V10 OAuth and OIDC

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 10.1 | Google sign-in uses state and PKCE | Pass | Auth.js Google provider defaults |
| 10.2 | Accounts link only on a verified Google email, by our own code | Pass | `googleSignIn` in `sign-in.ts` (no automatic linking). `auth.test.ts` |
| 10.3 | Redirect URIs fixed in the Google console | Partial | Owner task when the Production domain is known ([10](../backend/10-deployment.md)) |

## V11 Cryptography

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 11.1 | Only `node:crypto` and vetted libraries | Pass | No home-made crypto |
| 11.2 | Secrets and signatures compared in constant time | Pass | `timingSafeEqual` for cron secret, webhook and checkout signatures, codes |
| 11.3 | Random values from a CSPRNG | Pass | `randomBytes` in `ids.ts` |
| 11.4 | Identifiers in counters are keyed hashes, not raw | Pass | HMAC keys in `rate-limit.ts` |

## V12 Secure communication

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 12.1 | HTTPS only for users | Pass | Vercel, HSTS, `upgrade-insecure-requests` on deployments |
| 12.2 | Server-to-server traffic is encrypted | Pass | Atlas TLS (`mongodb+srv`), R2 and Razorpay over https, SMTP with TLS |
| 12.3 | The server calls only fixed hosts | Pass | Outbound requests go only to Razorpay's API and R2 (`src/server/integrations/`). Live-class and video links are stored and shown, never fetched by the server |

## V13 Configuration

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 13.1 | No secrets in the repository | Pass | `.env*` git-ignored. gitleaks in CI. Secret scan of every file: none |
| 13.2 | Deployments refuse to start without required secrets, and the fake gateway never runs on Production | Pass | `env.ts` `superRefine` |
| 13.3 | Debug features off on deployments | Pass | GraphiQL and introspection only locally (406 on the Preview build). Errors masked with a reference |
| 13.4 | Dependencies have no known high issues | Pass | `npm audit`: 0. OSV and Dependabot in CI |
| 13.5 | No server code or secrets in the browser bundle | Pass | `npm run bundle:check` (CI) |
| 13.6 | Only real data reaches the browser | Partial | Demo seed (`src/data`, including demo quiz answers) is still bundled for browser-only mode. Remove at cut-over (plan M8) |

## V14 Data protection

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 14.1 | Students can export their data and ask for changes or deletion | Pass | `me/export`, `me/privacy-requests` (DPDP) |
| 14.2 | Logs hold no bodies, passwords, tokens or raw contact details | Pass | `log.ts` `redact`, `maskEmail`, `maskPhone`. Masked IPs in `authEvents` |
| 14.3 | Data is kept only as long as needed | Pass | TTLs: `authEvents` 180 days, rate limits by window. `cleanup` cron: failed mail 90 days, unfinished Google sign-ups 30 days |
| 14.4 | Backups are private and expire | Pass *(configured 25 Dec)* | Daily backup to private R2 bucket `feta-lms-media` with 30-day `backups/` lifecycle rule (`delete-backups-after-30-days`) configured |
| 14.5 | Personal data stays in India | Pass | Atlas region in India ([03](../backend/03-database.md)), Vercel function region next to it |

## V15 Secure coding and architecture

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 15.1 | Threat model written and kept current | Pass | [threat-model.md](threat-model.md) |
| 15.2 | Money and certificates change in transactions | Pass | `withTransaction` (majority writes). `database.test.ts` rollback |
| 15.3 | Concurrency can't corrupt numbers or double-count | Pass *(improved 26 Dec)* | Numbered transactions wait in one line (`inLine: "numbers"`): 50 payments at once, 0 aborts, receipt numbers without gaps. `database.test.ts` |
| 15.4 | Every function has time and size limits | Pass | `maxDuration` per route, body limits, GraphQL cost |
| 15.5 | Builds are reproducible from the lockfile | Pass | `npm ci` in CI |

## V16 Security logging and error handling

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 16.1 | Security events are logged with who, what, when | Pass | `authEvents` (sign-ins, failures, codes, denials, rate limits, password changes) |
| 16.2 | Unusual activity raises an alert to a person | Pass *(added 26 Dec)* | Hourly `security-alerts` cron emails admins: sign-in failure, 403 and 429 spikes, bad signatures, storage at 80%, email cap, failed mail, stopped jobs. `security-alerts.test.ts` |
| 16.3 | Errors never show internals | Pass | `handler()` answers "Something went wrong" with a reference. GraphQL masked errors |
| 16.4 | Bad signatures can't be used to fill the database | Pass | Counted in hourly expiring counters, not one record each |
| 16.5 | Logs kept long enough for an investigation (CERT-In: 180 days) | Partial | `authEvents` and `activityLog` are kept 180 days or more. Vercel runtime logs are short-lived. A log drain is a decision for M10 |

## V17 WebRTC

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 17.1 | WebRTC media security | N/A | Live classes open an external meeting link. The LMS carries no audio or video |

## Not applicable

| Area | Why |
|------|-----|
| SAML | Not used |
| Client certificates | Not used |
