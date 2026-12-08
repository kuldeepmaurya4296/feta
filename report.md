# FETA LMS — Frontend Audit Report

**Date:** 8 Dec 2026
**Scope:** Frontend UI, user flows and dummy data only. Backend, APIs and deployment are out of scope.
**Sources compared against the app:**

- `FETA Course 01 - Amazon Business Launchpad.pdf` (30 days)
- `FETA Course 02 - Amazon Professional.pdf` (60 days)
- `FETA Course 03 - Digital Commerce and Business Entrepreneurship Expert.pdf` (90 days)
- `public/feta-syllabus.pdf` (the PDF the app was linking to)

**How the audit was done:** I extracted the text of all four PDFs and compared it, day by day, with `src/data/*`. Then I read the state layer (`src/context/LMSContext.tsx`) and traced each portal's pages (Public, Student, Admin) to see what a FETA student, trainer or admin can and cannot do. `tsc`, `eslint` and `next build` all pass after the changes listed in §1.

---

## Summary

The app already covers the core LMS loop: catalogue → registration → batches → lessons → quizzes → attendance → fees → certificate. Prices, durations and module day ranges match the PDFs.

The main gap is **granularity**. FETA is taught **day by day** (30/60/90 numbered days, each with a topic and a theory/practical/support tag). The app models each course as **4–7 large lessons** and has no idea which day a batch is on. So the day-wise curriculum, the assessments named in the PDFs (Listing Assessment, Live Ads Assessment, Project Presentation), the take-home portfolio, guest lectures and extended support days have no place in the UI.

| Area | Status |
| :--- | :--- |
| Course prices, MRP, discounts, durations | ✅ Match the PDFs |
| Module structure and day ranges | ✅ Match (2 / 4 / 6 modules) |
| Theory/practical split (`methodologySplit`) | ✅ Matches (23/77, 30/70, 27/64/9) |
| Day-by-day curriculum | ⚠️ Was missing. **Now added as data (§1)**; only partly shown in the UI |
| Lessons per course | ❌ 4 / 4 / 7 lessons for 30 / 60 / 90 days |
| Syllabus PDF linked in lessons | ❌ Linked the wrong (old 45-day) PDF. **Fixed (§1)** |
| Quiz depth | ❌ 1–2 questions per module quiz |
| Practical review loop | ❌ Admin can only "Approve". Students never see feedback |
| FETA assessments, portfolio, guest lectures, support days | ❌ Not modelled |
| Online courses (checkout, coupons) | ⚠️ UI exists, but there is no online course in the data, so the flow can't be demoed |

---

## 1. Changes made in this pass (data folder)

You asked for structured, fast data in the `data` folder that the frontend uses. I made these changes and kept every existing export and page layout as it was.

| File | Change |
| :--- | :--- |
| `src/data/curriculum.ts` *(new)* | The full official day-by-day curriculum for all 3 courses, transcribed from the PDFs: day/day range, module, theory/practical/support, label (Assessment, Project, Guest Lecture, Ceremony…), title and summary. Also per-course MRP, discount %, day split, "What you'll be able to do" outcomes, Course 01 take-home portfolio, eligibility disclaimer and syllabus PDF link. **Checked by script:** every day from 1 to N is covered exactly once, and the counts equal the PDF totals: 7+23, 18+42, 24+58+8. |
| `src/data/lookup.ts` *(new)* | O(1) lookups built once at load time: `getSyllabus(courseId)`, `getCurriculumDay(courseId, day)`, `getModuleCurriculum(moduleId)`, `getBatchDayNumber(batch, totalDays)`, `formatDayRange()`, plus generic `indexById()` and `groupBy()` for live state (use them with `useMemo` in place of repeated `.find()` scans). |
| `src/data/types.ts` | Added the `CurriculumDay`, `CurriculumDayKind` and `CourseSyllabus` types. |
| `src/data/index.ts` | Exports `courseSyllabi` and the lookup helpers. |
| `public/syllabus/*.pdf` *(new)* | The 3 official course PDFs, served from clean URLs. |
| `src/data/lessons.ts` | Lesson PDFs and resources now point to each course's own PDF instead of `/feta-syllabus.pdf`. |
| `src/context/LMSContext.tsx` | `STORAGE_KEY` bumped from `v13` to `v14`, so browsers drop the cached copy with the old PDF links. This **resets demo data in the browser once**. |
| `src/app/courses/[id]/page.tsx` | Each module card has a collapsible **"Day-by-day plan"**. The price card shows **% OFF**, the **day split** and a **Download Official Syllabus (PDF)** link. |
| `src/app/student/page.tsx` | The dashboard banner shows **"Today in class · Day X of N: topic"**, worked out from the batch start date. Before the batch starts it shows the start date and the Day 1 topic. |

