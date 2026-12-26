import "server-only";
import SchemaBuilder from "@pothos/core";
import DataloaderPlugin from "@pothos/plugin-dataloader";
import ScopeAuthPlugin from "@pothos/plugin-scope-auth";
import { GraphQLError } from "graphql";
import type { Certificate, FeePayment, Refund } from "@/data/types";
import type { ModuleAccess } from "@/lib/learningRules";
import type { SessionUser } from "../auth/session";
import { can, type Permission } from "@/lib/permissions";
import { batchAttendance, batchWorkspace, type BatchWorkspace } from "../services/batch-workspace";
import { dashboard, student360, type Dashboard, type Student360 } from "../services/staff-reads";
import { report, reportInput, type Report } from "../services/reports";
import { HttpError } from "../http/errors";
import {
  coursesById,
  me,
  myCourse,
  myFees,
  type CourseFee,
  type LessonState,
  type Me,
  type ModuleState,
  type MyCourse,
  type MyEnrolment,
  type MyFees,
  type PracticalState,
  type QuizState,
} from "../services/student-reads";

/**
 * The GraphQL schema (05-graphql-api.md §3): queries only, student fields for now (M4). Staff queries
 * (`dashboard`, `student`, `batch`, `report`) come with their milestones.
 *
 * Every field on Query names its scope. A student field takes the student from the session, never an id.
 * Course summaries go through one DataLoader per request, so a list of courses is one database query.
 */

export interface GraphqlContext {
  user: SessionUser | null;
}

const builder = new SchemaBuilder<{
  Context: GraphqlContext;
  AuthScopes: { student: boolean; permission: Permission };
  DefaultFieldNullability: false;
}>({
  plugins: [ScopeAuthPlugin, DataloaderPlugin],
  defaultFieldNullability: false,
  scopeAuth: {
    authScopes: (ctx) => ({
      student: Boolean(ctx.user?.studentId),
      // Admins only after the emailed code (the route refuses them before it, too).
      permission: (p: Permission) => Boolean(ctx.user && !ctx.user.secondStepPending && can(ctx.user.role, p)),
    }),
    unauthorizedError: () => new GraphQLError("Your role can't see this.", { extensions: { code: "forbidden" } }),
  },
});

/** A service's HttpError becomes a GraphQL error the client may see; anything else is masked by Yoga. */
async function safely<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) throw new GraphQLError(e.message, { extensions: { code: e.code } });
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------------------------------------

const CourseSummaryRef = builder.loadableObject("CourseSummary", {
  load: async (ids: string[]) => (await coursesById(ids)).map((c) => c ?? new Error("This course is not available.")),
  fields: (t) => ({
    _id: t.exposeID("_id"),
    title: t.exposeString("title"),
    slug: t.exposeString("slug"),
    format: t.exposeString("format"),
    thumbnailUrl: t.exposeString("thumbnailUrl", { nullable: true }),
    thumbnailGradient: t.exposeString("thumbnailGradient", { nullable: true }),
  }),
});

// ---------------------------------------------------------------------------------------------------------
// myFees
// ---------------------------------------------------------------------------------------------------------

const CourseFeeRef = builder.objectRef<CourseFee>("CourseFee").implement({
  fields: (t) => ({
    courseId: t.exposeID("courseId"),
    enrollmentId: t.exposeID("enrollmentId", { nullable: true }),
    course: t.field({ type: CourseSummaryRef, nullable: true, resolve: (f) => f.courseId }),
    netFee: t.exposeInt("netFee"),
    paid: t.exposeInt("paid"),
    due: t.exposeInt("due"),
    status: t.exposeString("status"),
  }),
});

