# 05 · GraphQL API (read-heavy screens)

One endpoint: `POST /api/graphql` (and `GET` for persisted queries). **Queries only, no mutations.** All writes go through REST ([04-rest-api](04-rest-api.md)). See [02-architecture §3](02-architecture.md#3-when-rest-when-graphql) for why.

## 0. As built (M4, 2026-12-23)

Behind `NEXT_PUBLIC_API_GRAPHQL` (needs the auth, catalogue, payments and learning flags). Off → 503.

| Piece | File |
|-------|------|
| Route (`GET`, `POST`, `maxDuration` 10) | [route.ts](../../src/app/api/graphql/route.ts) → [endpoint.ts](../../src/server/graphql/endpoint.ts): inside `handler()` (access `signed_in`, origin check on POST, rate limit `graphql` 120 / min per user), 16 KB body cap, `cache-control: private, no-store` |
| Yoga server and limits | [yoga.ts](../../src/server/graphql/yoga.ts): persisted operations, depth 6, aliases 10, tokens 1,000, cost 1,000, batching off, masked errors (`GraphQLError` messages we raise pass; anything else → generic message + `ref`, logged as `graphql_failed`) |
| Schema | [schema.ts](../../src/server/graphql/schema.ts) (Pothos + scope-auth + dataloader); printed to [schema.graphql](schema.graphql) by `npm run graphql:schema` |
| Reads | [student-reads.ts](../../src/server/services/student-reads.ts): `me`, `myCourse`, `myFees`, from the same rules (`learningRules.ts`) and sums (`feeState`) as REST |
| Queries the app sends | [documents.ts](../../src/lib/graphql/documents.ts): text + sha256 |
| Browser | [graphql.ts](../../src/services/graphql.ts): `gqlFetch(doc, variables)` sends only the hash; `fetchMe`, `fetchMyCourse`, `fetchMyFees` |
| Screens | `/student/fees` (`myFees`), `/student/progress` (`myCourse`, the student's own numbers) |
| Tests | [graphql.test.ts](../../tests/integration/graphql.test.ts) (15), [graphql-client.test.ts](../../tests/unit/graphql-client.test.ts) (5) |

Changed from the plan below:
- **No GraphQL Code Generator.** Three queries are kept by hand with their sha256 in `documents.ts`. The server checks each hash when it starts, and a unit test fails on a stale one. Bring in codegen when the staff queries arrive.
- **Introspection and GraphiQL only on a developer's machine** (no `VERCEL_ENV`, or `development`). On Preview and Production introspection is refused, field suggestions are hidden, and the depth and cost limits count introspection too. Otherwise any signed-in student could send deep introspection queries to Preview. Read the schema in [schema.graphql](schema.graphql) instead. A test fails when it is out of date.
- **`me` has no `todayPlan`, `nextLiveClass`, `notices` or `unreadNotifications` yet.** They need live classes, attendance and notices on the server (M5), so the student home page and the bell move to `me` then. Staff queries (`dashboard`, `student`, `batch`, `report`) come with their milestones.
- **Money is `Int` (whole rupees),** as the REST schemas enforce.
- In tests, Vitest is pointed at graphql's CommonJS build ([vitest.config.mts](../../vitest.config.mts)), so our code and Pothos/Yoga share one copy. `maskError` matches errors by name, not `instanceof`, for the same reason.

### M5 addition (2026-12-25)

`batch(id: ID!)` for staff (scope `permission: batches.view`; a signed-in admin still needs the emailed code): the batch, its students with attendance %, its 50 newest live classes, 20 newest notices, and `attendanceGrid(from, to)` (62 days at most). A trainer asking for a batch they don't run gets `not_found`, a student `forbidden`. Persisted as `Batch` in [documents.ts](../../src/lib/graphql/documents.ts); reads in [batch-workspace.ts](../../src/server/services/batch-workspace.ts). Tests in [classroom-routes.test.ts](../../tests/integration/classroom-routes.test.ts). The batch page still renders from the store copy (loaded by `GET /admin/classroom`); the query is ready for when that copy is dropped at cut-over.

### M6 addition (2026-12-25)

`dashboard` (scope `batches.view`): active students and batches, new enquiries and follow-ups due (`enquiries.manage` only), open privacy requests (`privacy.manage` only), pending practicals, open doubts, live classes in the next 24 hours, today's attendance %, and money collected and refunded this month (`fees.view` only; pending and failed online payments don't count). A trainer's counts cover their own batches and students. `student(id: ID!)` (scope `students.view`): Student 360, the student, each course with lessons done, attendance %, fee, paid, due and certificate number (money `null` without `fees.view`), quiz attempts, pending practicals and open doubts; a trainer gets `not_found` for a student outside their batches. Persisted as `Dashboard` and `Student360`; reads in [staff-reads.ts](../../src/server/services/staff-reads.ts); tests in [office-routes.test.ts](../../tests/integration/office-routes.test.ts) and [office.test.ts](../../tests/integration/office.test.ts). The dashboard and student pages still count from the store copy; the queries are ready for cut-over.

### M7 addition (2026-12-25)

`report(name: String!, from: String, to: String)` (scope `reports.view`): the same tables as `GET /reports/:name.csv`, with the same permission rules (a trainer gets their own batches; money reports need `reports.finance`, the enquiry report `enquiries.manage`). Cells come as strings (`rows: [[String!]!]!`) so one type fits every report. Persisted as `Report`; tests in [reports-jobs.test.ts](../../tests/integration/reports-jobs.test.ts).

## 1. Stack

| Piece | Choice |
|-------|--------|
| Server | `graphql-yoga` inside `src/app/api/graphql/route.ts` (exports `GET` and `POST` from `createYoga({ fetchAPI: { Response } })`) |
| Schema | `@pothos/core` code-first, with `@pothos/plugin-scope-auth` (permissions) and `@pothos/plugin-dataloader` |
| Batching | `dataloader`, created per request in the Yoga context |
| Limits | `@graphql-yoga/plugin-persisted-operations` (Production), `@escape.tech/graphql-armor` (max depth 6, max aliases 10, max tokens 1,000, cost limit) |
| Client | No Apollo/Relay. A small `gqlFetch(document, variables)` in `src/services/graphql.ts` that returns `Result<T>`. Typed documents from GraphQL Code Generator (`client` preset, `persistedDocuments: true`), which also writes the persisted-operations manifest. |

Introspection and GraphiQL are on in Development and Preview, off in Production.

## 2. Context

```ts
// built once per request in route.ts (sketch)
type Ctx = {
  user: SessionUser | null;            // from the NextAuth JWT cookie via auth() (no DB hit)
  can: (p: Permission) => boolean;     // src/lib/permissions.ts
  trainerBatchIds: string[] | null;    // for trainer scoping, loaded lazily once
  loaders: Loaders;                    // DataLoaders, fresh for this request
};
```

Every type and field declares who can see it with Pothos scopes (`authScopes: { student: true }`, `{ permission: "fees.view" }`). A student query never takes a student id: it uses `ctx.user.studentId`.

## 3. Schema outline

```graphql
type Query {
  # ---- Student ----
  me: Me!                                   # profile + everything the student panel needs
  myCourse(courseId: ID!): MyCourse         # roadmap: modules, lessons, unlock, quiz/practical state
  myFees: MyFees!                           # per-course summary, payments, refunds

  # ---- Staff ----
  dashboard: Dashboard!                     # admin / front desk / trainer home (fields by permission)
  student(id: ID!): Student360              # students.view (trainer: own batches)
  batch(id: ID!): BatchWorkspace            # batches.view (trainer: own batches)
  report(name: ReportName!, from: Date, to: Date, courseId: ID, batchId: ID): Report   # reports.view
}

type Me {
  student: StudentProfile!
  enrollments: [Enrollment!]!
  todayPlan: [PlanItem!]!                   # computed by src/lib/learningRules.ts on the server
  nextLiveClass: LiveSession
  notices(limit: Int = 5): [Announcement!]!
  feeDue: Int!                              # rupees
  certificates: [CertificateCard!]!
  unreadNotifications: Int!
}

type MyCourse {
  course: CourseSummary!
  progressPercent: Int!
  modules: [ModuleState!]!
}
type ModuleState {
  module: Module!
  access: ModuleAccess!                     # open / locked + reason (moduleAccess rule)
  lessons: [LessonState!]!                  # title, steps done, bookmarked (no lesson body here)
  quiz: QuizState                           # attempts used/left, best, passed (never answers)
  practicals: [PracticalState!]!            # status, due date, late
}

type Dashboard {
  counts: DashboardCounts!                  # from dailyStats + live counts
  feeCollection(months: Int = 6): [MonthAmount!]!     # reports.finance
  attendanceTrend(days: Int = 14): [DayPercent!]!     # attendance.mark or reports.view
  pendingDues(limit: Int = 10): [DueRow!]!            # fees.view
  reviewQueue(limit: Int = 10): [SubmissionRow!]!     # practicals.review
  waitingForBatch: [WaitingRow!]!                     # students.edit
  enquiriesDue: Int!                                  # enquiries.manage
  todaysClasses: [LiveSession!]!
}

type Student360 {
  profile: StudentProfile!
  documents: [StudentDocument!]!            # signed URLs only when asked, 10 min
  enrollments: [Enrollment!]!
  fees: [FeeSummary!]!                      # fees.view
  attendance(from: Date, to: Date): AttendanceSummary!
  quizAttempts: [QuizAttempt!]!
  submissions: [Submission!]!
  certificates: [Certificate!]!
  activity(limit: Int = 20): [ActivityEntry!]!        # activity.view
}

type BatchWorkspace {
  batch: Batch!
  students: [BatchStudent!]!
  attendanceGrid(from: Date!, to: Date!): [AttendanceCell!]!
  liveSessions: [LiveSession!]!
  notices: [Announcement!]!
}
```

## 4. Making it fast

| Technique | Detail |
|-----------|--------|
| DataLoader for every lookup by id | `courseById`, `moduleById`, `lessonsByModule`, `studentById`, `enrollmentsByStudent`, `progressByStudentCourse`, `attemptsByStudentQuiz`… One `find({ _id: { $in: ids } })` per type per request, never N+1. |
| Projections from the selection set | Repos accept a field list; resolvers pass only the fields asked for (e.g. no lesson `body` on roadmap). |
| Pre-computed numbers | `Dashboard.counts`, `feeCollection` and `attendanceTrend` read `dailyStats` (filled by a nightly cron plus a small "today" query), not full scans. |
| Aggregations for reports | One `$group` pipeline per report on indexed fields, with `$match` first. Large reports stream as CSV from REST instead. |
| Small, shared reference data | Categories, levels and course summaries come from `use cache` helpers tagged `catalogue`, shared across requests in the same instance. |
| Persisted operations | The browser sends `{ "documentId": "sha256…" }`, not the query text. Smaller requests, no parsing of unknown queries, and arbitrary expensive queries are impossible in Production. |
| Response size | Lists have a `limit` argument with a hard maximum (50). |
| Timing | A Yoga plugin adds `Server-Timing` per resolver group in Preview so slow fields show up in DevTools. |

## 5. Security rules

- Production accepts persisted operations only (`GRAPHQL_PERSISTED_ONLY=true`).
- Depth, alias, token and cost limits from graphql-armor apply to every request.
- Errors are masked (Yoga default): the client sees `code` + safe message; stack traces go to logs.
- Field-level scopes mean a front-desk user asking for `Dashboard.feeCollection` without `reports.finance` gets `null` for that field and an error entry, not the data.
- No mutations, so there is no CSRF surface on this endpoint. It still requires the session cookie (`SameSite=Lax`).
- Batched requests (an array of operations in one POST) are turned off; field suggestions ("did you mean…") are off in Production.
- Rate limit: 120 operations a minute per user, counted in `rateLimits`.
- `student(id)` and `batch(id)` return `null` with a `forbidden` error, not data, when a trainer asks for a student or batch outside their batches; the security tests in [11 §3](11-vapt.md#3-layer-1-security-tests-in-the-codebase-every-push) cover it.

## 6. Which screens use which query

| Screen | Query | Replaces today's |
|--------|-------|------------------|
| `/student` (Home, TodayPlan, LiveClassCard, NotificationBell count) | `me` | many `useLMS()` lookups |
| `/student/courses/[courseId]`, `/student/progress` | `myCourse` | `getQuizAccess`, `isModuleUnlockedForStudent`, progress lookups |
| `/student/fees` | `myFees` | `getCourseFeeSummary`, `getStudentRefunds` |
| `/admin` (all roles) | `dashboard` | dashboard selectors |
| `/admin/students/[id]` | `student` | Student 360 lookups |
| `/admin/batches/[id]` | `batch` | batch workspace lookups |
| `/admin/reports` | `report` (CSV via REST) | in-memory report code |

Simple lists (courses, payments, students, enquiries, activity) stay on paged REST: they are one collection each and cache better as plain GETs.