**Why static and not in state:** the official curriculum is reference data, not something admins edit day to day. Keeping it out of `localStorage` means no hydration cost and no stale copies. When it does need to be editable, see §6.

---

## 2. Content gaps: PDF vs app data

### 2.1 Course 01: Amazon Business Launchpad (30 days)

| PDF | App | Gap |
| :--- | :--- | :--- |
| 7 theory days, each its own topic | 2 lessons (Day 1, Day 5) bundle Days 1–4 and 5–7 | Day 2–4, 6, 7 have no lesson, video, quiz or practical of their own |
| 23 practical days in 11 blocks (Account → Navigation → Listings 6 days → **Listing Assessment** → Pricing & Inventory → Ads 4 days → A+ → Orders → Reports → Project → Ceremony) | 2 lessons (Day 8, Day 23) | Assessment day, reports day, project presentation and ceremony are not separate steps |
| **Take-home portfolio:** Listings, Ad Campaign, Final Project, Certificate | Not shown anywhere | Portfolio checklist missing for student and admin |
| "What you'll be able to do" (6 outcomes) | Only 4 marketing `highlights` | Outcomes not shown on course page *(now in data)* |
| Eligibility note (A+ / Brand Story need brand eligibility; live account depends on Amazon access) | Not shown | Disclaimer missing on course page *(now in data)* |

### 2.2 Course 02: Amazon Professional (60 days)

| PDF | App | Gap |
| :--- | :--- | :--- |
| Module 1: 4T + 7P, 11 day topics (Word, Excel ×3 days, Email…) | 1 lesson | 10 day topics missing |
| Module 2: 5 day topics | 1 lesson | 4 missing |
| Module 3: 10T (incl. **Business Plan Creation Activity**, Doubt Clearing) + 30P (incl. **Listing Assessment, Live Ads Practical Assessment, Account Health & POA**) | 1 lesson | No business-plan submission, no assessment days |
| Module 4: PD 57–59 + Ceremony 60 | 1 lesson | — |
| No quiz for Module 4 | — | Fine (it is the last module), but the certificate rule "all quizzes passed" therefore only checks 3 of 4 modules |

### 2.3 Course 03: Digital Commerce & Business Entrepreneurship Expert (90 days)

| PDF | App | Gap |
| :--- | :--- | :--- |
| Module 3: 56 days, 12T + 44P, incl. APOB, FBA shipment, Sponsored Brands/Display, Promotions, Campaign Optimisation, **Live Marketplace Implementation Project (Days 68–70)** | 2 lessons | Biggest gap: 56 days → 2 lessons |
| Module 5: **4 named guest lectures** (Days 76–79) | 1 lesson | No guest/speaker data, no per-lecture attendance |
| Module 6: **8 Extended Support Days** (82–89): "one-on-one doubt solving, business guidance" | Mentioned in text only | No way to book or log a support session |
| Module 3 description says "GST & **Brand Registry**" | PDF says GST and **Trademark** | Wording mismatch in `modules.ts` (`mod_c3_3`) |
| Module 6 description says "guided live project mentoring" | PDF says "one-on-one doubt solving, business guidance & e-commerce help" | Wording mismatch (`mod_c3_6`) |

### 2.4 Website content

- **`public/feta-syllabus.pdf` is out of date.** It describes a *"45-Day Career & Entrepreneurship Certification Syllabus"* with "Website & Storefront Setup" and a 30/40/30 split. None of the 3 current programs match this. It is no longer linked from lessons, but the file is still in `public/`. **Recommend deleting it or replacing it with the current brochure.**
- **Landing roadmap** (`website.ts → initialRoadmap`) shows only the 90-day course. 30-day and 60-day visitors see a roadmap that isn't theirs. Recommend a course switcher, built from `courseSyllabi`.
- README mentions a "Free Bag Pack benefit". No such text exists in the UI.

---

## 3. Flow audit by portal

### 3.1 Public (`/`, `/courses`, `/courses/[id]`, `/register`, `/login`)

| Flow | Works | Missing / issue |
| :--- | :--- | :--- |
| Browse catalogue | ✅ 3 courses with price, MRP, badge | No online course in data, so the "Online" filter and the coupon checkout (`FETA20`, `FAKHRI10`) can't be demoed |
| Course detail | ✅ Modules, lessons, free preview video *(+ day-by-day plan & syllabus PDF now)* | Outcomes, portfolio and eligibility note not shown yet (data is ready in `curriculum.ts`) |
| Register (₹0 / installment) | ✅ Creates student, enrolment and receipt | No batch-seat check: the batch `capacity` is not enforced. No duplicate check on email or phone |
| Login | ✅ Demo role picker | Expected for a frontend demo. No "forgot password" screen or student first-login flow (UI only) |
| Landing | ✅ | Three.js hero and Lenis smooth scroll load on `/` and `/login`. Heavy for mobile users; consider a static image fallback |

