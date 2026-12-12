# FETA LMS — Fakhri eCommerce Training Academy

A modern, lightweight **Learning Management System** built for **FETA (Fakhri eCommerce Training Academy)** — an initiative by **Fakhri IT Services**.

Built around FETA's three classroom programs — **Amazon Business Launchpad (30 days)**, **Amazon Professional (60 days)** and **Digital Commerce & Business Entrepreneurship Expert (90 days)** — the application runs 100% on the frontend right now using a centralized MongoDB-structured `src/data/` layer with `localStorage` persistence.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript)
- **Styling & UI:** Tailwind CSS v4 + Radix UI (`shadcn/ui` primitives) + `next-themes` (Light/Dark Mode)
- **Animations & 3D:** Framer Motion, `canvas-confetti`, Three.js (`Hero3DCanvas` on the login page, lazy-loaded via `next/dynamic`)
- **Analytics & UX:** Recharts, `lucide-react`, `sonner` toasts, `cmdk` (`⌘K` quick search), `vaul` mobile drawers

---

## Key Features

### 1. Public Portal (`/`, `/courses`, `/register`, `/login`)
- **Animated Landing Page (`/`):** Theory/practical methodology showcase, reels, program roadmap, and instant Admin/Student portal access.
- **Multi-Course Catalog (`/courses`, `/courses/[id]`):** Filterable catalog of **Offline** and **Online** courses, syllabus accordion, free preview video, coupon checkout (`FETA20` / `FAKHRI10`), and instant unlock celebration.
- **Detailed Student Registration (`/register`):**
  - **Offline Classroom Programs:** Supports **`₹0` registration fee (Pay Course Fee Later when batch starts)** or optional seat booking/installment + Free Bag Pack benefit.
  - **Online Self-Paced Courses:** Full course fee upfront with instant course unlock.

### 2. Admin Workspace (`/admin/*`)
- **Dashboard (`/admin`):** Animated KPIs, Fee Collection `BarChart`, Daily Attendance Trend `AreaChart`, Pending Dues tracker, Practical Submission approvals, and Batch Notice / Live Class link publisher.
- **Batches & Batch Content Manager (`/admin/batches`, `/admin/batches/[id]`):** Create/edit/delete batches, assign courses to batches, add lessons, transfer students between batches, and post batch-specific notices.
- **Students Directory & 360° Profile (`/admin/students`, `/admin/students/[id]`):** Search/filter, register students, edit profiles, view Fee Ledger & Attendance Log, force lock/unlock modules per student, preview/print Certificates, and **Export CSV**.
- **Daily Attendance (`/admin/attendance`):** Animated `Present / Late / Absent` segmented toggles, *"Mark All Present"*, and **Export CSV**.
- **Fees & Receipts (`/admin/fees`):** Collected vs Pending Dues KPIs, Pending Dues tab with one-click *"Collect"*, printable official FETA receipts, and **Export CSV**.
- **Course & Curriculum Studio (`/admin/courses`):**
  - 2-column studio with `All | Offline | Online` filtering.
  - Full **Create / Edit / Delete** CRUD for Courses, Modules, Lessons, and MCQ Quizzes.
  - **Reusable Media Uploader & Rich Text Editor:** Upload or paste URLs for Course/Lesson/Reel Thumbnails, Videos (`mp4`/`webm`/YouTube/Drive), PDFs, and Content Diagrams (via `src/lib/uploadAdapter.ts`, ready for Vercel Blob), plus native React `RichTextEditor` for lesson notes.
  - **Progression Mode Toggle:** `Sequential (Step-by-Step)` vs `Flexible (Free Navigation)`.
- **Website Content CMS (`/admin/website`):**
  - 4-Tab CMS with **Tabular CRUD**, **Read/Preview Dialogs**, and **`ConfirmDialog` Deletes** for **Reels & Shorts**, **Hero & Academy Info**, **FAQs**, and **Program Roadmap**.

### 3. Student Portal (`/student/*`)
- **Dashboard (`/student`):** Program progress bar, attendance %, fee balance, batch notices & live class links, and Printable Certificate preview.
- **Module Roadmap (`/student/courses`):** Locked vs Unlocked module cards with animated padlock shake and clear unlock rules.
- **Dynamic Sub-Sidebar Lesson Viewer (`/student/learn/[courseId]`):**
  - Nested `Module → Lesson → Dynamic Resource Sub-Sidebar` rendering only the resources Admin added (`Pre-Quiz`, `Video`, `PDF`, `Reading & Resources`, `Practical Task`).
  - Strict step-by-step locking when **Sequential Mode** is enabled, rich markdown notes renderer, official syllabus PDFs (`public/syllabus/`), and practical project submission.
