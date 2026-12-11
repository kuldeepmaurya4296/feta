# FETA LMS: Student Panel Analysis & Update Plan (v2)

**Date:** 11 Dec 2026 · **v2:** updated with your decisions (§0) and extra enhancements
**Scope:** Frontend only (Next.js pages + `src/data` dummy data + `LMSContext`). No backend.
**Codebase when analysed:** `tsc` and `eslint` pass. The working tree has uncommitted UI edits (`globals.css`, `page.tsx`, `button.tsx`, `card.tsx`, `AcademyBanner.tsx`, `design-system/`). This plan does not touch them.

> **Build status (11 Dec 2026): all phases built.** Type check, lint and production build pass. Not yet clicked through in a browser.
> New pages: `/student/courses/[courseId]`, `/student/explore/[courseId]`, `/student/certificates`. Rebuilt: Home, My Courses, Explore, Fees, Attendance.
> Admin: category manager in Course Studio, course-wise dues and receipts in Fees, live-class finalize in Attendance, and per-course certificate issuing on the student page.
> Changes from the plan: categories are managed in a dialog ("Categories" button in Course Studio), not a tab.

**UI rule for every change below:** reuse the existing components (`Card`, `Badge`, `StatCard`, `Input`/`Select`, `PaginationBar`, `useDebounce`, `CertificateModal`, `FeeReceiptModal`, `ConfirmDialog`). Keep the current look, with no new animation or 3D work. New pages copy the layout of the existing student pages.

---

## Contents