### 3.2 Student (`/student/*`)

| Flow | Works | Missing / issue |
| :--- | :--- | :--- |
| Dashboard | ✅ Progress, attendance, fees, notices, certificate status *(+ today's day/topic now)* | No "this week" schedule. No upcoming assessment or guest lecture |
| Learn (`/learn/[courseId]`) | ✅ Step-by-step: pre-quiz → video → PDF → notes → practical | Lessons are multi-day bundles, so a student on Day 20 can't open "Day 20" |
| Progress % | ✅ | Calculated as *completed lessons ÷ lessons*. With 4 lessons, one lesson = 25% of a 30-day program. Should be based on days or steps |
| Quiz | ✅ Timer, review, retry, confetti, next module unlock | 1–2 questions per quiz (11 quizzes, 16 questions in total). No attempt limit or cooldown. No question shuffle |
| Practical submission | ✅ Submit URL and notes, see status badge | **Student never sees `adminFeedback`**. No resubmission flow after "needs revision" |
| Attendance | ✅ Log and % | "Late" counts as present (fine). No per-day topic next to each attendance date |
| Fees | ✅ Pay balance, receipts | No installment schedule (due dates) |
| Certificate | ✅ 4 checks: attendance, quizzes, practicals, fees | No certificate number, issue date or verification link/QR. No ceremony date |
| Profile | ❌ | No student profile page to view or edit their own details |
| Doubts / support | ❌ | No "ask a doubt" or support-day booking, though the PDFs schedule doubt-clearing days and 8 support days |

### 3.3 Admin (`/admin/*`)

| Flow | Works | Missing / issue |
| :--- | :--- | :--- |
| Dashboard | ✅ KPIs, charts, notices | Submission panel: **only an "Approve" button with fixed feedback "Well done!"**. No "Needs revision" button and no feedback text box (`reviewSubmission` already supports both) |
| Batches | ✅ CRUD, assign courses, notices, lessons | No "batch is on Day X today" header. No holiday/Sunday calendar. Capacity not shown against enrolled count |
| Students | ✅ Directory, 360° profile, CSV, module lock overrides | No portfolio/assessment status per student |
| Attendance | ✅ Toggle matrix, mark all, CSV | Default date is hard-coded to `"2026-12-07"` (`admin/attendance/page.tsx:26`). It should default to today. No "topic taught" or day number saved with the attendance record |
| Fees | ✅ Collect, receipts, CSV | No installment plan or due-date reminders |
| Course studio | ✅ Full CRUD for courses, modules, lessons and quizzes | No day-wise view. Can't edit the official curriculum (static for now) |
| Website CMS | ✅ Reels, hero, FAQs, roadmap | Roadmap is for one course only (see §2.4) |
| Assessments | ❌ | No rubric or faculty-checklist screen for Listing Assessment, Live Ads Assessment or Project Presentation |
| Guest lectures | ❌ | No speaker, date or topic management |

---

## 4. Dummy-data consistency issues

| # | Issue | Where | Suggested fix |
| :--- | :--- | :--- | :--- |
| D1 | Kabir Patel (`stu_05`) is enrolled in the **30-day Launchpad** but sits in the **60-day Pro batch** (`batch_feta_02`), which lists both courses | `students.ts`, `batches.ts` | Give each batch one program. Move Launchpad students to a Launchpad batch |
| D2 | `enr_01` says `amountPaid: 19500` but its receipt `FETA-RCP-1001` is the ₹10,000 first installment | `enrollments.ts` | Store the first payment, or drop `amountPaid` and derive it from `fees` |
| D3 | Course 01 Phase 2 lessons use program day numbers 8–30, while the PDF numbers Phase 2 as Day 1–23 | `lessons.ts` | Keep program days (as `curriculum.ts` does), and show "Practical Day n" as a sub-label if needed |
| D4 | Quiz banks have 1–2 questions | `quizzes.ts` | 8–10 questions per module, drawn from the day topics in `curriculum.ts` |
| D5 | Only 2 practical submissions and 2 notices exist | `submissions.ts`, `announcements.ts` | Add one example of each status (`pending`, `approved`, `needs_revision`) and each notice type |
| D6 | Attendance seed covers only 4 dates | `attendance.ts` | Seed attendance from each batch's start date to today, so dashboards and charts look realistic |
| D7 | All lesson videos are 2 placeholder YouTube IDs | `lessons.ts`, `reels.ts` | Fine for a demo. Replace with FETA recordings when they exist |
| D8 | `mod_c3_3` / `mod_c3_6` descriptions don't match the PDF wording | `modules.ts` | See §2.3 |

---

## 5. Missing FETA features, by priority

**P0: needed for the app to match how FETA actually teaches**

1. **Day-wise lessons.** Generate one lesson per curriculum entry (or per day) from `curriculum.ts`, so the student player, progress and course studio follow the same day numbers as the PDF. *(The data now exists; the lesson seed still needs expanding.)*
2. **Practical review loop.** Admin gets "Approve" and "Needs revision" plus a feedback box. The student sees the feedback and can resubmit.
3. **Progress by days or steps**, not by the number of bundled lessons.
4. **Attendance date defaults to today**, and each attendance date shows the day number and topic for that batch.

**P1: FETA-specific items named in the PDFs**

5. **Assessments:** Listing Assessment, Live Ads Practical Assessment and Project Presentation as gradable items with a faculty checklist. Show them on the student roadmap and in the certificate checks.
6. **Take-home portfolio** checklist (Course 01: Listings, Ad Campaign, Final Project, Certificate).
7. **Course 03 extended support days:** student books a slot or logs a doubt; admin sees a queue.
8. **Guest lectures:** speaker name, date and topic, with attendance per lecture.
9. **Certificate:** certificate number, issue/ceremony date, printable verification code.
10. **Course page:** show outcomes, portfolio and the eligibility disclaimer (already in `curriculum.ts`).
11. **Per-course landing roadmap** instead of the single 90-day one.

**P2: polish and demo completeness**

12. Batch calendar with Sundays/holidays, so "Day X" skips non-class days (`getBatchDayNumber` counts calendar days today).
13. Batch capacity check on registration, and a duplicate email/phone check.
14. Installment schedule with due dates on the student fee page.
15. Student profile page.
16. At least one online course in the seed data, so checkout and coupons can be demoed.
17. Bigger quiz banks with shuffling and an attempt limit.
18. Delete or replace the outdated `public/feta-syllabus.pdf`.
19. Lighter landing and login on mobile (Three.js hero is optional).

---

## 6. Recommended data folder shape (next step)

The current folder already mirrors MongoDB collections, which is good. To keep it structured and fast as the dummy data grows:

```text
src/data/
├── types.ts            # all document types (now includes CurriculumDay / CourseSyllabus)
├── curriculum.ts       # ✅ official day-by-day syllabus (static, from the PDFs)
├── lookup.ts           # ✅ O(1) indexes + selectors (getSyllabus, getCurriculumDay, indexById, groupBy)
├── courses.ts  modules.ts  lessons.ts  quizzes.ts      # course content (editable via admin)
├── batches.ts  students.ts  enrollments.ts            # people & cohorts
├── attendance.ts  fees.ts  submissions.ts  announcements.ts
├── reels.ts  website.ts                                # website CMS
└── index.ts            # single import point
```

Next steps, in order:

1. **Generate `lessons.ts` from `curriculum.ts`.** Write a small seed function that maps each `CurriculumDay` to a `Lesson` (same `moduleId`, `dayNumber = day`, `methodologyTag = kind`). Keep the rich content/video of the 15 existing lessons by merging them on `dayNumber`. That gives 18 / 38 / 63 day-topics for the 3 courses, with no hand-typing.
2. **Use `indexById` / `groupBy` with `useMemo` in `LMSContext`.** Helpers such as `getStudentPaidAmount`, `getCourseProgress` and `isModuleUnlockedForStudent` currently do repeated `.find()` / `.filter()` passes over whole collections on every render. Fine at this size, slow once attendance has thousands of rows.
3. **Add fields when the features in §5 are built:** `AttendanceRecord.dayNumber`, `PracticalSubmission.attempt`, an `Assessment` collection, `Batch.holidays: string[]`, `Certificate { number, issuedAt }`.
4. **If admins need to edit the curriculum,** move `courseSyllabi` into `LMSState` and bump `STORAGE_KEY`. Until then it stays static (faster, never stale).

---

## Appendix: verification

- `npx tsc --noEmit` passes.
- `npx eslint` on the changed files passes.
- `npx next build` passes (28 routes).
- Curriculum check: day coverage 1..N exactly once per course; theory/practical/support counts are 7/23/0, 18/42/0 and 24/58/8, equal to the PDFs.
- Not done: a manual click-through in the browser. The UI changes are small (one collapsible list, one text line, one link), but should be checked visually once with `npm run dev`.