const PaymentRef = builder.objectRef<FeePayment & { refunded: number }>("Payment").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    receiptNo: t.exposeString("receiptNo"),
    studentId: t.exposeID("studentId"),
    courseId: t.exposeID("courseId", { nullable: true }),
    enrollmentId: t.exposeID("enrollmentId", { nullable: true }),
    category: t.exposeString("category", { nullable: true }),
    channel: t.exposeString("channel", { nullable: true }),
    status: t.exposeString("status", { nullable: true }),
    amount: t.exposeInt("amount"),
    mode: t.exposeString("mode"),
    referenceId: t.string({ resolve: (p) => p.referenceId ?? "" }),
    note: t.string({ resolve: (p) => p.note ?? "" }),
    paidAt: t.exposeString("paidAt"),
    createdAt: t.exposeString("createdAt"),
    refunded: t.exposeInt("refunded"),
  }),
});

const RefundRef = builder.objectRef<Omit<Refund, "by">>("Refund").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    refundNo: t.exposeString("refundNo"),
    paymentId: t.exposeID("paymentId"),
    studentId: t.exposeID("studentId"),
    courseId: t.exposeID("courseId", { nullable: true }),
    amount: t.exposeInt("amount"),
    mode: t.exposeString("mode"),
    reason: t.string({ resolve: (r) => r.reason ?? "" }),
    referenceId: t.string({ resolve: (r) => r.referenceId ?? "" }),
    refundedAt: t.exposeString("refundedAt"),
    createdAt: t.exposeString("createdAt"),
  }),
});

const MyFeesRef = builder.objectRef<MyFees>("MyFees").implement({
  fields: (t) => ({
    totalCourseFee: t.exposeInt("totalCourseFee"),
    paid: t.exposeInt("paid"),
    due: t.exposeInt("due"),
    courses: t.field({ type: [CourseFeeRef], resolve: (f) => f.courses }),
    payments: t.field({ type: [PaymentRef], resolve: (f) => f.payments }),
    refunds: t.field({ type: [RefundRef], resolve: (f) => f.refunds }),
  }),
});

// ---------------------------------------------------------------------------------------------------------
// myCourse
// ---------------------------------------------------------------------------------------------------------

const ModuleRef = builder.objectRef<ModuleState["module"]>("Module").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    title: t.exposeString("title"),
    order: t.exposeInt("order"),
    dayRange: t.string({ resolve: (m) => m.dayRange ?? "" }),
    unlockRule: t.exposeString("unlockRule"),
  }),
});

const ModuleAccessRef = builder.objectRef<ModuleAccess>("ModuleAccess").implement({
  fields: (t) => ({ unlocked: t.exposeBoolean("unlocked"), reason: t.exposeString("reason") }),
});

const LessonStateRef = builder.objectRef<LessonState>("LessonState").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    title: t.exposeString("title"),
    order: t.exposeInt("order"),
    dayNumber: t.exposeInt("dayNumber"),
    completed: t.exposeBoolean("completed"),
    bookmarked: t.exposeBoolean("bookmarked"),
    hasPractical: t.exposeBoolean("hasPractical"),
  }),
});

const QuizStateRef = builder.objectRef<QuizState>("QuizState").implement({
  fields: (t) => ({
    questionCount: t.exposeInt("questionCount"),
    passingScore: t.exposeInt("passingScore"),
    timeLimitMinutes: t.exposeInt("timeLimitMinutes"),
    /** 0 = unlimited. */
    maxAttempts: t.exposeInt("maxAttempts"),
    allowed: t.exposeBoolean("allowed"),
    reason: t.exposeString("reason"),
    blockedBy: t.exposeString("blockedBy", { nullable: true }),
    passed: t.exposeBoolean("passed"),
    attemptsUsed: t.exposeInt("attemptsUsed"),
    attemptsLeft: t.exposeInt("attemptsLeft", { nullable: true }),
    best: t.exposeInt("best", { nullable: true }),
  }),
});

const PracticalStateRef = builder.objectRef<PracticalState>("PracticalState").implement({
  fields: (t) => ({
    lessonId: t.exposeID("lessonId"),
    status: t.exposeString("status"),
    dueDate: t.exposeString("dueDate", { nullable: true }),
    late: t.exposeBoolean("late"),
  }),
});