- **Timed Quiz Arena (`/student/quiz/[moduleId]`):** Live countdown timer, question-by-question answer review with explanations, and **Confetti + Next Module Unlocked!** celebration.
- **Attendance & Fees (`/student/attendance`, `/student/fees`):** Attendance log, **"Pay Course Fee Now"** for pay-later students, and printable receipts.

---

## Route Map

| Route | Purpose |
| :--- | :--- |
| `/` | Landing page |
| `/courses`, `/courses/[id]` | Public course catalog, syllabus & checkout |
| `/register` | Student registration (offline ₹0 reserve seat / online full fee) |
| `/login` | Portal sign-in (Student & Admin) |
| `/admin` | Admin dashboard (trainers see their own version via "Viewing as") |
| `/admin/batches`, `/admin/batches/[id]` | Batches & batch workspace (students, attendance, holidays, notices) |
| `/admin/students`, `/admin/students/[id]` | Student directory & Student 360 |
| `/admin/attendance` | Daily attendance register; schedule live classes for live batches |
| `/admin/fees` | Payments, pending dues & reminders |
| `/admin/courses` | Course, module, lesson & quiz studio, day-by-day syllabus editor (categories & levels) |
| `/admin/faculty`, `/admin/faculty/[id]` | Trainers: profiles, courses, batches, workload |
| `/admin/assessments` | Create practical assessments and grade them with a rubric |
| `/admin/guest-lectures` | Guest lectures & support tickets |
| `/admin/website` | Website CMS (reels, hero, FAQs, roadmap per course) and academy details & rules |
| `/student` | Student home (today's plan, live class, notices) |
| `/student/courses`, `/student/courses/[courseId]` | My courses & course detail |
| `/student/explore`, `/student/explore/[courseId]` | Course catalog & preview |
| `/student/learn/[courseId]` | Lesson player |
| `/student/quiz/[moduleId]` | Timed module quiz |
| `/student/library` | Bookmarks, notes & files |
| `/student/progress`, `/student/certificates` | Progress & certificates |
| `/student/attendance`, `/student/fees` | Attendance log & fee payments |
| `/student/profile`, `/student/support` | Profile & doubt/support tickets |

---

## Demo Data

- All data lives in `src/data/` and is dated around **December 2026** (batches started Nov 18 – Dec 8, 2026).
- Classroom attendance is written as a roster in `src/data/attendance.ts`; day numbers and topics are worked out from the batch calendar and curriculum, so they always match the admin Attendance page.
- The browser keeps your changes in `localStorage`. When anything in `src/data/` changes, the saved state is replaced with the new seed automatically. The **Reset** button in the admin sidebar does the same by hand.

---

## Project Structure & Future Backend Migration

```text
src/
├── app/                # Next.js App Router pages (Public, Admin, Student)
├── components/
│   ├── layout/         # AppShell (sidebar, ⌘K search, role switcher), PublicNavbar
│   ├── shared/         # VideoPlayer, PdfViewer, RichNotesRenderer, ConfirmDialog, CelebrationModal, etc.
│   └── ui/             # Radix + Tailwind UI primitives
├── context/            # LMSContext.tsx (centralized state + localStorage persistence)
├── data/               # MongoDB-style collections (types.ts, courses.ts, modules.ts, lessons.ts, etc.)
└── lib/                # Utilities (video URL parser, getLessonSteps, CSV export, INR formatter)
```

### Migrating to MongoDB Atlas Later
All interfaces in `src/data/types.ts` already mirror MongoDB document shapes (`_id`, `createdAt`, ObjectId-style references). To connect a real backend:
1. Create Mongoose models matching `src/data/types.ts`.
2. Add Next.js Route Handlers under `src/app/api/*`.
3. Swap `LMSContext.tsx` `localStorage` mutations with `fetch("/api/...")` calls.

---

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts
- `npm run dev` — Start local development server
- `npm run build` — Build production bundle
- `npm run lint` — Run ESLint
# feta
