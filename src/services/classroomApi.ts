import type {
  Announcement,
  Assessment,
  AssessmentResult,
  AttendanceRecord,
  AttendanceStatus,
  Batch,
  Certificate,
  GuestLecture,
  LiveSession,
  LiveWatchLog,
  ModuleOverride,
  PracticalSubmission,
  SupportTicket,
} from "@/data/types";
import { can } from "@/lib/permissions";
import type { RecordCollections } from "@/lib/recordSync";
import { fail, ok, type Result } from "@/lib/result";
import type { Store } from "./core";
import { api } from "./http";

/**
 * The classroom through the API (NEXT_PUBLIC_API_CLASSROOM=true, M5): attendance, live classes, notices, guest
 * lectures, practical review, assessments, certificates, doubt replies, quiz resets and module overrides.
 * Same names, arguments and results as the browser services, so pages don't change. After a save the store
 * takes the records the server sent back; a delete also runs the store's own action, which removes what
 * hangs off the record (grades of an assessment, marks of a live class) the same way the server did.
 */

const id = encodeURIComponent;
const put = (store: Store, recs: Partial<RecordCollections>) => store.applyServerChanges({ put: recs });

/** Only the fields the API takes (it refuses unknown ones). */
const only = <T extends object>(input: T, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(input).filter(([k, v]) => keys.includes(k) && v !== undefined)) as Partial<T>;

interface Snapshot extends Partial<RecordCollections> {
  batches?: Batch[];
}

/** Loads the classroom records this person may see. */
export async function syncClassroom(store: Store): Promise<Result<true>> {
  const user = store.currentUser;
  if (!user || store.secondStepPending) return ok(true);
  if (user.role === "student") {
    const res = await api<Snapshot>("/api/v1/me/classroom");
    if (!res.ok) return res;
    const { batches, ...rest } = res.data;
    // Other batches stay in the public copy (the registration form lists them); the student's own are updated.
    store.applyServerChanges({ set: rest, put: batches ? { batches } : {} });
    return ok(true);
  }
  if (!can(user.role, "batches.view")) return ok(true);
  const res = await api<Snapshot>("/api/v1/admin/classroom");
  if (!res.ok) return res;
  store.applyServerChanges({ set: res.data });
  return ok(true);
}

export function apiAttendance(store: Store) {
  return {
    setAttendanceStatus: async (studentId: string, batchId: string, date: string, status: AttendanceStatus, meta?: { dayNumber?: number; topicTitle?: string }) => {
      const res = await api<AttendanceRecord>(`/api/v1/batches/${id(batchId)}/attendance/${id(date)}/${id(studentId)}`, {
        method: "PUT",
        body: { status, ...only(meta ?? {}, ["dayNumber", "topicTitle"]) },
      });
      if (!res.ok) return res;
      put(store, { attendance: [res.data] });
      return ok(undefined);
    },
    markAllPresent: async (batchId: string, date: string, meta?: { dayNumber?: number; topicTitle?: string }) => {
      const res = await api<AttendanceRecord[]>(`/api/v1/batches/${id(batchId)}/attendance/${id(date)}/all-present`, { method: "POST", body: only(meta ?? {}, ["dayNumber", "topicTitle"]) });
      if (!res.ok) return res;
      put(store, { attendance: res.data });
      return ok(undefined);
    },
    updateBatchHolidays: async (batchId: string, holidays: string[]) => {
      const res = await api<Batch>(`/api/v1/batches/${id(batchId)}/holidays`, { method: "PUT", body: { holidays } });
      if (!res.ok) return res;
      put(store, { batches: [res.data] });
      return ok(undefined);
    },
  };
}

const LIVE_FIELDS = ["courseId", "batchId", "title", "dayNumber", "startAt", "endAt", "joinUrl"] as const;