const ModuleStateRef = builder.objectRef<ModuleState>("ModuleState").implement({
  fields: (t) => ({
    module: t.field({ type: ModuleRef, resolve: (m) => m.module }),
    access: t.field({ type: ModuleAccessRef, resolve: (m) => m.access }),
    lessons: t.field({ type: [LessonStateRef], resolve: (m) => m.lessons }),
    quiz: t.field({ type: QuizStateRef, nullable: true, resolve: (m) => m.quiz }),
    practicals: t.field({ type: [PracticalStateRef], resolve: (m) => m.practicals }),
  }),
});

const MyCourseRef = builder.objectRef<MyCourse>("MyCourse").implement({
  fields: (t) => ({
    courseId: t.exposeID("courseId"),
    course: t.field({ type: CourseSummaryRef, nullable: true, resolve: (c) => c.courseId }),
    completedLessons: t.exposeInt("completedLessons"),
    totalLessons: t.exposeInt("totalLessons"),
    progressPercent: t.exposeInt("progressPercent"),
    modules: t.field({ type: [ModuleStateRef], resolve: (c) => c.modules }),
  }),
});

// ---------------------------------------------------------------------------------------------------------
// me
// ---------------------------------------------------------------------------------------------------------

const StudentProfileRef = builder.objectRef<Me["student"]>("StudentProfile").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    name: t.exposeString("name"),
    rollNo: t.exposeString("rollNo"),
    email: t.string({ resolve: (s) => s.email ?? "" }),
    phone: t.string({ resolve: (s) => s.phone ?? "" }),
    city: t.string({ resolve: (s) => s.city ?? "" }),
    photoUrl: t.exposeString("photoUrl", { nullable: true }),
    status: t.exposeString("status"),
    joinedAt: t.exposeString("joinedAt"),
  }),
});

const EnrolmentRef = builder.objectRef<MyEnrolment>("MyEnrolment").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    courseId: t.exposeID("courseId"),
    course: t.field({ type: CourseSummaryRef, nullable: true, resolve: (e) => e.courseId }),
    batchId: t.exposeID("batchId", { nullable: true }),
    enrolledAt: t.exposeString("enrolledAt", { nullable: true }),
    completedLessons: t.exposeInt("completedLessons"),
    totalLessons: t.exposeInt("totalLessons"),
    progressPercent: t.exposeInt("progressPercent"),
  }),
});

const CertificateRef = builder.objectRef<Certificate>("CertificateCard").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    certificateNo: t.exposeString("certificateNo"),
    courseId: t.exposeID("courseId"),
    issuedAt: t.exposeString("issuedAt"),
    verifyCode: t.exposeString("verifyCode"),
    grade: t.exposeString("grade", { nullable: true }),
  }),
});

const MeRef = builder.objectRef<Me>("Me").implement({
  fields: (t) => ({
    student: t.field({ type: StudentProfileRef, resolve: (m) => m.student }),
    enrollments: t.field({ type: [EnrolmentRef], resolve: (m) => m.enrollments }),
    feePaid: t.exposeInt("feePaid"),
    feeDue: t.exposeInt("feeDue"),
    certificates: t.field({ type: [CertificateRef], resolve: (m) => m.certificates }),
  }),
});

// ---------------------------------------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------
// batch (staff; a trainer only their own batches)
// ---------------------------------------------------------------------------------------------------------

const BatchInfoRef = builder.objectRef<BatchWorkspace["batch"]>("BatchInfo").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    name: t.exposeString("name"),
    code: t.exposeString("code"),
    startDate: t.exposeString("startDate"),
    endDate: t.string({ resolve: (b) => b.endDate ?? "" }),
    timing: t.string({ resolve: (b) => b.timing ?? "" }),
    capacity: t.exposeInt("capacity"),
    status: t.exposeString("status"),
    mode: t.exposeString("mode", { nullable: true }),
    assignedCourseIds: t.exposeIDList("assignedCourseIds"),
    holidays: t.exposeStringList("holidays"),
  }),
});

const BatchStudentRef = builder.objectRef<BatchWorkspace["students"][number]>("BatchStudent").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    name: t.exposeString("name"),
    rollNo: t.exposeString("rollNo"),
    status: t.exposeString("status"),
    attendancePercent: t.exposeInt("attendancePercent", { nullable: true }),
  }),
});

