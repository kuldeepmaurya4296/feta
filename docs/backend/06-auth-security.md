# 06 · Authentication and security

## 1. Sign-in (NextAuth / Auth.js v5, decision A)

Config lives in `src/server/auth/auth.ts`: `export const { handlers, auth, signIn, signOut } = NextAuth({ ... })`. Its routes are at `/api/auth/*`. The session strategy is `jwt` because the Credentials provider (password and OTP) works only with JWT sessions. There is no database adapter: our code reads and writes the `users` collection itself, so linking rules stay in our hands.

| Need (confirmed decisions) | How |
|----------------------------|-----|
| Password | Credentials provider `password`. `authorize()` takes an identifier (email, phone or roll number) and a password, finds the user by any of the three, checks the hash with a constant-time compare, refuses `disabled` users and applies the sign-in rate limit. Unknown account and wrong password return the same error, and an unknown account still runs one hash so the timing matches. Hash: scrypt from `node:crypto` (N = 2^15, r = 8, p = 3, 16-byte random salt), stored as `scrypt$1$N$r$p$salt$hash` so the cost can be raised later. Password length 8–128 (`MIN_PASSWORD_LENGTH` from `src/lib/schemas/auth.ts`), any characters: no composition rules (ASVS 5.0 V6.2, changed in M8). New passwords are refused if they are on the common list (every 8+ character entry of SecLists' 10,000 most common, 2,100 entries). A breached-password check is still open ([asvs-l2.md](../security/asvs-l2.md) 6.3). |
| Email OTP, phone OTP (SMS) and WhatsApp OTP | `POST /api/v1/auth/otp/request` creates a 6-digit code with `crypto.randomInt`, stores only its HMAC-SHA256 (keyed with a secret derived from `AUTH_SECRET`) in `otpCodes` together with its purpose and identifier, answers the same way whether or not the account exists, (expiry `OTP_EXPIRY_MINUTES`) and sends it through the dispatcher on the chosen channel, from those whose keys are set (`otpChannels()`). Credentials provider `otp` checks it: `OTP_MAX_ATTEMPTS` wrong tries void the code, and a used code is deleted. |
| Forgot password | OTP as above, then `POST /api/v1/auth/password/reset` saves a new hash and bumps `tokenVersion` (same screen as today). |
| Google (decision B) | Google provider, scopes `openid email profile`. Rules below. |
| No open sign-up by password or OTP | Password and OTP sign in existing users only. Accounts come from `/registrations` (website, student role), `/staff` (admin) and Google (students only, below). |
| Website registration (decision G) | The registration form asks for a code sent to the student's email (required for online registration) or phone once SMS/WhatsApp is on. `/registrations` checks it (purpose `registration`, same contact, not expired, not used) in the same request that creates the account. Stops fake sign-ups and registering someone else's contact. Centre registration by front desk needs no code. |
| First password for centre-registered students | Admission sends a "set your password" OTP link; until then the student signs in by OTP or Google. |

**Google sign-in for everyone (decision B)**

1. Google must report the email as verified (`email_verified`); otherwise sign-in is refused.
2. A user whose `googleSub` matches signs in.
3. Otherwise, if a user with that email exists, the `signIn` callback links Google to that user (stores `googleSub`) and signs them in. This works for students and staff; `disabled` users are refused. Linking happens in our callback, not through `allowDangerousEmailAccountLinking`, and every link is written to `activityLog` and `authEvents`.
   - If the account's email was never verified on our side (`emailVerified` false, for example an email typed in by front desk), Google could belong to someone else who received a mistyped address. So before linking, the user confirms with a one-time code sent to the account's phone or email (whichever channel is on). After that, Google sign-in is direct. This keeps decision B and blocks takeover through a wrong email.
   - A successful email OTP or Google sign-in sets `emailVerified` to true.
4. Otherwise a new user is created with role `student`, status `pending_profile`, name and email from Google, and no Student record yet. They are sent to `/register/complete`.
5. `/register/complete` asks for phone (must be unused; verified by OTP once SMS or WhatsApp is set up), the registration profile fields and DPDP consent, and optionally a course and batch. `POST /api/v1/me/complete-profile` creates the Student and roll number in one transaction and sets status `active`. The page then refreshes the session (`update()` from `next-auth/react`) so the cookie carries the new status at once. A chosen course continues through the normal payment or admission flow.
6. If the phone already belongs to a student, the API answers 409 and the page asks them to sign in with phone OTP instead; the pending user is removed by cleanup.
7. Until the profile is complete, every API route except `/auth/me`, `/me/complete-profile`, sign-out and public reads answers 403 `profile_incomplete`.
8. Staff accounts are never created by Google. An admin adds the staff member first; then Google sign-in works for them.
9. Pending users who don't finish within 30 days are deleted by the `cleanup` cron (DPDP: no data kept without consent).

**Sessions**

- JWT in an httpOnly, `Secure`, `SameSite=Lax` cookie, encrypted with `AUTH_SECRET`. Reading the session needs no database call, the biggest saving in DB reads (important on Atlas Free's 100 ops/s).
- The token holds `userId`, `role`, `studentId`/`facultyId`, `status`, `tokenVersion`, `staffExpiresAt`, `checkedAt`, a random `sessionId`, and `secondStepPending` for admins; no other personal data.
- The `jwt` callback re-reads the user (one indexed read) when `checkedAt` is older than 5 minutes. If the user is disabled or deleted, or `tokenVersion` has changed, the session ends. Admin writes and money routes re-check on every request.
- Length: `maxAge` is `SESSION_TTL_DAYS` (7) for students, refreshed while active. Auth.js has one global `maxAge`, so the 1-day staff limit is the `staffExpiresAt` claim, checked in the `jwt` callback.
- Switching an account off (`/staff/:id/status`), changing a password or deleting a student bumps `tokenVersion`: that user's other sessions end within 5 minutes, and at once on admin and money routes.
- "Sign out everywhere" on the profile page bumps `tokenVersion`.
- Sign-out also ends the session on the server (M8, ASVS 5.0 V7.4): Auth.js's `signOut` event writes `revoked:<sessionId>` to `sessionGrants`, which expires when the cookie would. A copy of the cookie is refused on its next check: every write at once, reads within 5 minutes.
- **Admin second step (decision H):** admins can refund, edit payments and read every student, so a password or Google alone isn't enough.
  1. When an admin signs in by password or Google, the `jwt` callback sets `secondStepPending: true`.
  2. `proxy.ts` sends them to `/login/verify`; the handler wrapper and GraphQL answer 403 `second_step_required` everywhere except `/auth/second-step/request`, `/auth/second-step/verify`, `/auth/me` and sign-out.
  3. `/login/verify` asks for a 6-digit code emailed to the admin's own address (same OTP rules: HMAC-stored, `OTP_EXPIRY_MINUTES`, 5 wrong tries void it, 1 per 60 s and 10 a day).
  4. A correct code records a one-time grant tied to this session (`sessionId` claim) on the server; the page calls `update()`, and the `jwt` callback clears the flag only when it finds that grant, never because the browser asked. The step is needed again at every new sign-in (admin sessions last 1 day).
  5. Email codes are priority 1 in the dispatcher, so the Gmail cap never blocks an admin. Optional TOTP later.
- Version: v5 is published under the npm `beta` tag. Pin the exact version, update on security advisories, and keep all auth code in `src/server/auth/` so any later library change touches one folder.

**As built in M1 (2026-12-23)**

- Pinned `next-auth@5.0.0-beta.32`. Everything sits behind `NEXT_PUBLIC_API_AUTH`: off, every provider refuses ("closed"), `/auth/channels` lists nothing, and session cookies are ignored. Production keeps it off until M10.
- Linking an unverified email (rule 3 above): Google sign-in answers `GoogleLinkNeedsCode`; the person signs in once with a code sent to that email (which sets `emailVerified`), after which Google links on the next try. No separate `link_google` screen was needed.
- Sign-in and reset codes are keyed by the account (`user:<id>`), so a code asked for by roll number works when typed with the email. Five wrong tries are allowed; the sixth is refused. Codes are sent after the response (`after()`), so a real account doesn't answer slower than an unknown one.
- `/auth/me` re-reads the user on every call, not every 5 minutes: the app shell trusts it, so "sign out everywhere" and a disabled account end the browser session at the next page load.
- `src/proxy.ts` reads the cookie only (no database), for `/admin` and `/student`, and skips prefetches. It is a fast first gate; routes check again.
- Expected sign-in failures are not logged by Auth.js (they are in `authEvents`); other Auth.js errors go through the redacted logger.
- Not yet: `/register/complete` and `/me/complete-profile` (M3), the trainer batch scope in `rbac.ts` (with the first batch routes).

**Where checks happen**

| Layer | Check | Purpose |
|-------|-------|---------|
| `proxy.ts` | `auth()` decodes the JWT (no DB hit). No session: redirect `/admin/*` and `/student/*` to `/login?next=`. Status `pending_profile`: redirect `/student/*` to `/register/complete` | Fast redirect only. **Never** the real check (the token could be up to 5 minutes stale). |
| Handler wrapper / GraphQL scopes | Valid session, role, permission (`src/lib/permissions.ts`), trainer batch scope, student = self | The real check, on every request |
| Services | Ownership and state rules (enrolled? module unlocked? attempts left? refund ≤ paid?) | Business rules |

`AppShell`'s client-side guard stays for UX; it doesn't protect data.

## 2. Authorization rules

`src/lib/permissions.ts` is shared by the browser (to hide buttons) and the server (to enforce).

| Rule | Where |
|------|-------|
| Student endpoints under `/me/*` never take a student id from the request | Handler resolves `user.studentId` |
| Trainers see only batches in their `facultyIds`, and students/submissions/attendance of those batches | `rbac.trainerScope(user)` adds `{ batchId: { $in: ids } }` to queries |
| Front desk: register, enquiries, fees (collect, view), students (view/edit); no courses, website, staff, settings, refunds, fee edits | Permission list |
| Lesson content only for enrolled students with the module unlocked; free-preview lessons for everyone | `learning` service using `moduleAccess` |
| File download: owner, or a staff permission for that file's purpose | `/files/:uploadId` checks the `uploads` record and the record that owns it; forbidden and unknown ids both return 404 |
| Money changes (edit, delete, refund) need `fees.edit` / `fees.refund` and are always written to `activityLog` | payments service |

Permission tests ([09-testing](09-testing.md)) run every endpoint against every role.

## 3. Abuse and rate limits

Stored in MongoDB (`rateLimits`, TTL), so it works across all function instances without paying for Redis. The client IP comes from `ipAddress()` in `@vercel/functions`, never from a header the client can set. Also enable **Vercel Firewall** rules on `/api/auth/*`, `/api/v1/auth/*` and `/api/v1/enquiries` as a first line.

| Target | Limit |
|--------|-------|
| OTP request | 1 per 60 s and 10 per day per phone/email; 30 per hour per IP |
| OTP verify | 5 wrong tries, then the code is void |
| Password sign-in | 10 per 15 min per IP + identifier; after 10 failures in an hour, that identifier must sign in by OTP for the next hour (no hard lockout, so an attacker can't lock a student out) |
| Registration | 5 per hour per IP |
| Uploads (presign) | 30 per hour per user |
| GraphQL | 120 operations per minute per user |
| Enquiry form | 5 per hour per IP, plus a hidden honeypot field |
| Coupon check | 20 per minute per IP |
| Certificate verify | 30 per minute per IP |
| Data export | 3 per day per student |
| Everything else | 300 requests per minute per user (protects against loops and scraping) |

SMS and WhatsApp OTPs cost money per message, so these limits are also cost controls.

## 4. Input, output and web security

- **Validation:** strict zod on every body, query and param (unknown keys → 400, which also stops mass assignment of `role`, `status`, `rollNo` or fees). Bodies over 1 MB → 413 (files never come through the API). Text that goes into a regex search is escaped and capped at 100 characters.
- **Files:** allowed types per purpose only, never SVG or HTML; size and type are part of the signed upload URL; `/uploads/complete` checks the first bytes; downloads carry the stored content type and `Content-Disposition: attachment` for non-images. Files are served from the R2 domain, not the app's domain, so a bad file can't read the session cookie.
- **CSV exports:** cells starting with `=`, `+`, `-` or `@` are prefixed with `'`.
- **Redirects:** `/login?next=` accepts only in-app paths (already done in `src/app/login/page.tsx`; the server repeats the check in `proxy.ts`).
- **HTML:** lesson notes and rich text are sanitised again on the server (`sanitize-html` with the same allow-list as `src/lib/sanitizeHtml.ts`) before saving.
- **CSRF:** cookies are `SameSite=Lax`; the wrapper also requires `Content-Type: application/json` and a same-site `Origin` on every non-GET request. NextAuth protects its own POST routes with its CSRF token.
- **Output:** repos project only safe fields; quiz answers, password hashes, ID proof keys and provider secrets never leave the server unless the caller is allowed. Use `import "server-only"` in every server file.
- **Headers** (in `next.config.ts` `headers()`): `Strict-Transport-Security` (with `includeSubDomains`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and a Content-Security-Policy that allows Razorpay Checkout, R2 and the video hosts only, with `frame-ancestors 'none'` (no clickjacking). Start the CSP in report-only mode on Preview, then enforce it. **As built (M8):** [securityHeaders.ts](../../src/lib/securityHeaders.ts); no nonces (Partial Prerendering can't add them), so `script-src` has `'unsafe-inline'`; COOP is `same-origin-allow-popups` for Razorpay's popups; `frame-src`, `img-src` and `media-src` allow any https host because lesson videos and pictures may be links to any site; `connect-src` is limited to this site, R2 and Razorpay.
- **CORS:** API routes send no `Access-Control-Allow-Origin` (same-origin only).
- **Webhooks:** Razorpay signature checked with HMAC-SHA256 and `timingSafeEqual` on the raw body, before any parsing; each event id is processed once (`webhookEvents`); the payment is then fetched from Razorpay and compared with our record before anything is marked paid.
- **Cron:** `Authorization: Bearer $CRON_SECRET` checked in constant time.
- **Errors:** generic message to the client for `unknown`; full error with request id in logs.

## 5. Personal data (DPDP Act)

| Item | Rule |
|------|------|
| Consent | Stored on the student with policy version and time (already modelled). Ask again when the policy version changes. |
| ID proofs and photos | Private R2 bucket, keys like `students/<id>/id-proof/<uuid>`, 10-minute signed URLs, never public, never in logs. |
| Logs | Phone and email are masked (`98•••••210`); request bodies are not logged for auth, registration, documents or payments. |
| Export request | Server builds the JSON from all collections that hold the student's data. |
| Deletion request | Admin approves; server deletes the account (bumping `tokenVersion` ends its sessions), progress, notes, documents (R2 objects too), and keeps fee records with personal fields removed (tax law). Logged in `activityLog`. |
| Retention | Outbox bodies 90 days, rate-limit and idempotency docs by TTL, activity log 2 years, security log (`authEvents`) 180 days. |
| Breach | Incident runbook and the DPDP / CERT-In reporting duties are in [11 §8](11-vapt.md#8-incident-response-and-breach-reporting). |
| Access | Only staff with `students.view` see personal data; trainers only for their batches. |

## 6. Secrets

- Only in Vercel environment variables and local `.env` (git-ignored, see [01-env-review](01-env-review.md)).
- Different values per environment; production values known only to the owner.
- Rotate on staff changes and at least yearly: MongoDB user, R2 token, Razorpay keys, SMTP password, `AUTH_SECRET` (rotating it signs everyone out), `CRON_SECRET`.
- GitHub secret scanning with push protection, gitleaks in CI and as a pre-commit hook, Dependabot alerts on, `npm audit --omit=dev` and OSV-Scanner in CI ([11 §4](11-vapt.md#4-layer-2-automated-scanning)).
- Two-step sign-in on every console that holds production data or money: GitHub, Vercel, MongoDB Atlas, Cloudflare, Razorpay, Google Cloud, and the FETA Gmail account.
