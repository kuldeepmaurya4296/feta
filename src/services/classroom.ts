import { requiresAttendance } from "@/data/lookup";
import { fail, ok } from "@/lib/result";
import { me, run, wrap, type Store } from "./core";

/** Daily attendance and batch holidays. API: /api/attendance, /api/batches/:id/holidays. */
export function createAttendanceService(store: Store) {
  return {
    setAttendanceStatus: wrap(store, "attendance.mark", "setAttendanceStatus"),
    markAllPresent: wrap(store, "attendance.mark", "markAllPresent"),
    updateBatchHolidays: wrap(store, "batches.manage", "updateBatchHolidays"),
  };
}

/** Live classes: schedule, remind, join/leave (watch time) and attendance. API: /api/live-sessions. */
export function createLiveService(store: Store) {
  const joinOrLeave = (kind: "join" | "leave") => (sessionId: string) =>
    run(store, "student", () => {
      const who = me(store);
      if (!who.ok) return who;
      const session = store.liveSessions.find((s) => s._id === sessionId);
      if (!session) return fail("not_found", "This live class no longer exists.");
      const inBatch = store.getStudentBatchIds(who.data.student._id).includes(session.batchId);
      if (!inBatch) return fail("forbidden", "This live class is for another batch.");
      return kind === "join" ? store.joinLiveSession(sessionId, who.data.student._id) : store.leaveLiveSession(sessionId, who.data.student._id);
    });
  return {
    addLiveSession: wrap(store, "attendance.mark", "addLiveSession"),
    updateLiveSession: wrap(store, "attendance.mark", "updateLiveSession"),
    deleteLiveSession: wrap(store, "attendance.mark", "deleteLiveSession"),
    finalizeLiveSession: wrap(store, "attendance.mark", "finalizeLiveSession"),
    sendLiveReminder: wrap(store, "attendance.mark", "sendLiveReminder"),
    join: joinOrLeave("join"),
    leave: joinOrLeave("leave"),
  };
}

/** Certificates and assessments. API: /api/certificates, /api/assessments. Public check: GET /api/verify/:code. */
export function createCertificatesService(store: Store) {
  return {
    issueCertificate: wrap(store, "certificates.manage", "issueCertificate"),
    /** A student gets the certificate of a recorded course once every condition is met. Classroom courses are issued by the centre. */
    claimMyCertificate: (courseId: string) =>
      run(store, "student", () => {
        const who = me(store);
        if (!who.ok) return who;
        const course = store.courses.find((c) => c._id === courseId);
        if (!course || !store.isStudentEnrolledInCourse(who.data.student._id, courseId)) return fail("forbidden", "You are not in this course.");
        if (requiresAttendance(course)) return fail("forbidden", "The centre issues certificates for classroom and live courses.");
        if (!store.getCertificateStatus(who.data.student._id, courseId).eligible)
          return fail("forbidden", "Finish every lesson, quiz and practical first.");
        return ok(store.issueCertificate(who.data.student._id, courseId));
      }),
    updateCertificate: wrap(store, "certificates.manage", "updateCertificate"),
    revokeCertificate: wrap(store, "certificates.manage", "revokeCertificate"),
    addAssessment: wrap(store, "assessments.manage", "addAssessment"),
    updateAssessment: wrap(store, "assessments.manage", "updateAssessment"),
    deleteAssessment: wrap(store, "assessments.manage", "deleteAssessment"),
    gradeAssessment: wrap(store, "assessments.manage", "gradeAssessment"),
  };
}