const BatchLiveRef = builder.objectRef<BatchWorkspace["liveSessions"][number]>("BatchLiveSession").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    title: t.exposeString("title"),
    courseId: t.exposeID("courseId"),
    startAt: t.exposeString("startAt"),
    endAt: t.exposeString("endAt"),
    finalizedAt: t.exposeString("finalizedAt", { nullable: true }),
  }),
});

const BatchNoticeRef = builder.objectRef<BatchWorkspace["notices"][number]>("BatchNotice").implement({
  fields: (t) => ({ _id: t.exposeID("_id"), title: t.exposeString("title"), type: t.exposeString("type"), createdAt: t.exposeString("createdAt") }),
});

const AttendanceCellRef = builder.objectRef<{ studentId: string; date: string; status: string }>("AttendanceCell").implement({
  fields: (t) => ({ studentId: t.exposeID("studentId"), date: t.exposeString("date"), status: t.exposeString("status") }),
});

const BatchWorkspaceRef = builder.objectRef<BatchWorkspace & { user: SessionUser }>("BatchWorkspace").implement({
  fields: (t) => ({
    batch: t.field({ type: BatchInfoRef, resolve: (w) => w.batch }),
    students: t.field({ type: [BatchStudentRef], resolve: (w) => w.students }),
    liveSessions: t.field({ type: [BatchLiveRef], resolve: (w) => w.liveSessions }),
    notices: t.field({ type: [BatchNoticeRef], resolve: (w) => w.notices }),
    attendanceGrid: t.field({
      type: [AttendanceCellRef],
      args: { from: t.arg.string({ required: true }), to: t.arg.string({ required: true }) },
      resolve: (w, args) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(args.from) || !/^\d{4}-\d{2}-\d{2}$/.test(args.to)) throw new GraphQLError("Use dates like 2027-01-31.", { extensions: { code: "invalid" } });
        return safely(() => batchAttendance(w.user, w.batch._id, args.from, args.to));
      },
    }),
  }),
});

// ---------------------------------------------------------------------------------------------------------
// dashboard and student (staff, M6)
// ---------------------------------------------------------------------------------------------------------

const DashboardRef = builder.objectRef<Dashboard>("Dashboard").implement({
  fields: (t) => ({
    activeStudents: t.exposeInt("activeStudents"),
    activeBatches: t.exposeInt("activeBatches"),
    newEnquiries: t.exposeInt("newEnquiries", { nullable: true }),
    followUpsDue: t.exposeInt("followUpsDue", { nullable: true }),
    openPrivacyRequests: t.exposeInt("openPrivacyRequests", { nullable: true }),
    pendingPracticals: t.exposeInt("pendingPracticals"),
    openTickets: t.exposeInt("openTickets"),
    liveClassesNext24h: t.exposeInt("liveClassesNext24h"),
    todayAttendancePercent: t.exposeInt("todayAttendancePercent", { nullable: true }),
    collectedThisMonth: t.exposeInt("collectedThisMonth", { nullable: true }),
    refundedThisMonth: t.exposeInt("refundedThisMonth", { nullable: true }),
  }),
});

const S360InfoRef = builder.objectRef<Student360["student"]>("Student360Info").implement({
  fields: (t) => ({
    _id: t.exposeID("_id"),
    name: t.exposeString("name"),
    rollNo: t.exposeString("rollNo"),
    status: t.exposeString("status"),
    email: t.exposeString("email"),
    phone: t.exposeString("phone"),
    city: t.exposeString("city"),
    joinedAt: t.exposeString("joinedAt"),
  }),
});

