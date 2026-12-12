# FETA LMS: Admin Panel (Teacher & FETA Admin) Research & Update Plan

**Date:** 11 Dec 2026
**Scope:** Frontend only: Next.js pages, `src/data` dummy data and `LMSContext`. No backend, no database.
**Roles:** the student portal is the learner side. The admin panel is used by **FETA admin** (owner/office) and **faculty** (teachers).
**UI rule:** enhance the existing pages in place. Reuse `Card`, `Badge`, `StatCard`, `Input`/`Select`, `FilterBar`, `PaginationBar`, `EmptyState`, `MediaUploader` and `ConfirmDialog`. No redesign, 3D or showcase animation.

> **Build status (12 Dec 2026): phases A–H are built.** Section 9 defaults were used: faculty view included, only FETA Admin edits course content, admission charges the full offer price with ₹0 paid, levels start as Beginner/Intermediate/Advanced, and salary/hours are out of scope.
> - **A, data:** faculty, levels, fee reminders, a "viewing as" setting and student notes are in `LMSContext`. Draft lessons are hidden from students. Level lists now come from data.
> - **B, faculty:** `/admin/faculty` (KPIs, category chips, filters, grid/table, CSV) and `/admin/faculty/[id]` (Overview, Courses & batches, Students and Activity tabs). There is a 3-step add/edit form with a photo, and delete can move classes to another trainer.
> - **C, links:** a trainer picker in the course and batch forms. Studio has trainer avatars and a trainer filter. "Your trainers" shows on student course pages, the Explore preview and the public course page.
> - **D, forms:**
>   - A 5-step course form with a live card preview, a level manager, split sliders (with "From syllabus" and a show-publicly toggle) and a 16:9 thumbnail check.
>   - The module form uses start/end days, checks overlap and can fill from the syllabus.
>   - The lesson form has a steps builder, a PDF title, a resources repeater, a 2–5 option pre-quiz, draft/published status, a day limited to the module range, and "Save & add next day".
>   - Modules and lessons can be reordered and duplicated.
>   - Course cards are now `aspect-video`.
> - **E, admission:** a 4-step Add student form with a photo and no fee fields. Its success panel links to `/admin/fees?collect=…`. Photos show across the lists, Student 360 and the student profile.
> - **F, Student 360:** tabs for Overview, Courses & batches, Attendance (month grid and CSV), Fees, Certificates, Quizzes & practicals (review inline) and Activity (with private notes). Risk flags show in the header.
> - **G, dues:** an overdue (aging) column and filter, a batch filter, a WhatsApp Remind button with a "Reminded on" log, and bulk select with Export or Remind.
> - **H, faculty view:** a "Viewing as" picker in the admin sidebar. Trainers see their own batches, students, attendance and dashboard. Fees, Website and Faculty are hidden and blocked, and courses are read-only.
> - **Not done:** Assessments, Guest Lectures and the batch detail page are not filtered for trainers yet. Category icon preview (§4.7) was skipped.
> - **Checks:** `tsc`, `eslint` and `next build` pass, and a seed-data script found no lesson outside its module days. Not tested in a browser.

---

## Contents

