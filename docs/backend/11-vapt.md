# 11 · Security testing and VAPT

VAPT = Vulnerability Assessment (automated scanning for known weaknesses) + Penetration Testing (a person trying to break in the way an attacker would). This file says what is tested, when, by whom, with which tools, and what must be true before launch.

Security testing runs in three layers. Each catches what the one before misses.

| Layer | When | Who | Section |
|-------|------|-----|---------|
| 1. Security tests in code | Every push (CI) | Developer | [§3](#3-layer-1-security-tests-in-the-codebase-every-push) |
| 2. Automated scanning (SAST, secrets, dependencies, DAST) | Every pull request + nightly | CI | [§4](#4-layer-2-automated-scanning) |
| 3. Manual penetration test | Once before launch (milestone M9), then yearly and after big changes | An independent tester, not the developer who built it | [§5](#5-layer-3-manual-penetration-test-before-launch) |

## 1. Standards we test against

| Standard | How it is used |
|----------|----------------|
| **OWASP ASVS 5.0, Level 2** | Acceptance checklist. Every Level 2 requirement that applies to this app is marked pass / fail / not applicable in `docs/security/asvs-l2.md` (created in M8). Level 2 is the level OWASP suggests for apps that handle personal data and payments. |
| **OWASP API Security Top 10 (2023)** | The abuse-case test list in [§3](#3-layer-1-security-tests-in-the-codebase-every-push) is grouped by it. |
| **OWASP Web Security Testing Guide (WSTG)** | Test procedures the manual tester follows. |
| **OWASP Top 10 (current edition)** | Summary categories in the VAPT report. |
| **CVSS** (v3.1 or 4.0, as the tester reports) | Severity score for every finding. |

## 2. What we protect (threat model)

Write this down once in M0 and update it when a feature changes. The tests below come from it.

| Asset | Worst case | Main threats |
|-------|-----------|--------------|
| Money (fees, refunds, coupons) | Course taken without paying; refund paid twice; fake receipt | Price tampering, replayed or forged webhooks, race conditions, refund over the limit, coupon reuse |
| Student personal data (name, phone, email, address, ID proofs, photos) | Leak of ID proofs or the student list | Another student's record by changing an id (BOLA), trainer reading other batches, open file links, data in logs, export abuse |
| Accounts (admin, front desk, trainer, student) | Admin takeover | Password guessing, OTP brute force, bypassing the admin second step, Google linking to a wrong email, stolen session cookie, stale token after an account is switched off, fake registrations with someone else's contact |
| Learning integrity (quiz answers, module locks, certificates) | Certificates without finishing the course | Quiz answers leaked in responses, time limit bypass, extra attempts by racing requests, unlocking modules by calling staff endpoints |
| Availability and cost | SMS/WhatsApp bill run-up; Atlas Free limit used up; site down on admission day | OTP pumping, scraping, expensive GraphQL queries, cron endpoints called by outsiders |

Trust boundaries: browser ↔ Vercel functions; Vercel ↔ MongoDB Atlas; Vercel ↔ R2 (presigned URLs mean the browser talks to R2 directly); Razorpay → our webhook; Vercel Cron → cron routes; Google → our OAuth callback.

## 3. Layer 1: security tests in the codebase (every push)

These are Vitest integration tests in `tests/security/`, run in CI with the other tests ([09-testing](09-testing.md)). A failing test blocks the merge. Each row is at least one test.

### API1 · Broken object level authorization (BOLA / IDOR)
- Every route with an id in the path or body is called by: the owner, another student, a trainer of another batch, front desk, admin. Only the allowed callers get 2xx; the rest get 403 or 404. This is generated from the route list (the permission matrix), so a new route without rows fails CI.
- `/me/*` routes ignore any `studentId` sent in the body or query.
- `GET /files/:fileId` for another student's ID proof → 403. File ids that don't exist and ids the caller can't see return the same 404, so ids can't be probed.
- Receipts, certificates (by id), support tickets, submissions, quiz attempts: same checks.

### API2 · Broken authentication
- Wrong password and unknown account give the same message and similar response time (no account enumeration). Same for OTP request: "If this account exists, a code was sent."
- OTP: 6th wrong try voids the code; an expired code fails; a used code fails; a code for one purpose (reset) can't be used for another (sign-in); a code for one identifier can't sign in another.
- Rate limits on sign-in and OTP hold, and can't be bypassed by sending a fake `X-Forwarded-For` (the client IP comes from `ipAddress()` in `@vercel/functions`).
- JWT: a tampered or expired cookie is rejected; a token issued before a password change or account switch-off stops working within 5 minutes, and at once on admin and money routes.
- Google: an unverified Google email is refused; a Google email matching an account whose email was never verified asks for an OTP before linking; Google never creates a staff account.
- `/login?next=` only accepts paths inside the app (`https://evil.example`, `//evil.example` and `/\evil.example` all fall back to the home page).
- Sign-out clears the cookie; "sign out everywhere" bumps `tokenVersion`.
- Admin second step (decision H): with `secondStepPending`, every admin REST route and GraphQL field is refused, whether the first step was password or Google; the code can't be skipped by calling `update()` from the browser with a forged value (the `jwt` callback only clears the flag after the server verified the code).
- Registration (decision G): `/registrations` without a valid code for the same contact is refused; registration codes can't be used to sign in, and sign-in codes can't be used to register.

### API3 · Broken object property level authorization (mass assignment, data exposure)
- Every PATCH/POST body schema is strict: unknown keys → 400. A student sending `status`, `rollNo`, `role`, `netFee` or `discount` to `/me/profile` changes nothing.
- Snapshot tests on responses: quiz answers, password hashes, OTP hashes, `googleSub`, R2 keys of ID proofs, `tokenVersion` and other students' phone numbers never appear in responses meant for students or the public.
- GraphQL: a front-desk user asking for a finance field gets `null` + an error.

### API4 · Unrestricted resource consumption
- Request body over 1 MB → 413. Page size over 50 → clamped. Search text over 100 characters → 400.
- GraphQL: depth over 6, more than 10 aliases, over the cost limit, a non-persisted query in production mode, or a batched array of operations → refused.
- OTP daily cap per identifier and per IP; enquiry and coupon-check limits; data export 3 a day.
- Uploads: presign refuses sizes above the purpose limit; the signed URL is bound to the declared size and content type.

### API5 · Broken function level authorization
- Every staff route called with a student session → 403; every admin-only route called by front desk and trainer → 403 (`settings`, `staff`, `coupons`, refunds, payment edits, course and website edits).
- Cron routes without the right `Authorization` header → 401. The OpenAPI document and GraphiQL are not served in production.

### API6 · Unrestricted access to sensitive business flows
- Price comes from the server: a changed amount, course id or coupon in the browser has no effect on what Razorpay charges.
- Two parallel payments with the last use of a coupon → only one discount is applied (the rule for the loser is in [07 §1](07-integrations-jobs.md#1-razorpay)).
- Two parallel registrations for the last seat → one succeeds, one gets 409.
- Two parallel refunds that together exceed the refundable amount → one succeeds.
- Two parallel quiz submissions → one attempt is counted. A submission after the deadline (server clock) is refused or scored as the rules say.
- Calling the next module's lesson endpoint while it is locked → 403. Claiming a certificate before eligibility → 403.
- Webhook replay: the same Razorpay event twice changes nothing the second time; a webhook with a bad signature → 400 and nothing changes.

### API7 · Server-side request forgery
- The server never fetches a URL a user typed. Lesson video links and resource links are stored and shown, not fetched. A test checks that no service calls `fetch` with user input (Semgrep rule, [§4](#4-layer-2-automated-scanning)).

### API8 · Security misconfiguration
- Response headers on pages and APIs: HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP with `frame-ancestors 'none'`, no `X-Powered-By` (already off in `next.config.ts`).
- Errors never include stack traces, MongoDB messages or file paths.
- CORS: API routes send no `Access-Control-Allow-Origin` (same-origin only); the R2 bucket allows only the site origins.
- Production browser source maps are off (the Next.js default; a test fails if `productionBrowserSourceMaps` is turned on).

### API9 · Improper inventory management
- The route list in the permission matrix is generated from `src/app/api/**/route.ts`, so no route exists without tests.
- Old or debug routes (`/api/v1/openapi.json`, GraphiQL, seed endpoints) return 404 in production. There are no seed or reset endpoints at all: seeding is a CLI script.

### API10 · Unsafe consumption of APIs
- Razorpay data is checked, not trusted: after verifying the signature, the server fetches the order or payment and compares amount, currency, order id and status with its own record.
- Google profile data is validated (email format, verified flag) before use.

### Web and data checks
- **XSS:** lesson notes and other rich text are sanitised on the server; a test stores `<img src=x onerror=…>` and `<script>` in every free-text field (names, notes, enquiry message, ticket text, certificate name) and checks the stored value and the rendered page. React escapes text by default; any `dangerouslySetInnerHTML` gets a test.
- **NoSQL injection:** `?status[$ne]=x` and JSON bodies with `{ "$gt": "" }` → 400 from zod. Search text is escaped before it goes into a regex.
- **ReDoS:** search input with long repeated characters returns within the time budget.
- **CSV injection:** report cells starting with `=`, `+`, `-` or `@` are prefixed with `'`.
- **Files:** SVG, HTML, JavaScript and files whose first bytes don't match the declared type are refused at `complete`; downloads of non-images are sent with `Content-Disposition: attachment`.
- **CSRF:** a non-GET request without the same-site `Origin` header or without `Content-Type: application/json` → 403 (webhook and cron routes are the only exceptions, and they have their own signatures).

## 4. Layer 2: automated scanning

| Check | Tool (free) | When | Fails the build when |
|-------|-------------|------|----------------------|
| Static code analysis (SAST) | **Semgrep** Community Edition with the OWASP, TypeScript, Next.js and Node rule packs, plus our own rules (no `fetch` with user input, no `dangerouslySetInnerHTML` without the sanitiser, no `$where`, every route file uses `handler()`) | Every PR | Any finding of high severity, or any of our own rules |
| Secrets in code | **gitleaks** in CI and as a pre-commit hook; GitHub secret scanning and push protection | Every push | Any secret |
| Dependencies (SCA) | `npm audit --omit=dev --audit-level=high`, **OSV-Scanner**, Dependabot (weekly PRs) | Every PR + weekly | High or critical issue in a production dependency with a fix available |
| Lockfile | `npm ci` only; `package-lock.json` reviewed in PRs; exact version for `next-auth` | Every PR | Lockfile out of sync |
| Dynamic scan, passive (DAST) | **OWASP ZAP** baseline scan against the Preview URL | Every PR | Any High alert |
| Dynamic scan, active | ZAP full API scan with the OpenAPI document imported and one signed-in context per role (student, trainer, front desk, admin); GraphQL scanned through its schema | Nightly on the VAPT database | Any High alert (Medium alerts become tickets) |
| GraphQL checks | **graphql-cop** (introspection, batching, field suggestions, depth) | Nightly | Any failed check in production mode |
| TLS and headers | **testssl.sh** and a header check against Production after each deploy | After deploy | Grade below A, or a missing header |
| Known misconfigurations | **Nuclei** with the misconfiguration and exposure templates | Weekly | Any finding |

Active scans run against a dedicated database (`feta_lms_vapt` on the non-production Atlas cluster) and the Preview R2 bucket, never against Production, and with Razorpay in test mode.

### First local run (26 Dec 2026, M8)

The first run used a production build shaped like Preview on a laptop: `VERCEL_ENV=preview`, CSP enforced, API-only, a throwaway in-memory database and the fake gateway. CI runs the same tools against the real Preview URL once it exists.

| Tool | Result | What we did |
|------|--------|-------------|
| OWASP ZAP 2.17.1: spider, passive and active scan | No High. 3 Medium, all CSP: `script-src` and `style-src` allow `'unsafe-inline'`; `img-src`, `frame-src` and `media-src` allow any `https:` | Accepted ([asvs-l2.md](../security/asvs-l2.md) 3.1, 3.3): Partial Prerendering can't use nonces, and the centre embeds videos and images from any https host. Info only otherwise |
| Nuclei 3.11 (exposure, misconfig, CORS, GraphQL, Next.js, injection and token templates) | No Low or higher. Info: weak CSP (the same `'unsafe-inline'`), CSRF cookie is `SameSite=Lax` | Accepted: Lax lets Google sign-in return. CI should exclude these two info templates so "any finding" stays meaningful |
| graphql-cop | 12/12 passed as a visitor and as a student (introspection, batching, aliases, directives, GET mutations, CSRF, suggestions, IDE, tracing) | On a developer's machine the GraphQL IDE opens on purpose; on Preview and Production it answers 406 |
| OWASP ASVS 5.0 L2 checklist | 79 Pass, 8 Partial, 2 Open, 1 N/A | [docs/security/asvs-l2.md](../security/asvs-l2.md). Fixed the same day: sign-out now ends the session on the server, no password composition rules with a full common-password list, one-line email subjects |


## 5. Layer 3: manual penetration test (before launch)

### When and who
- **When:** milestone M9, after all features are on the API (M1–M7) and hardening (M8) is done, and before go-live (M10).
- **Who:** an independent tester or firm, not the developer who built the backend. If a client, bank or insurer asks for a certificate, use a **CERT-In empanelled auditor**.
- **How long:** about 5–7 working days of testing, then fixes, then a retest of every fixed finding.

### Scope
- In scope: the Preview deployment built from the release candidate commit (same settings as Production), all REST routes, GraphQL, NextAuth routes, the Razorpay flow in test mode, R2 uploads and downloads, cron routes, the public website, the student panel and the admin panel for every role.
- Test data only: a VAPT database seeded from `src/data` plus test accounts for each role (two students in different batches, two trainers, front desk, admin), shared with the tester through a password manager, never by chat or email.
- Out of scope: denial-of-service and volume testing against Vercel, Cloudflare, MongoDB Atlas, Razorpay or Google infrastructure; social engineering of staff; the Production deployment.
- Before starting, read the current security-testing policies of Vercel, Cloudflare, MongoDB Atlas and Razorpay and follow them.

### What the tester must cover
1. Everything in [§3](#3-layer-1-security-tests-in-the-codebase-every-push), tried by hand and with Burp Suite or ZAP, including combinations the automated tests don't try.
2. Business logic: paying less, getting a course without paying, getting a refund twice, unlocking modules, extra quiz attempts, reading quiz answers, certificates without eligibility, a trainer acting on another batch, front desk doing admin actions.
3. Authentication: account takeover through Google linking, OTP brute force across channels, session handling, password reset flow, user enumeration.
4. Files: upload of dangerous types, signed URL reuse and expiry, access to other students' files.
5. Webhooks and cron: forged and replayed Razorpay events, cron routes called from outside.
6. Information leakage: errors, headers, source maps, GraphQL schema, logs visible to users.
7. Client side: XSS in every place user text is shown (including certificates and receipts printed by staff), clickjacking, open redirects.

### Report the tester delivers
For each finding: title, affected route or page, steps to reproduce, proof (request and response), CVSS score, impact in plain words, and a suggested fix. Plus a summary of what was tested and found fine.

## 6. Severity, fix times and the launch gate

| Severity (CVSS) | Example | Fix before launch? | Fix time after launch |
|-----------------|---------|--------------------|-----------------------|
| Critical (9.0–10) | Read any student's ID proof; take over an admin | **Yes**, and retested | 24 hours |
| High (7.0–8.9) | Buy a course for ₹1; extra quiz attempts that lead to a certificate | **Yes**, and retested | 7 days |
| Medium (4.0–6.9) | Account enumeration; a missing header that enables an attack | Yes when it touches money or personal data; otherwise a dated ticket | 30 days |
| Low (0.1–3.9) | Verbose version string | Ticket | Next release |

**Launch gate (all must be true):**
- [ ] Zero open Critical or High findings from the manual test, each fix retested by the tester.
- [ ] Every Medium finding that touches money or personal data fixed; the rest have an owner and a date.
- [ ] ASVS 5.0 Level 2 checklist complete with no failed item that applies.
- [ ] ZAP full scan: no High alerts. Semgrep, gitleaks, `npm audit` and OSV-Scanner clean.
- [ ] Security tests in `tests/security/` all green; permission matrix covers every route.
- [ ] Fresh Production secrets (see [01 §1](01-env-review.md#1-fix-before-anything-else)); test accounts and the VAPT database deleted.
- [ ] Incident response plan ([§8](#8-incident-response-and-breach-reporting)) written, with names and phone numbers.

## 7. After launch

| What | How often |
|------|-----------|
| Dependabot PRs and `npm audit` review | Weekly |
| ZAP full scan and Nuclei on Preview | Nightly / weekly (already in CI) |
| Review of security alerts (sign-in failures, 403 spikes, bad webhook signatures, rate-limit hits) | Weekly |
| Access review: staff accounts, Vercel/Atlas/Cloudflare/Razorpay/Google console members | Quarterly, and when someone leaves |
| Secret rotation | Yearly, and when staff with access leave ([06 §6](06-auth-security.md#6-secrets)) |
| Restore drill | Quarterly ([03 §5](03-database.md#5-seed-migrations-and-backups)) |
| Manual penetration test | Yearly, and after a major change (new payment flow, new sign-in method, new role, a mobile app) |

## 8. Incident response and breach reporting

**Signals that raise an alert:** a spike in failed sign-ins, 403s or 429s; Razorpay webhooks with bad signatures; a payment marked paid with no matching Razorpay payment; unknown staff accounts; a secret found by GitHub scanning; an unexpected Atlas or R2 access pattern.

**Security log:** sign-ins, failed sign-ins, OTP requests, Google links, password changes, permission denials, staff actions on money and personal data. Stored in the `authEvents` and `activityLog` collections in the Atlas region in India ([03](03-database.md#platform)). `authEvents` are kept 180 days because Vercel's own runtime logs are kept only briefly.

**Runbook:**
1. **Contain:** switch off the affected accounts (bumps `tokenVersion`); rotate the leaked secret; rotating `AUTH_SECRET` signs everyone out if needed; pause online payments with the feature switch if money is involved.
2. **Assess:** what data, how many students, since when (from `authEvents`, `activityLog` and Vercel logs).
3. **Fix and verify:** patch, add a test that reproduces the issue, deploy, confirm.
4. **Notify:** follow the current Indian rules, confirmed with a lawyer when the plan is written:
   - **DPDP Rules 2025:** a personal data breach is reported to the Data Protection Board without delay, a detailed report follows within 72 hours, and each affected person is told. Commentaries say this rule (Rule 7) applies from May 2027; check the notified text.
   - **CERT-In Directions (2022):** listed cyber incidents are reported to CERT-In within 6 hours of noticing them, and ICT logs are kept for a rolling 180 days in India. Check whether these directions have been amended.
5. **Review:** a short written note of what happened and what changed, within a week.