0. [Decisions (confirmed)](#0-decisions-confirmed)
1. [What the student panel has today](#1-what-the-student-panel-has-today)
2. [Issues found](#2-issues-found)
3. [Foundation: data model changes (do first)](#3-foundation-data-model-changes)
4. [Your 7 updates: detailed plan](#4-the-7-updates)
5. [Enhancements added in v2](#5-enhancements-added-in-v2)
6. [Other fixes](#6-other-fixes)
7. [Routes, files & demo students after this work](#7-routes-files--demo-students)
8. [Build order & effort](#8-build-order--effort)
9. [Test checklist](#9-test-checklist)

---

## 0. Decisions (confirmed)

| # | Topic | Decision | What it changes in the plan |
| :--- | :--- | :--- | :--- |
| D-1 | **Payments** | Students pay the **complete fee online**. **Partial payments only at the centre, recorded by admin.** | Student fees page: "Pay full due" only (no amount box, no Cash). `/register`: the ₹1,000 deposit and ₹5,000 1st-installment options go. Admin fees page: "Collect at centre" takes **any amount ≤ due**. See update 6 |
| D-2 | **Live class attendance** | Auto: **present if the student watched ≥ 50% of the live class while it was live.** No deep analysis now. | Data model and the rule are added now; the live UI stays minimal. **Priority is recorded + offline courses** |
| D-3 | **Courses not yet bought** | **Can open.** | In-panel **preview page** `/student/explore/[courseId]`: details, curriculum and free-preview lessons visible; learning locked until purchase or registration |
| D-4 | **Live course in demo data** | **Yes.** | Seed "Amazon Professional (Live Online)" + 1 live batch + 1 live student |
| D-5 | **Categories** | **Dynamic.** | Categories become a state collection with **admin CRUD**. Every page reads them from state, nothing hard-coded |
| D-6 | **Menu label** | Keep **"Explore Courses"**. | "View all courses" CTAs link to it |

**Priority order agreed:** offline + recorded first, live last (data in place, light UI).

---

## 1. What the student panel has today

| Nav label (today) | Route | What it does | Main gaps |
| :--- | :--- | :--- | :--- |
| My Dashboard | `/student` | Welcome banner, today's day/topic, 4 KPIs, week schedule, upcoming assessments/guest sessions, enrolled courses, notices | Label should be "Home"; attendance KPI shows for every student |
| My Courses | `/student/courses` | One section per course, each with module lock/unlock cards and a quiz button | No analytics, no course cards, no search/filter, no detail page, no recommendations |
| Explore Courses | `/student/explore` | Grid of published courses, Buy Now (checkout + coupon) | No search, filter or categories; "Syllabus" sends the student out to the public site |
| Attendance | `/student/attendance` | Overall % + record list (date, day, topic, status) | Shown to every student, including recorded-course students; no per-course split, no filters |
| Fees & Receipts | `/student/fees` | Program fee / paid / balance, hard-coded 50/50 installment cards, receipts, **partial** pay dialog with Cash option | Conflicts with D-1; no per-course ledger; no search/filter/categories |
| Support & Doubts | `/student/support` | Raise doubt / book extended support, ticket history | OK |
| My Profile | `/student/profile` | Edit profile, portfolio checklist | Certificate only in a dashboard modal |
| *(hidden)* | `/student/learn/[courseId]` | Step player: pre-quiz → video → PDF → notes → practical | **No enrolment check.** Any course id opens fully |
| *(hidden)* | `/student/quiz/[moduleId]` | Timed quiz, retry, unlock next module | **No enrolment check** |

**Seed data relevant to the student panel**

| Collection | Count | Note |
| :--- | :--- | :--- |
| Courses | 4 | 3 offline programs + 1 recorded edition (`course_03_expert_online`) |
| Students | 7 | All offline-batch. **Nobody owns the recorded course, nobody is online-only** |
| Enrollments | 7 | One per student |
| Fees | 7 | All success; no pending, failed or refunded rows; no course-purchase payments |
| Attendance | 25 | Linked to `batchId`, **not to a course** |
| Certificates | 1 | Fields on the student (`certificateNo`, `issuedAt`), so one per student |
| Recorded course content | 2 modules / 2 lessons / 1 quiz | Thin for a "90-day" course |

---

## 2. Issues found

Severity: 🔴 broken flow or wrong data · 🟠 misleading or limiting · 🟡 cleanup.

### Student panel

| # | Sev | Issue | Where |
| :--- | :--- | :--- | :--- |
| S1 | 🔴 | Learn player has no enrolment check. An unknown id falls back to `courses[0]`, so any paid course opens for free by URL | `app/student/learn/[courseId]/page.tsx:281` |
| S2 | 🔴 | Quiz page has no enrolment check | `app/student/quiz/[moduleId]/page.tsx` |
| S3 | 🔴 | A student with no course falls back to `course_03_expert` on Home, Profile and Support | `app/student/page.tsx:48`, `profile/page.tsx:32`, `support/page.tsx:18` |
| S4 | 🟠 | Attendance % is calculated over **all** records, not per course | `LMSContext.tsx` `getStudentAttendanceRate` |
| S5 | 🟠 | Single `Student.totalFee`, so a second course can't have its own balance | `types.ts`, `getStudentFeeSummary` |
| S6 | 🟠 | Student fee payments are saved **without `courseId`**; `getStudentPaidAmount` treats "no course" as offline | `fees/page.tsx`, `getStudentPaidAmount` |
| S7 | 🟠 | Fees page: partial amount + Cash option (against D-1); "Pay-Later Balance" label for everyone; hard-coded 50/50 installments; `payAmount` starts stale before data loads | `app/student/fees/page.tsx` |
| S8 | 🟠 | One certificate per student. `getCertificateStatus` picks one course but counts practicals from **all** courses | `types.ts`, `getCertificateStatus` |
| S9 | 🟠 | `getCourseProgress` has dead code (`totalWeight`/`completedWeight` unused) | `LMSContext.tsx` ~line 1450 |
| S10 | 🟠 | Mobile bottom bar renders every nav item (7 now, 8 with Certificates) | `AppShell.tsx:313` |
| S11 | 🟡 | `course.category` is free text that mixes level and format | `data/courses.ts` |
| S12 | 🟡 | Explore "Syllabus" leaves the student shell | `app/student/explore/page.tsx` |
| S13 | 🟡 | Section metadata title is "My dashboard" | `app/student/layout.tsx` |

### Public, admin & data

| # | Sev | Issue | Where |
| :--- | :--- | :--- | :--- |
| P1 | 🔴 | `/register` offers ₹1,000 deposit and ₹5,000 1st installment **online** (against D-1). The "Full Course Fee" option is hard-coded to **₹19,500** whatever the course | `app/register/page.tsx:30–52` |
| A1 | 🟠 | Admin "Collect" always collects the **whole** due; there's no partial amount at the centre | `app/admin/fees/page.tsx:282` |
| D1 | 🟡 | `Assessment`, `AssessmentResult`, `GuestLecture`, `SupportTicket` declared **twice** | `data/types.ts:276–370` |
| D2 | 🟠 | No online-only, mixed or live student; no live course | `data/*` |
| D3 | 🟡 | Hard-coded `"course_03_expert"` fallbacks in 10+ places | `app/page.tsx`, `admin/*`, `InteractiveShowcase.tsx:230` |
| D4 | 🟡 | Attendance records link to `batchId` only, not to a course | `AttendanceRecord` |

---

## 3. Foundation: data model changes

Everything here is **additive** (new optional fields, new files), so current pages keep working while we migrate. Bump `STORAGE_KEY` `v15` → `v16` once at the end of the phase.

### 3.1 Dynamic categories (D-5)

**Type** (`types.ts`):

```ts
export interface CourseCategory {
  _id: string;            // "cat_amazon"
  name: string;           // "Amazon Marketplace" (unique, case-insensitive)
  slug: string;           // auto from name
  description: string;
  icon: string;           // lucide icon name, picked from a short list
  color: string;          // badge tint, picked from the existing palette
  order: number;          // display order
  published: boolean;     // hidden categories don't show as chips
  createdAt: string;
}
```

**Seed** (`src/data/categories.ts`). These are only the starting rows; admin can change everything:

| `_id` | Name | Seed courses |
| :--- | :--- | :--- |
| `cat_amazon` | Amazon Marketplace | Launchpad 30d, Professional 60d, Professional Live |
| `cat_entrepreneurship` | Digital Commerce & Entrepreneurship | Expert 90d, Expert Recorded |
| `cat_design` | Computer, Canva & AI Skills | *(empty: shows how empty categories behave)* |

**State + actions** (`LMSContext`): `categories: CourseCategory[]`, plus `addCategory`, `updateCategory`, `deleteCategory(id, reassignToId)`, `reorderCategory(id, direction)`.

**Rules:**
- A name must be unique. The slug is generated and unique.
- **Deleting** a category in use asks which category to move its courses to (it can never leave a course without a category).
- Chips on student and public pages show only **published categories with ≥ 1 published course**, with a count.
- Category order comes from `order`. Admin uses ↑/↓ buttons (no drag-and-drop library).

**Admin UI:** a **"Categories"** tab in the existing course studio (`/admin/courses`), not a new nav item. It has a table (name, courses count, published, order, actions), an add/edit dialog, and delete with reassign. The course create/edit form gets a **Category** dropdown with **"+ New category"** inline.

### 3.2 Course format, level, tags

Add to `Course`:

```ts
categoryId: string;                          // → CourseCategory._id
format: "offline" | "live" | "recorded";     // the one field pages read
level: "Beginner" | "Intermediate" | "Advanced";
tags: string[];                              // "Amazon", "Canva", "Meta Ads", "GST"… (search)
durationDays: number;                        // 30 / 60 / 90 (filters & sorting)
```

- `deliveryMode` stays for now, derived from `format` (`offline` → offline, `live`/`recorded` → online), so checkout and admin keep working. Remove it in phase 9.
- `category` (the free-text label) stays for display until every page reads `categoryId`.

### 3.3 Attendance rules (D-2)

In `src/data/lookup.ts`, one rule every page uses:

```ts
export const requiresAttendance = (c: Pick<Course, "format">) =>
  c.format === "offline" || c.format === "live";
```

- `AttendanceRecord` gets `courseId?: string`, plus `source: "manual" | "auto_live"` and `watchedPercent?: number`.
- **Offline:** admin marks attendance (as today), and the record now saves `courseId`.
- **Live (light, per D-2):**
  - New `LiveSession { _id, courseId, batchId, title, startAt, endAt, joinUrl }`.
  - New `LiveWatchLog { sessionId, studentId, joinedAt, leftAt }`.
  - `computeLiveAttendance(session, logs)`: watched minutes inside `startAt–endAt` ÷ session minutes. **≥ 50% → present, otherwise absent.** It writes one `AttendanceRecord` with `source: "auto_live"`.
  - Demo: the "Join live class" button logs `joinedAt`, and "Leave" (or closing the session) logs `leftAt`. Admin gets a **"Finalize attendance"** button per session that runs the rule. Seed one finished session with logs at 80% and 30% to show present and absent.
- **Recorded:** no attendance anywhere. Progress comes from lessons and steps.

### 3.4 Fees per course (D-1)

`Enrollment` gets:

```ts
courseFee: number;   // offer price at enrolment
discount: number;    // coupon / scholarship
netFee: number;      // courseFee - discount
```

`FeePayment` gets:

```ts
courseId: string;           // now required
enrollmentId?: string;
category: "registration" | "installment" | "full_payment" | "course_purchase";
channel: "online" | "centre";
status: "success" | "pending" | "failed" | "refunded";
mode: PaymentMode;          // add "Net Banking"
```

**Rules from D-1:**

| Channel | Who | Amount | Methods |
| :--- | :--- | :--- | :--- |
| `online` | Student (fees page, checkout, `/register`) | **Full due only** (or ₹0 seat reservation at registration) | UPI · Card · Net Banking |
| `centre` | Admin (`/admin/fees`) | **Any amount 1 … due** (partial or full) | Cash · UPI · Card · Bank Transfer |

**Selectors:**
- `getCourseFeeSummary(studentId, courseId)` returns `{ netFee, paid, due, payments, status: "paid" | "partial" | "unpaid" }`.
- `getStudentFeeSummary` becomes the sum over enrolments.
- `Student.totalFee` stays only as a fallback for old saved data.

### 3.5 Certificates collection

New `src/data/certificates.ts`:

```ts
export interface Certificate {
  _id: string;
  certificateNo: string;     // FETA-CERT-2026-006
  studentId: string;
  courseId: string;
  enrollmentId: string;
  issuedAt: string;
  ceremonyDate?: string;     // offline/live only
  verifyCode: string;        // short code printed on the certificate
  grade?: "Distinction" | "Merit" | "Pass";
  createdAt: string;
}
```

- Ananya's (`stu_06`) certificate moves into this file. The `Student.certificateNo/issuedAt/ceremonyDate` fields are read for old data only.
- `getCertificateStatus(studentId, courseId)` runs **per course**. The attendance check applies only if `requiresAttendance(course)`. Quizzes, practicals and fees are filtered to that course.
- `issueCertificate(studentId, courseId)` creates a row (admin).
- **Recorded courses:** auto-issue when every check is met (no ceremony). Offline and live courses are issued by admin. *(This is a sensible default; change it if FETA wants admin approval for recorded too.)*

### 3.6 Seed data to add

| Add | Why |
| :--- | :--- |
| **`course_02_professional_live`** "Amazon Professional (Live Online)", `format: "live"`, 4 modules (reuse the 60-day modules), + live batch `batch_feta_live_01` | D-4 |
| **`stu_08`**: online-only, owns `course_03_expert_online` (recorded), part-way through | Panel with **no** Attendance anywhere |
| **`stu_09`**: live student in the live batch + 2 live sessions + watch logs (80% / 30%) | Auto attendance demo |
| `stu_01` gets the recorded course as a **2nd enrolment** | 2 courses, 2 ledgers, 2 certificates, filters have data |
| Fee rows: 1 `failed` online, 1 `pending`, 1 `refunded`, 2 `course_purchase`, 2 `centre` partials | Fee tabs and filters have data |
| Certificates: Ananya (issued), `stu_08` (ready, recorded auto-issue), `stu_01` (in progress) | Certificates page states |
| Recorded course: **6 modules** (mirror the 90-day modules) + 2 lessons each + 1 quiz each | A realistic recorded course |

### 3.7 Clean-ups in the same phase

- D1: delete the duplicate interfaces.
- S9: rewrite `getCourseProgress` so it counts **steps** for recorded courses and **curriculum days covered** for offline/live courses, and remove the dead branch.
- New **`src/lib/studentSelectors.ts`** (pure, memo-friendly functions):
  - `getMyCourses`, `getMyCourseAnalytics`, `getRecommendedCourses`
  - `getStudentNav`, `getCourseFeeSummary`, `getMyCertificates`
- New **`src/lib/courseFilters.ts`**: `filterCourses(courses, { q, categoryId, format, level, duration, price, status }, sort)`. One helper for My Courses, Explore and the public `/courses`.

---

## 4. The 7 updates

### Update 1: "My Dashboard" → "Home"

| Change | File |
| :--- | :--- |
| Nav label → **Home**, icon `Home` | `components/layout/AppShell.tsx:53` |
| Metadata title → "Home" | `app/student/layout.tsx` |
| `StudentDashboardPage` → `StudentHomePage` | `app/student/page.tsx:26` |
| Any "Dashboard" text in student pages → "Home" | grep under `app/student` |

The route stays `/student`. The admin "Dashboard" is unchanged.

**Done when:** the sidebar, the mobile bar and the browser tab all say "Home".

---

### Update 2: My Courses (analytics + cards + search/filter) and the course detail page

#### 2a. `/student/courses`

```text
┌──────────────────────────────────────────────────────────────────────┐
│ My Courses                                    [Explore Courses →]    │
├──────────┬──────────┬──────────┬──────────┬──────────┬───────────────┤
│ Enrolled │ In prog. │ Completed│ Avg prog.│ Quizzes  │ Practicals    │
│    2     │    1     │    1     │   46%    │  6 / 11  │ 3 approved    │
├──────────────────────────────────────────────────────────────────────┤
│ [🔍 Search my courses…] [Category ▾] [Format ▾] [Status ▾] [Sort ▾]   │
│ Tabs:  All (2) · In progress (1) · Completed (1) · Not started (0)   │
├──────────────────────────────────────────────────────────────────────┤
│ ┌─────────────┐  ┌─────────────┐                                     │
│ │ thumbnail   │  │ thumbnail   │   ← cards, grid 1/2/3 columns       │
│ │ Offline·90d │  │ Recorded·90d│                                     │
│ │ Title       │  │ Title       │                                     │
│ │ ████░░ 46%  │  │ ██░░░░ 12%  │                                     │
│ │ Next: Day 24│  │ Resume: 4:12│                                     │
│ │ [Continue]  │  │ [Continue]  │                                     │
│ └─────────────┘  └─────────────┘                                     │
├──────────────────────────────────────────────────────────────────────┤
│ Recommended for you (update 3)              [Explore Courses →]      │
└──────────────────────────────────────────────────────────────────────┘
```

- **Analytics strip:** 6 `StatCard`s: enrolled, in progress, completed, average progress, quizzes passed / total, practicals approved. The 7th card, **attendance %**, appears only when the student has an attendance course (update 5).
- **Card:** thumbnail, format badge (Offline / Live / Recorded), category chip (colour from the category), duration, progress, next step (offline/live: "Next: Day X topic"; recorded: "Resume: lesson · time"), last activity, status. **Card click → detail page; Continue → player.**
- **Search:** title, category name, tags (debounced).
- **Filters:** Category (dynamic), Format, Status, Level. **Sort:** Recently active · Progress · Name · Newest.
- **URL state:** `?q=&cat=&format=&status=&sort=`, so refresh and the back button keep the filters.
- **Empty states:** "No courses match" with a Clear filters button; "Not enrolled yet" with an Explore Courses button.

#### 2b. `/student/courses/[courseId]`: course detail (new)

The current module lock/unlock cards move here unchanged.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ ← My Courses                                                         │
│ [Offline · 90 days · Digital Commerce]  Digital Commerce … Expert    │
│ Batch FETA-2026-D1 · 11:00–1:30 · Day 24 of 90 today                 │
│ ████████░░░░ 46%           [▶ Continue: Day 24 Pricing on Amazon]    │
├──────────────────────────────────────────────────────────────────────┤
│ Overview | Learning Path | Resources | Quizzes & Assessments         │
│ | Practicals | Attendance* | Certificate      * offline & live only  │
└──────────────────────────────────────────────────────────────────────┘
```

| Tab | Content |
| :--- | :--- |
| **Overview** | Tagline, outcomes, portfolio, eligibility note, instructor + batch timing (offline/live), day split, mini analytics |
| **Learning Path** | Module cards with lock state, reason and quiz button. Expand a module to see its day-by-day plan and lessons; a lesson opens the player at that lesson (`/student/learn/[courseId]?lesson=…`) |
| **Resources** | Every PDF, sheet, template and link from **unlocked** lessons in one list: search, a type filter (PDF / Sheet / Template / Link), module name. Locked lessons' resources show 🔒 |
| **Quizzes & Assessments** | Module quizzes (best score, attempts left, pass/fail, Take/Retry) + faculty assessments (day, rubric, result, remarks) |
| **Practicals** | This course's submissions: status, admin feedback, resubmit |
| **Attendance*** | This course's %, present/late/absent counts, list by date + day + topic. Live rows show "Auto · watched 82%" |
| **Certificate** | This course's checklist + View/Print when issued |

- **Tabs in the URL** (`?tab=resources`), so links can open a specific tab (e.g. from Home).
- **Guards (S1, S2):** detail, player and quiz pages check enrolment. Not enrolled → redirect to the preview page `/student/explore/[courseId]` (D-3). Unknown id → a not-found state.
- The player gets a **"← Course details"** link.

**Done when:** My Courses → card → detail → Continue → back → Resources → open a PDF works, and filters and tabs survive a refresh.

---

### Update 3: Recommended courses (bottom of My Courses)

`getRecommendedCourses(studentId, limit = 3)` ranks published courses the student doesn't own:

| Rule | Points | Example |
| :--- | :--- | :--- |
| Next level up, same category | +3 | Launchpad 30d → Professional 60d |
| Same course, other format | +2 | Offline Expert student → Expert **Recorded** (revise at home) |
| New tags (skills not covered yet) | +1 | Adds "Meta Ads" |
| Flagship | +1 | |
| Lower level in a category already completed | −2 | Don't suggest Launchpad to an Expert graduate |

- Up to 3 cards (same card as Explore) with a **"Why recommended"** line, plus **View** (→ preview page, D-3) and **Buy / Register**.
- An **"Explore Courses →"** CTA (D-6).
- If nothing is left: "You're enrolled in every FETA course 🎉".
- Home shows the top 1 recommendation in a small card (enhancement).

---

### Update 4: categories everywhere (dynamic, D-5)

| Page | Change |
| :--- | :--- |
| **Admin `/admin/courses`** | New **Categories** tab (CRUD, publish, reorder, delete-with-reassign); Category dropdown + "+ New category" in the course form (§3.1) |
| **Student `/student/explore`** | Category chips with counts; search (title, tags, subtitle); filters: Format, Level, Duration (30/60/90), Price range, "Hide enrolled"; sort: Featured · Price ↑ · Price ↓ · Duration. With no filter applied, courses are **grouped by category** in admin order |
| **Student `/student/explore/[courseId]`** (new, D-3) | Read-only preview: overview, outcomes, day-by-day curriculum, free-preview lessons playable, price/MRP/% OFF, **Buy now** (recorded/live) or **Register** (offline). Learning Path, Resources and Quizzes tabs show 🔒 "Enrol to unlock" |
| **Student `/student/courses`** | Category filter (update 2a) |
| **Public `/courses`** | Same chips + `filterCourses()` |
| **Public `/courses/[id]`, cards everywhere** | Category chip with the category's colour |

**Done when:** an admin creates "Digital Marketing", moves a course into it, and it appears as a chip on Explore, My Courses and public `/courses` without any code change. Deleting it asks where to move the course.

---

### Update 5: attendance only for offline & live; dynamic student panel

**Rule:** `requiresAttendance(course)` → offline ✅, live ✅ (auto ≥ 50% watched), recorded ❌.

| Place | Behaviour |
| :--- | :--- |
| **Sidebar + mobile bar** | "Attendance" shows only if the student has ≥ 1 attendance course (`getStudentNav`) |
| **Home** | Attendance KPI + "This week's schedule" only for attendance courses. A recorded-only student sees **"Continue watching"** (last lesson + resume point) and **"Learning streak"** in their place |
| **Attendance page** | Course switcher (attendance courses only); per-course %, counts, filters (month, status); source badge (Manual / Auto-live). If opened by URL without an attendance course: "Attendance isn't tracked for recorded courses" + Home button |
| **Course detail** | Attendance tab only for attendance courses |
| **Certificate checks** | "75%+ attendance" only for attendance courses, per course |
| **Admin attendance** | Batch picker shows offline + live batches. Offline: manual marking saves `courseId`. Live: session list with watch % per student + **Finalize attendance** (≥ 50% rule) |

**Other dynamic rules from `getStudentNav(studentId)`:**

| Menu / widget | Shows when |
| :--- | :--- |
| Attendance | Any offline or live course |
| Support → "Extended support" option | Any course with `supportDays > 0` |
| Certificates badge | Count of issued certificates |
| Fees red dot | Any course with `due > 0` |
| "Join live class" on Home | A live session for the student's live batch is on now (or within 15 minutes) |

**Mobile bar (S10):** Home · My Courses · Explore · Fees · **More** (a sheet with Attendance*, Certificates, Support, Profile).

**Done when:** switching the demo student (AppShell picker) between `stu_01` (offline + recorded), `stu_08` (recorded only) and `stu_09` (live) changes the menu, Home widgets, course tabs and certificate checks.

---

### Update 6: fees & payments (D-1)

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Fees & Payments                                                      │
├────────────┬────────────┬────────────┬───────────────────────────────┤
│ Total fees │ Paid       │ Due        │ Due now: ₹9,500 · Expert 90d  │
├──────────────────────────────────────────────────────────────────────┤
│ My course fees  (one row per enrolment)                              │
│ Expert 90d · Offline    ₹19,500 Paid ₹10,000 Due ₹9,500 [Pay ₹9,500] │
│ Expert · Recorded       ₹12,999 Paid ₹12,999 ✓ Paid      [Receipts]  │
│ ℹ Want to pay in parts? Partial payments are accepted at the FETA    │
│   centre only.                                                       │
├──────────────────────────────────────────────────────────────────────┤
│ Payment history                                                      │
│ Tabs: All · Program fees · Course purchases · Pending/Failed · Refund│
│ [🔍 receipt / ref / note] [Course ▾] [Method ▾] [Channel ▾] [Status ▾]│
│ [From] [To] [Sort: Newest ▾]                            [Export CSV] │
│ Date | Receipt | Course | Category | Channel | Method | Status | ₹   │
│ (row click → payment detail) · Pagination                            │
└──────────────────────────────────────────────────────────────────────┘
```

**Student: online full payment**
1. **Pay ₹{due}** on a course row opens a 3-step dialog: **Review** (course, net fee, paid, **amount = full due, not editable**) → **Method** (UPI / Card / Net Banking) → **Processing** (simulated gateway: spinner → success; a "Simulate failure" toggle in demo mode).
2. On success, save a row with `channel: "online"`, `category: "full_payment"`, `status: "success"`, `courseId`, `enrollmentId`, then show the receipt and the celebration modal.
3. On failure, save a `status: "failed"` row. It appears under **Pending/Failed** with **Retry payment**.
4. A second click while processing is ignored (no double payment). A course with `due = 0` shows "Paid ✓" and no pay button.

**Admin: centre payments (`/admin/fees`, fixes A1)**
- "Collect at centre" dialog: student → course (their enrolments) → **amount (1 … due, default = due)** → method (Cash / UPI / Card / Bank Transfer) → reference → note. Saves `channel: "centre"`, `category: "installment"` (or `"full_payment"` when amount = due).
- Admin fee table gets the same Channel and Status filters.

**Registration (`/register`, fixes P1)**
- **Offline:** two options: **₹0 Reserve seat** (pay full online later from the fees page, or partial at the centre) and **Pay full fee now** (amount = the selected course's offer price, not ₹19,500). Remove ₹1,000 deposit and ₹5,000 installment.
- **Recorded/live:** full price at checkout (as today, coupons kept).

**Payment detail (row click):** receipt no, date and time, course, category, channel, method, reference, status timeline (initiated → success/failed/refunded), amount breakdown (course fee, discount/coupon, this payment, balance after), Print / Download (existing `FeeReceiptModal`).

**History tools:**
- **Tabs:** All · Program fees (registration + installments + full) · Course purchases · Pending/Failed · Refunds.
- **Search:** receipt, reference, note.
- **Filters:** course, method, channel, status, date range.
- **Sort:** date, amount.
- **CSV** (`downloadCsv`) and pagination (`PaginationBar`).

**Remove:** hard-coded 50/50 installment cards, the "Pay-Later Balance" label, the partial amount input, and student-side Cash (S7).

---

### Update 7: "My Certificates" page

New nav item **Certificates** (`Award` icon) → **`/student/certificates`**.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ My Certificates           1 issued · 1 ready · 1 in progress         │
│ [🔍 Search] [Status ▾] [Course ▾] [Category ▾]                        │
├──────────────────────────────────────────────────────────────────────┤
│ ┌─ ISSUED ─────────────────┐ ┌─ READY ─────────┐ ┌─ IN PROGRESS ──┐  │
│ │ 🏅 Expert 90-Day         │ │ Expert Recorded │ │ Professional   │  │
│ │ FETA-CERT-2026-006       │ │ All checks met  │ │ 2 of 4 met     │  │
│ │ Issued 01 Dec 2026       │ │ Issued on next  │ │ ✓ Quizzes      │  │
│ │ Verify: 7KQ-29D          │ │ visit / auto    │ │ ✗ Fees (₹2,000)│  │
│ │ [View] [Print] [Copy no.]│ │ [View preview]  │ │ [What's left →]│  │
│ └──────────────────────────┘ └─────────────────┘ └────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

- **One card per enrolment.** Each card has one of three states:
  - **Issued:** a `Certificate` row exists.
  - **Ready:** all checks met. Recorded courses auto-issue; offline/live wait for admin or the ceremony.
  - **In progress:** shows the checklist, and each unmet item links to its fix (Fees → Pay, Quiz → Take quiz, Practical → Resubmit).
- **View** opens `CertificateModal`, now fed by a `Certificate` row: certificate no, verify code, issue and ceremony date, grade, category.
- **Print** uses the browser's print to PDF.
- **Search/filter:** course, certificate no, status, category.
- Home's certificate button and the course detail **Certificate** tab link here.
- **Admin student profile:** "Issue certificate" per course.
- *(Later, optional)* a public `/verify/[code]` page using demo data.

---

## 5. Enhancements added in v2

These make the 7 updates feel complete. Each is small, and they're grouped by the page they belong to.

| # | Enhancement | Page | Why |
| :--- | :--- | :--- | :--- |
| E1 | **Resume where you left off** for recorded lessons (save last lesson + video time in state) | Player, Home, My Courses card | Recorded courses depend on it |
| E2 | Recorded lesson "watched" = **≥ 80% of the video played** (or the student marks it done) | Player | Progress for recorded courses that means something; uses the same idea as the live 50% rule |
| E3 | **Continue watching** + **Learning streak** (days in a row with activity) on Home for recorded-only students | Home | Replaces the attendance widgets for recorded-only students |
| E4 | **Shared `CourseCard`, `CourseFilters`, `EmptyState`, `StatusBadge`** components | All course pages | One look, less code; fixes drift between Explore and My Courses |
| E5 | **Filters and tabs in the URL** (search params) | My Courses, Explore, Fees, Certificates, course detail | Refresh and the back button keep state; links can be shared |
| E6 | **Skeleton loaders** while state hydrates (the existing `loading.tsx` pattern) | New pages | No flash of "0 courses" before data loads |
| E7 | **Accessible filters:** labelled inputs, keyboard-reachable chips, `aria-live` result count ("3 courses") | All filter bars | Required for a usable UI on any device |
| E8 | **Notice → deep link:** a notice about a quiz or assessment links to that course's tab | Home | Fewer clicks |
| E9 | **"What's left" links** from certificate checks to the fixing page | Certificates | Students know the next step |
| E10 | **Fee due reminder** banner on Home when `due > 0` (offline: from batch start) | Home | Clear, gentle nudge |

---

## 6. Other fixes

| # | Fix | Where |
| :--- | :--- | :--- |
| O1 | Replace hard-coded `"course_03_expert"` fallbacks with first enrolled / first published course, or an empty state | 10+ places (D3) |
| O2 | Home: no fake course for a student with zero enrolments; show Explore Courses | `app/student/page.tsx:48` |
| O3 | Player: unknown course id → not-found state | `learn/[courseId]/page.tsx:281` |
| O4 | `getStudentAttendanceRate`, `getCertificateStatus`, `getCourseProgress` take `courseId` | `LMSContext.tsx` |
| O5 | Admin "Add student": course and fee from the chosen batch, not `courses[0]` / `14500` | `admin/students/page.tsx:59,139` |
| O6 | Landing demo link → `/student/courses`, not a fixed course id | `InteractiveShowcase.tsx:230` |
| O7 | Update README route map + `report.md` status | docs |

---

## 7. Routes, files & demo students

### Student routes after this work

| Nav | Route | Status |
| :--- | :--- | :--- |
| Home | `/student` | changed |
| My Courses | `/student/courses` | rewritten |
| — | `/student/courses/[courseId]` | **new** |
| Explore Courses | `/student/explore` | changed |
| — | `/student/explore/[courseId]` | **new** (preview, D-3) |
| Attendance *(dynamic)* | `/student/attendance` | changed |
| Fees & Payments | `/student/fees` | rewritten |
| Certificates | `/student/certificates` | **new** |
| Support & Doubts | `/student/support` | small changes |
| My Profile | `/student/profile` | unchanged |
| — | `/student/learn/[courseId]`, `/student/quiz/[moduleId]` | guards + resume |

### New files

`src/data/categories.ts` · `src/data/certificates.ts` · `src/data/liveSessions.ts` · `src/lib/studentSelectors.ts` · `src/lib/courseFilters.ts` · `src/components/shared/CourseCard.tsx` · `CourseFilters.tsx` · `EmptyState.tsx` · `PaymentDialog.tsx` · `src/app/student/courses/[courseId]/page.tsx` · `src/app/student/explore/[courseId]/page.tsx` · `src/app/student/certificates/page.tsx`

### Demo students to test with (AppShell picker)

| Student | Courses | Shows |
| :--- | :--- | :--- |
| `stu_01` Aarav | Expert 90d (offline) + Expert Recorded | Mixed panel, 2 ledgers, 2 certificate cards, filters |
| `stu_05` Kabir | Launchpad 30d (offline), partial paid at centre | Offline + due + "Pay full online" |
| `stu_06` Ananya | Expert 90d (completed) | Issued certificate |
| `stu_07` Sana | Launchpad (₹0 reserved) | Full due, first online payment |
| `stu_08` *(new)* | Expert Recorded only | **No attendance anywhere**, resume, streak, auto-issued certificate |
| `stu_09` *(new)* | Professional Live | Live attendance auto (80% present / 30% absent) |

---

## 8. Build order & effort

Each phase ends with `tsc` + `eslint` + `next build` + a click-through with the demo students above.

| Phase | Work | Covers | Effort* |
| :--- | :--- | :--- | :--- |
| **0** | Foundation: dynamic categories (state + seed), `format`/`level`/`tags`, `requiresAttendance`, per-course fees + `channel/status`, `Certificate` collection, live session types, new seed data, selectors + `filterCourses`, type clean-up, `STORAGE_KEY` → v16 | §3, D1, D2, S9 | 1.5 days |
| **1** | Home rename + dynamic nav + mobile "More" + enrolment guards | U1, U5 (nav), S1–S3, S10, O2, O3 | 0.5 day |
| **2** | Shared components (E4) + My Courses list + recommended | U2a, U3, E4, E5 | 1 day |
| **3** | Course detail page (tabs) + preview page for non-enrolled | U2b, D-3 | 1.5 days |
| **4** | Admin category CRUD + category filters on Explore & public `/courses` | U4, S11, S12 | 1 day |
| **5** | Fees: course ledger, online full payment, history tools, payment detail; admin partial at centre; `/register` options | U6, S5–S7, P1, A1 | 1.5 days |
| **6** | Certificates page + per-course checks + admin issue per course + recorded auto-issue | U7, S8, E9 | 1 day |
| **7** | Recorded polish: resume, 80% watched, Continue watching, streak | E1–E3 | 0.5–1 day |
| **8** | Attendance per course (offline) + admin `courseId` on marking | U5 (offline), S4, D4 | 0.5 day |
| **9** | **Live (light):** sessions, join/leave log, ≥ 50% finalize, auto rows, Home "Join live" | U5 (live), D-2 | 0.5–1 day |
| **10** | Leftovers O1, O4–O7, E6–E8, E10, remove `deliveryMode`, e2e smoke tests | §5, §6 | 0.5–1 day |

\*Rough single-developer estimates. **Total about 10–12 working days.** Offline and recorded work (phases 0–8) comes before live (phase 9), as agreed. Phases 1–8 can ship one at a time after phase 0.

---

## 9. Test checklist

Run after every phase that touches the flow. Extend `tests/e2e-smoke.spec.ts` with the starred rows.

| # | Flow | Expected |
| :--- | :--- | :--- |
| T1★ | `stu_08` (recorded only) opens the panel | No Attendance in sidebar, mobile "More", Home or course tabs; certificate has no attendance check |
| T2★ | My Courses: search "amazon", filter Format = Recorded, refresh | Same results after refresh (URL state) |
| T3★ | Card → detail → Continue → "← Course details" → Resources → open PDF | Each step works; locked resources show 🔒 |
| T4★ | Open `/student/learn/<course not owned>` | Redirect to preview page, no lessons playable except free preview |
| T5 | Recommended for `stu_05` (Launchpad) | Professional 60d is first, with "Next step after Launchpad" |
| T6★ | Admin adds category "Digital Marketing", moves a course, deletes it with reassign | Chips update on Explore, My Courses, public `/courses`; no orphan course |
| T7★ | `stu_07` pays full due online (success) | Due = 0, receipt shown, row `online / full_payment / success` |
| T8 | Same with "Simulate failure", then Retry | Failed row in Pending/Failed; retry succeeds; no duplicate success |
| T9 | Student fees dialog | No amount box and no Cash option |
| T10★ | Admin collects ₹3,000 of a ₹9,500 due at the centre | Row `centre / installment`; student due = ₹6,500 |
| T11 | `/register` offline | Only ₹0 and full fee options; full = selected course price |
| T12★ | Certificates for `stu_01` | 2 cards with correct per-course states; "What's left" links work |
| T13 | `stu_09` live session finalize | 80% watcher present, 30% watcher absent, both `auto_live` |
| T14 | Mobile width (375 px) | Bottom bar shows 4 items + More; filters wrap; tables scroll |