1. [Research: what institute LMS admin panels include](#1-research)
2. [Status of your 13 points](#2-status-of-your-13-points)
3. [Data model changes (do first)](#3-data-model-changes)
4. [Detailed plan per point](#4-detailed-plan-per-point)
5. [Faculty view: the "teacher" side of the admin panel](#5-faculty-view)
6. [Analysis of today's "Create lesson" form (point 13)](#6-create-lesson-analysis)
7. [Routes & files](#7-routes--files)
8. [Build order & estimate](#8-build-order)
9. [Decisions needed from you](#9-decisions-needed)
10. [Test checklist](#10-test-checklist)

---

## 1. Research

I looked at Indian coaching-institute ERPs (batch + fee + faculty tools), LMS course builders, and "Student 360" profile screens. Most sources are vendor pages, so treat them as common patterns, not standards.

| Pattern | What it means for FETA |
|---|---|
| A batch is tied to a **course, faculty and time slot**, with attendance per batch per day ([goclixy](https://saas.goclixy.com/blog/coaching-institute-batch-management-fee-collection-india)). | Batches get one or more **assigned faculty**. Attendance and practical review are owned by that faculty. |
| **Faculty is its own module** next to batches, fees and classes; some add faculty attendance, hours and salary ([IndiaMART listing](https://m.indiamart.com/brightray-solution/other-products.html), [MDM demo](https://mdmsolutions.biz/demo/coaching)). | A new **Faculty** page with profile, specialisation category, assigned courses/batches and workload. Salary is out of scope for now. |
| **Separate admin / faculty / student logins**; faculty handle batches, tests and attendance ([MDM demo](https://mdmsolutions.biz/demo/coaching)). | A **"Viewing as" switch** in the admin panel: FETA Admin (everything) or a faculty member (only their batches and courses). Frontend-only, like the student demo picker. |
| **Student 360**: one screen with academics, attendance, fees and documents in tabs, and flags for falling attendance or overdue fees ([OpenSIS](https://opensis.com/feature-student-information), [Schoolites](https://schoolites.com/services/student-information-system), [ClassMatrix](https://classmatrix.org/feature/student-crm.php)). | Rebuild `/admin/students/[id]` as tabs: Overview, Courses & Batches, Attendance, Fees, Certificates, Quizzes & Practicals, Activity. Add warning flags at the top. |
| LMS batch list shows **progress, attendance and last active** per learner; admin opens a per-student progress panel and issues certificates ([Frappe LMS](https://docs.frappe.io/learning/dashboards-and-statistics.md)). | The batch and student tables get Progress, Attendance and Last active columns. Certificates are issued per course (already built). |
| Course settings hold **progression rules, completion rules and one or more categories** ([SendPulse](https://sendpulse.com/en/knowledge-base/edu/settings/course-options)). Thumbnails should show the course clearly, without busy backgrounds ([Absorb](https://support.absorblms.com/hc/en-us/articles/360021138434)). | A step-by-step course form: Basics → Category, level & faculty → Pricing → Delivery split → Media → Publish. |
| A 1280×720 canvas is the standard **YouTube thumbnail** size ([Ruzuku/Canva](https://www.ruzuku.com/learn/tools/canva/create-video-thumbnails)). | All course and lesson thumbnails use **16:9 (1280×720)**, both in cards and in the upload hint. |

---

## 2. Status of your 13 points

✅ = built in this round (while finishing the student plan) · 🟡 = partly done · ⬜ = planned below

| # | Your point | Status |
|---|---|---|
| 1 | Faculty page: list all faculty with categories and full profile details, including a profile photo | ⬜ §4.1 |
| 2 | Courses list their faculty names; select multiple faculty | ⬜ §4.2 |
| 3 | Course, module and lesson create forms: dynamic, industry-level | 🟡 The course form has category, format, tags and duration. The full rebuild is in §4.3 |
| 5 | Student 360: registered courses and batch names, attendance, certificates, fees, analytics, per-course progress | 🟡 Per-course certificate issuing is done. Full tabs are in §4.4 |
| 6 | Create student profile: no fees, add a profile photo | ⬜ §4.5 |
| 7 | Fee receipt shows the course name | ✅ The receipt shows the course, payment type, paid via, and status |
| 8 | Pending dues: table with search, filter and sort | ✅ Per-course dues table with search, course/status filters, 4 sorts, CSV and a Collect button. Aging and reminders are in §4.6 |
| 9 | Category management, level management, and more in the create form | 🟡 Category management is done. Levels and extra fields are in §4.7 |
| 10 | Scrolling must not change amounts | ✅ Fixed once in the shared `Input`: number boxes ignore the mouse wheel everywhere |
| 11 | Theory / practical / live split works dynamically, with a show-or-hide setting on the published course | ⬜ §4.8 |
| 12 | Course thumbnails at YouTube thumbnail size | ⬜ §4.9 |
| 13 | Analyse "Create lesson" | ✅ Findings are in §6. The fixes are part of §4.3 |

---

## 3. Data model changes

New and changed items in `src/data/types.ts`, with dummy data in `src/data/*`:

```ts
// NEW: src/data/faculty.ts
export type FacultyStatus = "active" | "on_leave" | "inactive";
export type EmploymentType = "full_time" | "part_time" | "guest";
export interface Faculty {
  _id: string;               // "fac_01"
  name: string;
  photoUrl?: string;         // falls back to initials + avatarColor
  avatarColor: string;
  designation: string;       // "Senior Amazon Trainer"
  categoryIds: string[];     // → CourseCategory (same list as courses)
  skills: string[];          // "Seller Central", "PPC", "Canva"
  bio: string;
  qualifications: { title: string; institute: string; year?: string }[];
  experienceYears: number;
  languages: string[];       // "Hindi", "English"
  email: string;
  phone: string;
  city: string;
  linkedinUrl?: string;
  employmentType: EmploymentType;
  status: FacultyStatus;
  joinedAt: string;
  weeklyHours?: number;      // availability shown as workload
  createdAt: string;
}

// NEW: src/data/levels.ts (admin-managed like categories)
export interface CourseLevelItem { _id: string; name: string; description: string; order: number; }

// CHANGED
Course   += facultyIds: string[]; levelId?: string; language?: string; prerequisites?: string[];
            targetAudience?: string[]; maxSeats?: number; certificateEnabled?: boolean;
            showSplitOnPage?: boolean;          // point 11
            thumbnailAspect fixed at 16:9       // point 12 (UI only)
Batch    += facultyIds: string[];
Lesson   += status?: "draft" | "published";  // point 13
Student  += photoUrl?: string;               // point 6
AttendanceRecord.markedBy → facultyId when marked by a faculty member
```

Context (`LMSContext`) additions:
- `addFaculty`, `updateFaculty`, `deleteFaculty(id, reassignToId?)`, `setCourseFaculty(courseId, ids)`, `setBatchFaculty(batchId, ids)`.
- `addLevel`, `updateLevel`, `deleteLevel(id, reassignToId)`, `moveLevel`.
- `activeFacultyId` and `adminViewer: "admin" | facultyId`, for the faculty view (§5).
- Selectors: `getFacultyCourses`, `getFacultyBatches`, `getFacultyWorkload`, and `getStudentRiskFlags(studentId)` (low attendance, overdue fee, inactive for 7+ days, practical needing changes).

Dummy data: 6 faculty across the 3 categories, including one guest and one on leave. Each course gets 1–3 faculty. 3 course levels are seeded from today's values; "All Levels" is kept as a filter label only.

---

## 4. Detailed plan per point

### 4.1 Faculty page (point 1)

**Route:** `/admin/faculty` (new "Faculty" item in the admin menu, after Students) and `/admin/faculty/[id]`.

**List page**
- KPI cards: total faculty · active · on leave · courses covered · average weekly hours.
- Category chips with counts, using the same `CategoryChips` as courses. `FilterBar` with search (name, skill, phone), filters (category, employment type, status) and sort (name, experience, workload).
- A grid/table toggle. Each card shows the photo (or initials avatar), name, designation, category chips, top 3 skills, experience, courses taught, batches and a status badge.
- "Add faculty" button. CSV export.

**Add / edit faculty form** (dialog, 3 steps)
1. *Profile:* photo upload (`MediaUploader`, square crop hint 400×400), name, designation, employment type, status, joined date.
2. *Expertise:* categories (multi-select), skills (tag input), experience years, languages, qualifications (repeater: title, institute, year), bio.
3. *Contact & assignment:* email, phone, city, LinkedIn, and checkboxes for the courses and batches they teach.
- Validation: name, phone (10 digits) and at least one category are required. Duplicate phone or email warns.

**Faculty profile page** `/admin/faculty/[id]`
- Header: photo, name, designation, status, contact buttons (call, email, WhatsApp link).
- Tabs: *Overview* (bio, qualifications, skills) · *Courses* (cards, with an option to unassign) · *Batches* (timing, students, attendance average) · *Students* (learners in their batches, with progress and attendance) · *Reviews to do* (pending practicals in their courses).
- Delete asks who takes over their courses and batches.

### 4.2 Courses list faculty, with multi-select (point 2)

- Course form step 2 gets a **"Faculty" multi-select**: a searchable checkbox list with avatars, filtered to faculty in the course's category first ("Show all" reveals the rest). At least one is required before publishing.
- The Course Studio course list shows avatar stacks with names on hover. Add a filter: courses by faculty.
- Batch form: a faculty multi-select limited to the batch's course faculty.
- Student side: the course detail and Explore preview show a **"Your trainers"** row (photo, name, designation). The public course page shows the same.

### 4.3 Industry-level course, module and lesson forms (point 3)

Replace the single long dialogs with a **wide side sheet with steps** and a **live preview card** on the right. Keep `Input`/`Select` and the current visual style.

**Course form steps**
1. *Basics:* title (with character count), subtitle, a URL slug that is generated and editable, language, and "who it's for" (tags).
2. *Category, level & faculty:* category (+ Manage), level (+ Manage, §4.7), faculty multi-select (§4.2), tags.
3. *Format & schedule:* format (offline / live / recorded), with fields that change by format:
   - Offline: batches, centre, seats.
   - Live: meeting link, class timing.
   - Recorded: access period.
   - Also: duration days, a duration label, progression (sequential / flexible).
4. *Pricing:* MRP, offer price, auto % off, and a GST-inclusive note. Errors if offer > MRP. Coupon eligibility toggle.
5. *Delivery split:* theory / practical / live (§4.8).
6. *Media:* 16:9 thumbnail (§4.9) and badge label.
7. *Outcomes & certificate:* highlights (repeater instead of a comma list), prerequisites, and a certificate on/off toggle with its conditions.
8. *Publish:* a checklist before publishing: has a thumbnail, ≥ 1 module, ≥ 1 lesson, ≥ 1 faculty, a price. Save as draft any time.

**Module form**
- "Start day" and "End day" numbers instead of the free-text "Days 1 – 7". The label is generated, and overlap with other modules is checked.
- Unlock rule shows only the fields that rule needs (pass % only for quiz-gated). "Import days from official syllabus" button fills title, days and description from `curriculum.ts`.
- Reorder modules (up/down) and duplicate a module.

**Lesson form:** see the findings in §6. The new form has:
- Basics (module, title, day picked within the module's range, type, minutes, free preview).
- **Steps builder:** toggle video / PDF / notes / practical / pre-quiz and reorder them. This sets `stepOrder`; today it is fixed.
- Each step shows only its own fields. Video: URL with an embed preview and a 16:9 thumbnail. PDF: file plus a real title, not the hard-coded "Attached_Resource.pdf".
- **Resources repeater:** any number of resources with label, URL and type (pdf / template / sheet / link). Today only one image is allowed.
- Pre-quiz with 2–5 options (today it is fixed at 3).
- Draft / published per lesson. "Save & add next day" pre-fills the next day number.
- Lessons list: reorder, duplicate, and move to another module.

### 4.4 Student 360 (point 5)

`/admin/students/[id]` becomes tabbed. Tabs are kept in the URL (`?tab=`), like the student pages.

- **Header:** photo, name, roll no, status, phone/WhatsApp/email buttons, and **flags** (attendance < 75%, fee overdue, inactive 7+ days, practical needs changes).
- **Overview:** KPI cards (courses, average progress, attendance, paid/due, certificates, quiz average), a progress-per-course bar list, and recent activity.
- **Courses & Batches:** one card per enrolment with course, format, batch name and timing, faculty, enrolled date, progress, next lesson, module locks (the existing override controls move here), and a quick link to the course in Studio.
- **Attendance:** course switcher (attendance courses only), present/late/absent counts, a monthly calendar grid, a manual or auto-live source badge, and CSV.
- **Fees:** the same per-course ledger as the student Fees page, plus "Collect at centre" (opens the admin fees dialog pre-filled) and the payment history table with receipts.
- **Certificates:** per-course status, conditions, issue / view / print (logic already built).
- **Quizzes & Practicals:** quiz attempts with best score, practical submissions with review actions inline, and assessment results.
- **Activity:** joined date, payments, certificates, lesson completions and support tickets in time order. Admin notes (free text) are new.

### 4.5 Create student profile: no fees, profile photo (point 6)

- Remove "Total fee", "Paid now" and "Mode" from **Add student**. Admission creates the enrolment with `netFee` = course offer price and ₹0 paid. The fee is collected afterwards from Fees ("Collect at centre"), so fees are entered in one place only.
- Add a **profile photo** (`MediaUploader`, square, 400×400 hint), with an initials avatar as the fallback. The photo shows in the student list, the 360 header, the student portal header/profile and the certificate.
- After saving, a success panel offers "Collect first payment now" (opens the Fees dialog for this student and course) and "Open student profile".
- Split the form into steps: *Personal* (photo, name, phone, email, DOB, gender, city, address) → *Education & goal* → *Guardian* → *Course & batch* (batch defaults from the course; already done).

### 4.6 Pending dues: extras (point 8)

Already built: course-wise table, search, filters, sort, CSV and Collect. Still to add:
- **Aging** column and filter: 0–30 / 31–60 / 60+ days since enrolment or last payment.
- **Remind** button: opens a WhatsApp link with a prefilled message (course, due, pay link), and logs "reminded on" on the row.
- Bulk select + "Export selected" / "Remind selected".
- Batch filter.

### 4.7 Level management and more create-form fields (point 9)

- **Levels** become admin-managed, like categories: a "Levels" dialog with add/rename/reorder/delete-with-reassign. Explore, My Courses and the public catalogue read levels from data, not a fixed list.
- Extra course fields (listed in §4.3): language, prerequisites, target audience, max seats, certificate toggle, slug.
- The category dialog gets an icon preview and a description shown on Explore (already in data).

### 4.8 Theory / practical / live split (point 11)

- Three linked sliders that always add up to 100%. Moving one rebalances the others, and an error shows if a manual total ≠ 100.
- **Live % only applies to formats with live delivery.** For recorded courses the live slider is hidden and set to 0, with "Q&A sessions" as an optional label.
- **"Calculate from syllabus"** button: uses theory/practical day counts from `curriculum.ts` (e.g. Course 03: 24 theory, 58 practical, 8 support).
- **"Show split on course page"** toggle (`showSplitOnPage`). The split bar shows on Explore, the public page and the student overview only when this is on and the course is published. A small "Shown publicly / Hidden" badge sits next to the sliders.

### 4.9 Course thumbnails: YouTube size (point 12)

- All course images use `aspect-video` (16:9): admin course list, student course cards, Explore, the public catalogue, the course hero and lesson video posters. Today heights are fixed (`h-24`/`h-28`/`h-36`), which crops differently on each page.
- Upload hint: "1280 × 720 px (16:9), JPG/PNG/WebP, under 2 MB". After upload, read the image size and warn if it isn't about 16:9.
- Placeholder when there is no image: the course gradient with the title text, so cards never look empty.
- Update the demo thumbnails in `public/thumbnails/` to 16:9 SVGs.

---

## 5. Faculty view

The research shows institutes split the admin and teacher roles. Frontend-only plan:
- An **"Viewing as" picker** in the admin sidebar, like the student demo picker: *FETA Admin* or any faculty member.
- **Faculty sees:** Dashboard (their batches today, attendance to mark, practicals to review, upcoming assessments and guest lectures), Batches (theirs only), Students (in their batches), Attendance, Assessments, and Courses (read-only content; can edit lessons only if allowed).
- **Faculty does not see:** Fees, Website, Faculty, Categories/Levels, or course deletion.
- Actions record `markedBy` / `reviewedBy` as the faculty id, so Student 360 → Activity shows who did what.

---

## 6. Create-lesson analysis

Findings from reading `src/app/admin/courses/page.tsx` (lesson dialog and `handleSaveLesson`):

| # | Finding | Effect | Fix (in §4.3) |
|---|---|---|---|
| L1 | Every PDF is saved with the title `"Attached_Resource.pdf"` | Students see the same meaningless name for every PDF | PDF title field |
| L2 | Only one extra resource (a single image) is allowed | Templates, sheets and links from the FETA PDFs can't be attached | Resources repeater with type |
| L3 | Pre-quiz has exactly 3 option boxes | No 2-option (true/false) or 4-option questions | 2–5 options with add/remove |
| L4 | The form can't set `stepOrder` | Every lesson uses the fixed order pre-quiz → video → PDF → notes → practical; faculty can't, for example, put the practical before the notes | Steps builder |
| L5 | The video URL defaults to a sample YouTube link | New offline lessons get a random sample video step unless admin clears it | Empty by default; video step off for offline |
| L6 | The day number isn't checked against the module's day range or other lessons | Duplicate or out-of-range days break "Today in class" and the day plan | Day picker limited to the module range; duplicate warning |
| L7 | No draft state | A half-written lesson is live for students immediately | `status: draft/published` |
| L8 | No reorder, duplicate or move between modules | Fixing order means deleting and recreating | List actions |
| L9 | The lesson thumbnail has no size guidance | Posters crop badly | 16:9 hint and check (§4.9) |
| L10 | All fields sit in one long dialog | Hard to use on laptops; errors are easy to miss | Stepped side sheet with live preview |

---

## 7. Routes & files

| Route / file | Change |
|---|---|
| `/admin/faculty`, `/admin/faculty/[id]` | **New** |
| `src/data/faculty.ts`, `src/data/levels.ts` | **New** dummy data |
| `src/components/admin/FacultyForm.tsx`, `FacultyPicker.tsx`, `LevelManager.tsx`, `SplitSliders.tsx`, `ThumbnailField.tsx` | **New** shared admin pieces |
| `src/components/admin/CourseForm.tsx`, `ModuleForm.tsx`, `LessonForm.tsx` | **New**: the forms move out of the 1,600-line `admin/courses/page.tsx` |
| `/admin/courses` | Uses the new forms; faculty avatars and filter |
| `/admin/students` | Add-student steps with photo and no fees; photo column; risk flags column |
| `/admin/students/[id]` | Tabbed Student 360 |
| `/admin/fees` | Aging, reminders, bulk, batch filter |
| `/admin/batches` | Faculty per batch |
| `AppShell` | Faculty menu item; "Viewing as" picker; menu filtered for faculty |
| Student pages | "Your trainers" row; 16:9 images; levels and split from data |

---

## 8. Build order

| Phase | Work | Estimate |
|---|---|---|
| A | Data: faculty, levels, new course/batch/student/lesson fields, context actions, dummy data | 1 day |
| B | Faculty list, form and profile pages (point 1) | 1.5 days |
| C | Faculty picker on courses and batches; "Your trainers" on student pages (point 2) | 0.5 day |
| D | Course, module and lesson forms, split sliders, thumbnails, levels (points 3, 9, 11, 12, 13) | 3 days |
| E | Add student: steps, photo, no fees (point 6) | 0.5 day |
| F | Student 360 tabs and risk flags (point 5) | 1.5 days |
| G | Dues extras: aging, reminders, bulk (point 8) | 0.5 day |
| H | Faculty view with "Viewing as" (§5) | 1 day |
| | **Total** | **≈ 9–10 working days** |

Each phase ships on its own once A is done. After each phase: `tsc`, `eslint` and `next build`.

---

## 9. Decisions needed

The plan assumes the first option for each:
1. **Faculty view:** include the "Viewing as faculty" switch now (§5), or only build the Faculty directory for now?
2. **Who can edit lessons:** only FETA Admin, or faculty too for their own courses?
3. **Add student without fees:** create the enrolment at the full offer price with ₹0 paid (fee collected later), or let admin pick a discounted fee during admission?
4. **Levels:** keep the 3 levels (Beginner, Intermediate, Advanced) as the starting list, with admin able to add more?
5. **Faculty salary / hours:** out of scope for now (frontend demo), or add a simple "hours this month" field?

---

## 10. Test checklist

- F1 Add a faculty member with a photo and 2 categories. They appear in the list, the category filter works, and the profile page shows the details.
- F2 Assign 2 faculty to a course. Avatars show in Studio, and the student course page shows "Your trainers".
- F3 Delete a faculty member who teaches a course. The dialog asks for a replacement, and the course keeps a faculty.
- C1 Create a recorded course: the live slider is hidden, the split adds up to 100, and publishing is blocked until the checklist passes.
- C2 Module days overlap → error. "Import from syllabus" fills the modules.
- C3 New lesson: the day is limited to the module range, a PDF title is saved, 3 resources are added, and a draft lesson is hidden from students.
- C4 Turn off "Show split on course page": the split bar disappears on Explore and the public page.
- C5 Upload a 4:3 thumbnail → warning. All cards render 16:9.
- S1 Add a student: there are no fee fields, the photo shows in the list and 360, the Fees "Dues" table lists the full course fee, and "Collect first payment" opens pre-filled.
- S2 Student 360: every tab loads; flags show for low attendance and overdue fees; certificate issuing works per course.
- D1 Dues aging filter "60+" lists only old dues. "Remind" opens WhatsApp with the course and amount.
- V1 Switch "Viewing as" to a faculty member: Fees and Website disappear, only their batches show, and attendance they mark records their id.
- N1 Scroll the mouse over any amount box: the value does not change (already fixed).