const S360CourseRef = builder.objectRef<Student360["courses"][number]>("Student360Course").implement({
  fields: (t) => ({
    courseId: t.exposeID("courseId"),
    title: t.exposeString("title"),
    batchId: t.exposeID("batchId", { nullable: true }),
    lessonsDone: t.exposeInt("lessonsDone"),
    lessonsTotal: t.exposeInt("lessonsTotal"),
    attendancePercent: t.exposeInt("attendancePercent", { nullable: true }),
    netFee: t.exposeInt("netFee", { nullable: true }),
    paid: t.exposeInt("paid", { nullable: true }),
    due: t.exposeInt("due", { nullable: true }),
    certificateNo: t.exposeString("certificateNo", { nullable: true }),
  }),
});

const Student360Ref = builder.objectRef<Student360>("Student360").implement({
  fields: (t) => ({
    student: t.field({ type: S360InfoRef, resolve: (s) => s.student }),
    courses: t.field({ type: [S360CourseRef], resolve: (s) => s.courses }),
    quizAttempts: t.exposeInt("quizAttempts"),
    pendingPracticals: t.exposeInt("pendingPracticals"),
    openTickets: t.exposeInt("openTickets"),
  }),
});

// report (staff, M7): one Reports table; cells are strings so one type fits every report.
const ReportRef = builder.objectRef<Report>("Report").implement({
  fields: (t) => ({
    name: t.exposeString("name"),
    from: t.exposeString("from"),
    to: t.exposeString("to"),
    headers: t.exposeStringList("headers"),
    rows: t.field({ type: [["String"]] as never, resolve: (r) => r.rows.map((row) => row.map(String)) as never }),
  }),
});

builder.queryType({
  fields: (t) => ({
    report: t.field({
      type: ReportRef,
      authScopes: { permission: "reports.view" },
      args: { name: t.arg.string({ required: true }), from: t.arg.string(), to: t.arg.string() },
      resolve: async (_r, args, ctx) => {
        const input = reportInput.safeParse({ ...(args.from ? { from: args.from } : {}), ...(args.to ? { to: args.to } : {}) });
        if (!input.success) throw new GraphQLError(input.error.issues[0]?.message ?? "Check the dates.", { extensions: { code: "invalid" } });
        const res = await report(ctx.user!, args.name.slice(0, 40), input.data);
        if (!res.ok) throw new GraphQLError(res.error.message, { extensions: { code: res.error.code } });
        return res.data;
      },
    }),
    batch: t.field({
      type: BatchWorkspaceRef,
      nullable: true,
      authScopes: { permission: "batches.view" },
      args: { id: t.arg.id({ required: true }) },
      resolve: (_r, args, ctx) => {
        const id = String(args.id);
        if (id.length > 80) throw new GraphQLError("This batch doesn't exist.", { extensions: { code: "not_found" } });
        return safely(async () => ({ ...(await batchWorkspace(ctx.user!, id)), user: ctx.user! }));
      },
    }),
    dashboard: t.field({ type: DashboardRef, authScopes: { permission: "batches.view" }, resolve: (_r, _a, ctx) => safely(() => dashboard(ctx.user!)) }),
    student: t.field({
      type: Student360Ref,
      nullable: true,
      authScopes: { permission: "students.view" },
      args: { id: t.arg.id({ required: true }) },
      resolve: (_r, args, ctx) => {
        const id = String(args.id);
        if (id.length > 80) throw new GraphQLError("This student doesn't exist.", { extensions: { code: "not_found" } });
        return safely(() => student360(ctx.user!, id));
      },
    }),
    me: t.field({ type: MeRef, authScopes: { student: true }, resolve: (_r, _a, ctx) => safely(() => me(ctx.user)) }),
    myCourse: t.field({
      type: MyCourseRef,
      nullable: true,
      authScopes: { student: true },
      args: { courseId: t.arg.id({ required: true }) },
      resolve: (_r, args, ctx) => {
        const courseId = String(args.courseId);
        if (courseId.length > 80) throw new GraphQLError("This course is not available.", { extensions: { code: "not_found" } });
        return safely(() => myCourse(ctx.user, courseId));
      },
    }),
    myFees: t.field({ type: MyFeesRef, authScopes: { student: true }, resolve: (_r, _a, ctx) => safely(() => myFees(ctx.user)) }),
  }),
});

export const schema = builder.toSchema();
