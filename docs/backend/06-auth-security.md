# 06 · Authentication and security

## 1. Sign-in (NextAuth / Auth.js v5, decision A)

Config lives in `src/server/auth/auth.ts`: `export const { handlers, auth, signIn, signOut } = NextAuth({ ... })`. Its routes are at `/api/auth/*`. The session strategy is `jwt` because the Credentials provider (password and OTP) works only with JWT sessions. There is no database adapter: our code reads and writes the `users` collection itself, so linking rules stay in our hands.

| Need (confirmed decisions) | How |
|----------------------------|-----|
| Password | Credentials provider `password`. `authorize()` takes an identifier (email, phone or roll number) and a password, finds the user by any of the three, checks the scrypt hash from `node:crypto` with a constant-time compare, refuses `disabled` users and applies the sign-in rate limit. Minimum length stays `MIN_PASSWORD_LENGTH` (8) from `src/lib/schemas/auth.ts`. |
| Email OTP, phone OTP (SMS) and WhatsApp OTP | `POST /api/v1/auth/otp/request` creates a 6-digit code, stores only its hash in `otpCodes` (expiry `OTP_EXPIRY_MINUTES`) and sends it through the dispatcher on the chosen channel, from those whose keys are set (`otpChannels()`). Credentials provider `otp` checks it: `OTP_MAX_ATTEMPTS` wrong tries void the code, and a used code is deleted. |
| Forgot password | OTP as above, then `POST /api/v1/auth/password/reset` saves a new hash and bumps `tokenVersion` (same screen as today). |
| Google (decision B) | Google provider, scopes `openid email profile`. Rules below. |
| No open sign-up by password or OTP | Password and OTP sign in existing users only. Accounts come from `/registrations` (website, student role), `/staff` (admin) and Google (students only, below). |
| First password for centre-registered students | Admission sends a "set your password" OTP link; until then the student signs in by OTP or Google. |

**Google sign-in for everyone (decision B)**

1. Google must report the email as verified (`email_verified`); otherwise sign-in is refused.
2. A user whose `googleSub` matches signs in.
3. Otherwise, if a user with that email exists, the `signIn` callback stores `googleSub` on that user (the link) and signs them in. This works for students and staff; `disabled` users are refused. Linking happens in our callback, not through `allowDangerousEmailAccountLinking`, so we link only on a verified email, and every link is written to `activityLog`.
4. Otherwise a new user is created with role `student`, status `pending_profile`, name and email from Google, and no Student record yet. They are sent to `/register/complete`.
5. `/register/complete` asks for phone (must be unused), the registration profile fields and DPDP consent, and optionally a course and batch. `POST /api/v1/me/complete-profile` creates the Student and roll number in one transaction and sets status `active`. The page then refreshes the session (`update()` from `next-auth/react`) so the cookie carries the new status at once. A chosen course continues through the normal payment or admission flow.
6. If the phone already belongs to a student, the API answers 409 and the page asks them to sign in with phone OTP instead; the pending user is removed by cleanup.
7. Until the profile is complete, every API route except `/auth/me`, `/me/complete-profile`, sign-out and public reads answers 403 `profile_incomplete`.
8. Staff accounts are never created by Google. An admin adds the staff member first; then Google sign-in works for them.
9. Pending users who don't finish within 30 days are deleted by the `cleanup` cron (DPDP: no data kept without consent).

**Sessions**

- JWT in an httpOnly, `Secure`, `SameSite=Lax` cookie, encrypted with `AUTH_SECRET`. Reading the session needs no database call, the biggest saving in DB reads (important on Atlas Free's 100 ops/s).
- The token holds `userId`, `role`, `studentId`/`facultyId`, `status`, `tokenVersion`, `staffExpiresAt` and `checkedAt`; no other personal data.
- The `jwt` callback re-reads the user (one indexed read) when `checkedAt` is older than 5 minutes. If the user is disabled or deleted, or `tokenVersion` has changed, the session ends. Admin writes and money routes re-check on every request.
- Length: `maxAge` is `SESSION_TTL_DAYS` (7) for students, refreshed while active. Auth.js has one global `maxAge`, so the 1-day staff limit is the `staffExpiresAt` claim, checked in the `jwt` callback.
- Switching an account off (`/staff/:id/status`), changing a password or deleting a student bumps `tokenVersion`: that user's other sessions end within 5 minutes, and at once on admin and money routes.
- Optional later for admins: TOTP two-factor. Auth.js has no built-in TOTP, so it would be a small extra step after password sign-in using `node:crypto`.
- Version: v5 is published under the npm `beta` tag. Pin the exact version, update on security advisories, and keep all auth code in `src/server/auth/` so any later library change touches one folder.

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
| File download: owner, or a staff permission for that file's purpose | `/files/:key` checks the record that owns the key |
| Money changes (edit, delete, refund) need `fees.edit` / `fees.refund` and are always written to `activityLog` | payments service |

Permission tests ([09-testing](09-testing.md)) run every endpoint against every role.

## 3. Abuse and rate limits

Stored in MongoDB (`rateLimits`, TTL), so it works across all function instances without paying for Redis. Also enable **Vercel Firewall** rules on `/api/auth/*`, `/api/v1/auth/*` and `/api/v1/enquiries` as a first line.

| Target | Limit |
|--------|-------|
| OTP request | 1 per 60 s and 10 per day per phone/email; 30 per hour per IP |
| OTP verify | 5 wrong tries, then the code is void |
| Password sign-in | 10 per 15 min per IP + identifier; after 10 failures in an hour, require OTP |
| Enquiry form | 5 per hour per IP, plus a hidden honeypot field |
| Coupon check | 20 per minute per IP |
| Certificate verify | 30 per minute per IP |
| Data export | 3 per day per student |
| Everything else | 300 requests per minute per user (protects against loops and scraping) |

SMS and WhatsApp OTPs cost money per message, so these limits are also cost controls.

## 4. Input, output and web security

- **Validation:** zod on every body, query and param. Bodies over 1 MB are refused (files never come through the API).
- **HTML:** lesson notes and rich text are sanitised again on the server (`sanitize-html` with the same allow-list as `src/lib/sanitizeHtml.ts`) before saving.
- **CSRF:** cookies are `SameSite=Lax`; the wrapper also requires `Content-Type: application/json` and a same-site `Origin` on every non-GET request. NextAuth protects its own POST routes with its CSRF token.
- **Output:** repos project only safe fields; quiz answers, password hashes, ID proof keys and provider secrets never leave the server unless the caller is allowed. Use `import "server-only"` in every server file.
- **Headers** (in `next.config.ts` `headers()`): `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and a Content-Security-Policy that allows Razorpay Checkout, R2 and video hosts only.
- **Webhooks:** Razorpay signature checked with HMAC-SHA256 and `timingSafeEqual` on the raw body, before any parsing.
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
| Retention | Outbox bodies 90 days, rate-limit and idempotency docs by TTL, activity log 2 years. |
| Access | Only staff with `students.view` see personal data; trainers only for their batches. |

## 6. Secrets

- Only in Vercel environment variables and local `.env` (git-ignored, see [01-env-review](01-env-review.md)).
- Different values per environment; production values known only to the owner.
- Rotate on staff changes and at least yearly: MongoDB user, R2 token, Razorpay keys, SMTP password, `AUTH_SECRET` (rotating it signs everyone out), `CRON_SECRET`.
- GitHub secret scanning and Dependabot alerts on; `npm audit --omit=dev` in CI.