export function apiLive(store: Store) {
  return {
    addLiveSession: async (input: Omit<LiveSession, "_id" | "createdAt" | "finalizedAt">) => {
      const res = await api<LiveSession>("/api/v1/live-sessions", { method: "POST", body: only(input, LIVE_FIELDS) });
      if (!res.ok) return res;
      put(store, { liveSessions: [res.data] });
      return ok(res.data);
    },
    updateLiveSession: async (sessionId: string, patch: Partial<Omit<LiveSession, "_id" | "createdAt">>) => {
      const res = await api<LiveSession>(`/api/v1/live-sessions/${id(sessionId)}`, { method: "PATCH", body: only(patch, ["title", "dayNumber", "startAt", "endAt", "joinUrl"]) });
      if (!res.ok) return res;
      put(store, { liveSessions: [res.data] });
      return ok(undefined);
    },
    deleteLiveSession: async (sessionId: string) => {
      const res = await api<true>(`/api/v1/live-sessions/${id(sessionId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteLiveSession(sessionId);
      return ok(undefined);
    },
    finalizeLiveSession: async (sessionId: string) => {
      const res = await api<{ present: number; absent: number; records: AttendanceRecord[]; session: LiveSession }>(`/api/v1/live-sessions/${id(sessionId)}/finalize`, { method: "POST", body: {} });
      if (!res.ok) return res;
      put(store, { attendance: res.data.records, liveSessions: [res.data.session] });
      return ok({ present: res.data.present, absent: res.data.absent });
    },
    sendLiveReminder: async (sessionId: string) => {
      const res = await api<{ sent: number }>(`/api/v1/live-sessions/${id(sessionId)}/remind`, { method: "POST", body: {} });
      return res.ok ? ok(res.data.sent) : res;
    },
    join: async (sessionId: string) => {
      const res = await api<{ joinUrl: string; logs: LiveWatchLog[] }>(`/api/v1/me/live/${id(sessionId)}/join`, { method: "POST", body: {} });
      if (!res.ok) return res;
      putLogs(store, sessionId, res.data.logs);
      return ok({ joinUrl: res.data.joinUrl });
    },
    leave: async (sessionId: string) => {
      const res = await api<{ logs: LiveWatchLog[] }>(`/api/v1/me/live/${id(sessionId)}/leave`, { method: "POST", body: {} });
      if (!res.ok) return res;
      putLogs(store, sessionId, res.data.logs);
      return ok(undefined);
    },
  };
}

/** The server sends this student's visits to the class whole; an empty list clears them. */
function putLogs(store: Store, sessionId: string, logs: LiveWatchLog[]) {
  const studentId = store.currentUser?.studentId;
  if (!studentId) return;
  if (logs.length) put(store, { liveWatchLogs: logs });
  else store.applyServerChanges({ remove: { liveWatchLogs: [`${sessionId}|${studentId}`] } });
}

export function apiCertificates(store: Store) {
  return {
    issueCertificate: async (studentId: string, courseId?: string, ceremonyDate?: string) => {
      const course = courseId ?? store.getStudentCourseIds(studentId)[0];
      if (!course) return fail("invalid", "This student has no course yet.");
      const res = await api<Certificate>("/api/v1/certificates", { method: "POST", body: { studentId, courseId: course, ...(ceremonyDate ? { ceremonyDate } : {}) } });
      if (!res.ok) return res;
      put(store, { certificates: [res.data] });
      return ok(res.data.certificateNo);
    },
    updateCertificate: async (certId: string, patch: Partial<Pick<Certificate, "grade" | "ceremonyDate">>) => {
      const body = { ...("grade" in patch ? { grade: patch.grade ?? null } : {}), ...(patch.ceremonyDate ? { ceremonyDate: patch.ceremonyDate } : {}) };
      const res = await api<Certificate>(`/api/v1/certificates/${id(certId)}`, { method: "PATCH", body });
      if (!res.ok) return res;
      put(store, { certificates: [res.data] });
      return ok(undefined);
    },
    revokeCertificate: async (certId: string) => {
      const res = await api<true>(`/api/v1/certificates/${id(certId)}/revoke`, { method: "POST", body: {} });
      if (!res.ok) return res;
      store.revokeCertificate(certId);
      return ok(undefined);
    },
    addAssessment: async (input: Omit<Assessment, "_id" | "createdAt">) => {
      const res = await api<Assessment>("/api/v1/assessments", { method: "POST", body: only(input, ["courseId", "moduleId", "dayNumber", "title", "rubricItems", "passingScore"]) });
      if (!res.ok) return res;
      put(store, { assessments: [res.data] });
      return ok(res.data);
    },
    updateAssessment: async (assessmentId: string, patch: Partial<Omit<Assessment, "_id" | "createdAt">>) => {
      const res = await api<{ assessment: Assessment; results: AssessmentResult[] }>(`/api/v1/assessments/${id(assessmentId)}`, {
        method: "PATCH",
        body: only(patch, ["moduleId", "dayNumber", "title", "rubricItems", "passingScore"]),
      });
      if (!res.ok) return res;
      put(store, { assessments: [res.data.assessment], assessmentResults: res.data.results });
      return ok(undefined);
    },
    deleteAssessment: async (assessmentId: string) => {
      const res = await api<true>(`/api/v1/assessments/${id(assessmentId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteAssessment(assessmentId);
      return ok(undefined);
    },
    gradeAssessment: async (input: { assessmentId: string; studentId: string; score: number; passed: boolean; remarks: string; checkedItems: string[] }) => {
      const res = await api<AssessmentResult>(`/api/v1/assessments/${id(input.assessmentId)}/results/${id(input.studentId)}`, {
        method: "PUT",
        body: { score: input.score, remarks: input.remarks, checkedItems: input.checkedItems },
      });
      if (!res.ok) return res;
      put(store, { assessmentResults: [res.data] });
      return ok(res.data);
    },
  };
}

export function apiTeaching(store: Store) {
  return {
    reviewPractical: async (input: { submissionId: string; status: "approved" | "needs_revision"; feedback: string }) => {
      const res = await api<PracticalSubmission>(`/api/v1/practicals/${id(input.submissionId)}/review`, { method: "POST", body: { status: input.status, feedback: input.feedback } });
      if (!res.ok) return res;
      put(store, { submissions: [res.data] });
      return ok(undefined);
    },
    sendPracticalReminder: async (studentId: string, lessonId: string, dueDate?: string) => {
      const res = await api<{ sent: number }>("/api/v1/practicals/reminders", { method: "POST", body: { studentId, lessonId, ...(dueDate ? { dueDate } : {}) } });
      return res.ok ? ok(res.data.sent) : res;
    },
    toggleStudentModuleOverride: async (studentId: string, moduleId: string, action: "unlock" | "lock" | "clear") => {
      const res = await api<ModuleOverride | null>(`/api/v1/students/${id(studentId)}/modules/${id(moduleId)}/override`, { method: "POST", body: { action } });
      if (!res.ok) return res;
      if (res.data) put(store, { moduleOverrides: [res.data] });
      else store.applyServerChanges({ remove: { moduleOverrides: [`${studentId}|${moduleId}`] } });
      return ok(undefined);
    },
    resetQuizAttempts: async (studentId: string, quizId: string) => {
      const res = await api<{ removed: number }>(`/api/v1/students/${id(studentId)}/quizzes/${id(quizId)}/attempts`, { method: "DELETE" });
      if (!res.ok) return res;
      store.resetQuizAttempts(studentId, quizId);
      return ok(undefined);
    },
    updateSupportTicket: async (ticketId: string, patch: Partial<Pick<SupportTicket, "status" | "adminReply" | "preferredDate">>) => {
      const res = await api<SupportTicket>(`/api/v1/support/${id(ticketId)}`, { method: "PATCH", body: only(patch, ["status", "adminReply", "preferredDate"]) });
      if (!res.ok) return res;
      put(store, { supportTickets: [res.data] });
      return ok(undefined);
    },
  };
}

export function apiClassroomPeople(store: Store) {
  return {
    addAnnouncement: async (input: Omit<Announcement, "_id" | "createdAt">) => {
      const res = await api<Announcement>("/api/v1/announcements", { method: "POST", body: only(input, ["batchId", "title", "message", "liveLink", "type"]) });
      if (!res.ok) return res;
      put(store, { announcements: [res.data] });
      return ok(res.data);
    },
    updateAnnouncement: async (annId: string, patch: Partial<Omit<Announcement, "_id" | "createdAt">>) => {
      const res = await api<Announcement>(`/api/v1/announcements/${id(annId)}`, { method: "PATCH", body: only(patch, ["batchId", "title", "message", "liveLink", "type"]) });
      if (!res.ok) return res;
      put(store, { announcements: [res.data] });
      return ok(undefined);
    },
    deleteAnnouncement: async (annId: string) => {
      const res = await api<true>(`/api/v1/announcements/${id(annId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteAnnouncement(annId);
      return ok(undefined);
    },
    addGuestLecture: async (input: Omit<GuestLecture, "_id" | "createdAt" | "attendedStudentIds">) => {
      const res = await api<GuestLecture>("/api/v1/guest-lectures", {
        method: "POST",
        body: only(input, ["courseId", "batchId", "dayNumber", "title", "speakerName", "speakerRole", "scheduledDate"]),
      });
      if (!res.ok) return res;
      put(store, { guestLectures: [res.data] });
      return ok(res.data);
    },
    updateGuestLecture: async (lectureId: string, patch: Partial<Omit<GuestLecture, "_id" | "createdAt" | "attendedStudentIds">>) => {
      const res = await api<GuestLecture>(`/api/v1/guest-lectures/${id(lectureId)}`, {
        method: "PATCH",
        body: only(patch, ["courseId", "batchId", "dayNumber", "title", "speakerName", "speakerRole", "scheduledDate"]),
      });
      if (!res.ok) return res;
      put(store, { guestLectures: [res.data] });
      return ok(undefined);
    },
    deleteGuestLecture: async (lectureId: string) => {
      const res = await api<true>(`/api/v1/guest-lectures/${id(lectureId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteGuestLecture(lectureId);
      return ok(undefined);
    },
    toggleGuestLectureAttendance: async (lectureId: string, studentId: string) => {
      const lecture = store.guestLectures.find((g) => g._id === lectureId);
      const attended = !(lecture?.attendedStudentIds ?? []).includes(studentId);
      const res = await api<GuestLecture>(`/api/v1/guest-lectures/${id(lectureId)}/attendance/${id(studentId)}`, { method: "PUT", body: { attended } });
      if (!res.ok) return res;
      put(store, { guestLectures: [res.data] });
      return ok(undefined);
    },
  };
}
