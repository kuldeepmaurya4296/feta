import type {
  AcademySettings,
  Batch,
  BillingSettings,
  Enquiry,
  Faculty,
  NotificationSettings,
  PrivacyRequest,
  Student,
  StudentConsent,
  StudentDocument,
  UserAccount,
} from "@/data/types";
import { can } from "@/lib/permissions";
import type { RecordCollections, SingleRecords } from "@/lib/recordSync";
import { ok, type Result } from "@/lib/result";
import type { Store } from "./core";
import { api } from "./http";

/**
 * The office through the API (NEXT_PUBLIC_API_ADMIN=true, M6): student edits, documents and consent, batches,
 * trainers, staff logins, enquiries, settings and privacy requests. Same names, arguments and results as the
 * browser services. After a save the store takes the server's records; a delete also runs the store's own
 * action, which removes what hangs off the record the same way the server did.
 */

const id = encodeURIComponent;
const put = (store: Store, recs: Partial<RecordCollections>) => store.applyServerChanges({ put: recs });
const single = (store: Store, recs: Partial<SingleRecords>) => store.applyServerChanges({ single: recs });
const putStudent = (store: Store, s: Student) => store.upsertServerPeople({ students: [s] });

/** Only the fields the API takes (it refuses unknown ones). */
const only = <T extends object>(input: T, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(input).filter(([k, v]) => keys.includes(k) && v !== undefined)) as Partial<T>;

interface OfficeSnapshot extends Partial<RecordCollections>, Partial<SingleRecords> {}

/** Loads trainers, staff logins, enquiries, privacy requests, logs and settings this person may see. */
export async function syncOffice(store: Store): Promise<Result<true>> {
  const user = store.currentUser;
  if (!user || store.secondStepPending) return ok(true);
  if (user.role === "student") {
    const res = await api<{ privacyRequests: PrivacyRequest[] }>("/api/v1/me/privacy-requests");
    if (!res.ok) return res;
    // Only the student's own requests; other students' never reach this browser.
    store.applyServerChanges({ set: { privacyRequests: res.data.privacyRequests } });
    return ok(true);
  }
  if (!can(user.role, "batches.view") && !can(user.role, "students.view")) return ok(true);
  const res = await api<OfficeSnapshot>("/api/v1/admin/office");
  if (!res.ok) return res;
  const { academy, billing, notificationSettings, accounts, ...lists } = res.data;
  store.applyServerChanges({
    // Logins: staff managers get every staff login; others only their own, so the rest of the list is kept.
    set: { ...lists, ...(accounts && can(user.role, "staff.manage") ? { accounts: [...accounts, ...store.accounts.filter((a) => a.role === "student")] } : {}) },
    ...(accounts && !can(user.role, "staff.manage") ? { put: { accounts } } : {}),
    single: { ...(academy ? { academy } : {}), ...(billing ? { billing } : {}), ...(notificationSettings ? { notificationSettings } : {}) },
  });
  return ok(true);
}

const STUDENT_FIELDS = ["name", "phone", "email", "city", "education", "status", "photoUrl", "address", "dob", "gender", "currentRole", "guardianName", "guardianPhone", "careerGoal"] as const;
const BATCH_FIELDS = ["name", "code", "startDate", "endDate", "timing", "capacity", "status", "mode", "assignedCourseIds", "facultyIds", "holidays"] as const;
const FACULTY_FIELDS = [
  "name",
  "photoUrl",
  "avatarColor",
  "designation",
  "categoryIds",
  "skills",
  "bio",
  "qualifications",
  "experienceYears",
  "languages",
  "email",
  "phone",
  "city",
  "linkedinUrl",
  "employmentType",
  "status",
  "joinedAt",
  "weeklyHours",
] as const;

export function apiOfficePeople(store: Store) {
  return {
    // ---- Students ----
    updateStudent: async (studentId: string, patch: Parameters<Store["updateStudent"]>[1]) => {
      const res = await api<Student>(`/api/v1/students/${id(studentId)}`, { method: "PATCH", body: only(patch, STUDENT_FIELDS) });
      if (!res.ok) return res;
      putStudent(store, res.data);
      // The login follows the student's details (and is switched off when they drop out).
      const account = store.accounts.find((a) => a.studentId === studentId);
      if (account) put(store, { accounts: [{ ...account, name: res.data.name, email: res.data.email, phone: res.data.phone, status: res.data.status === "dropped" ? "disabled" : "active" }] });
      return ok(undefined);
    },
    deleteStudent: async (studentId: string) => {
      const res = await api<{ removedFiles: number }>(`/api/v1/students/${id(studentId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteStudent(studentId);
      return ok(undefined);
    },
    addStudentNote: async (studentId: string, text: string) => {
      const res = await api<Student>(`/api/v1/students/${id(studentId)}/notes`, { method: "POST", body: { text } });
      if (!res.ok) return res;
      putStudent(store, res.data);
      return ok(undefined);
    },
    addIdProof: async (studentId: string, doc: Omit<StudentDocument, "_id" | "uploadedAt">) => {
      const res = await api<Student>(`/api/v1/students/${id(studentId)}/documents`, { method: "POST", body: only(doc, ["kind", "idType", "label", "url", "fileName", "sizeBytes"]) });
      if (!res.ok) return res;
      putStudent(store, res.data);
      return ok(res.data.documents?.find((d) => d.kind === "id_proof") as StudentDocument);
    },
    verifyDocument: async (studentId: string, docId: string) => {
      const res = await api<Student>(`/api/v1/students/${id(studentId)}/documents/${id(docId)}/verify`, { method: "POST", body: {} });
      if (!res.ok) return res;
      putStudent(store, res.data);
      return ok(undefined);
    },
    removeDocument: async (studentId: string, docId: string) => {
      const res = await api<Student>(`/api/v1/students/${id(studentId)}/documents/${id(docId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      putStudent(store, res.data);
      return ok(undefined);
    },
    recordConsent: async (studentId: string, consent: StudentConsent) => {
      const res = await api<Student>(`/api/v1/students/${id(studentId)}/consent`, { method: "POST", body: only(consent, ["acceptedAt", "policyVersion", "recordedBy", "marketing"]) });
      if (!res.ok) return res;
      putStudent(store, res.data);
      return ok(undefined);
    },

    // ---- Staff logins ----
    addStaffAccount: async (input: Parameters<Store["addStaffAccount"]>[0]) => {
      const res = await api<UserAccount>("/api/v1/staff", { method: "POST", body: only(input, ["role", "name", "email", "phone", "facultyId", "password"]) });
      if (!res.ok) return res;
      put(store, { accounts: [res.data] });
      return ok(res.data);
    },
    updateAccount: async (accountId: string, patch: Parameters<Store["updateAccount"]>[1]) => {
      const res = await api<UserAccount>(`/api/v1/staff/${id(accountId)}`, { method: "PATCH", body: only(patch, ["name", "email", "phone", "role", "facultyId"]) });
      if (!res.ok) return res;
      put(store, { accounts: [res.data] });
      return ok(true as const);
    },
    setAccountStatus: async (accountId: string, status: UserAccount["status"]) => {
      const res = await api<UserAccount>(`/api/v1/staff/${id(accountId)}/status`, { method: "POST", body: { status } });
      if (!res.ok) return res;
      put(store, { accounts: [res.data] });
      return ok(true as const);
    },
    setAccountPassword: async (accountId: string, password: string) => {
      const res = await api<true>(`/api/v1/staff/${id(accountId)}/password`, { method: "POST", body: { password } });
      return res.ok ? ok(true as const) : res;
    },

    // ---- Trainers ----
    addFaculty: async (input: Omit<Faculty, "_id" | "createdAt">) => {
      const res = await api<Faculty>("/api/v1/faculty", { method: "POST", body: only(input, FACULTY_FIELDS) });
      if (!res.ok) return res;
      put(store, { faculty: [res.data] });
      return ok(res.data);
    },
    updateFaculty: async (facultyId: string, patch: Partial<Omit<Faculty, "_id" | "createdAt">>) => {
      const res = await api<Faculty>(`/api/v1/faculty/${id(facultyId)}`, { method: "PATCH", body: only(patch, FACULTY_FIELDS) });
      if (!res.ok) return res;
      put(store, { faculty: [res.data] });
      return ok(undefined);
    },
    deleteFaculty: async (facultyId: string, reassignToId?: string) => {
      const res = await api<true>(`/api/v1/faculty/${id(facultyId)}`, { method: "DELETE", body: reassignToId ? { reassignToId } : {} });
      if (!res.ok) return res;
      store.deleteFaculty(facultyId, reassignToId);
      return ok(undefined);
    },
    setFacultyAssignments: async (facultyId: string, courseIds: string[], batchIds: string[]) => {
      const res = await api<true>(`/api/v1/faculty/${id(facultyId)}/assignments`, { method: "PUT", body: { courseIds, batchIds } });
      if (!res.ok) return res;
      store.setFacultyAssignments(facultyId, courseIds, batchIds);
      return ok(undefined);
    },

    // ---- Batches ----
    addBatch: async (input: Parameters<Store["addBatch"]>[0]) => {
      const res = await api<Batch>("/api/v1/batches", { method: "POST", body: only(input, BATCH_FIELDS) });
      if (!res.ok) return res;
      put(store, { batches: [res.data] });
      return ok(res.data);
    },
    updateBatch: async (batchId: string, patch: Partial<Omit<Batch, "_id" | "createdAt">>) => {
      const res = await api<Batch>(`/api/v1/batches/${id(batchId)}`, { method: "PATCH", body: only(patch, BATCH_FIELDS) });
      if (!res.ok) return res;
      put(store, { batches: [res.data] });
      return ok(undefined);
    },
    deleteBatch: async (batchId: string) => {
      const res = await api<true>(`/api/v1/batches/${id(batchId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteBatch(batchId);
      return ok(undefined);
    },

    // ---- Enquiries ----
    submitEnquiry: async (input: { name: string; phone: string; email?: string; message: string; courseId?: string }) => {
      const res = await api<{ received: true }>("/api/v1/enquiries", { method: "POST", body: only(input, ["name", "phone", "email", "message", "courseId"]) });
      if (!res.ok) return res;
      // A visitor never gets the saved record back; the page only needs to know it went through.
      return ok({ ...input, email: input.email ?? "", _id: "", status: "new", createdAt: new Date().toISOString() } as Enquiry);
    },
    addEnquiryNote: async (enquiryId: string, text: string) => {
      const res = await api<Enquiry>(`/api/v1/enquiries/${id(enquiryId)}/notes`, { method: "POST", body: { text } });
      if (!res.ok) return res;
      put(store, { enquiries: [res.data] });
      return ok(undefined);
    },
    updateEnquiry: async (enquiryId: string, patch: Partial<Pick<Enquiry, "status" | "nextFollowUpOn" | "courseId" | "studentId">>) => {
      const body = Object.fromEntries(Object.entries(only(patch, ["status", "nextFollowUpOn", "courseId", "studentId"])).map(([k, v]) => [k, v ?? ""]));
      // A field set to undefined on purpose clears it.
      for (const k of ["nextFollowUpOn", "courseId", "studentId"] as const) if (k in patch && patch[k] === undefined) body[k] = "";
      const res = await api<Enquiry>(`/api/v1/enquiries/${id(enquiryId)}`, { method: "PATCH", body });
      if (!res.ok) return res;
      put(store, { enquiries: [res.data] });
      return ok(undefined);
    },
    deleteEnquiry: async (enquiryId: string) => {
      const res = await api<true>(`/api/v1/enquiries/${id(enquiryId)}`, { method: "DELETE" });
      if (!res.ok) return res;
      store.deleteEnquiry(enquiryId);
      return ok(undefined);
    },
  };
}

type Export = ReturnType<Store["exportStudentData"]>;

/** Scheduled jobs and today's email count (server only). */
export interface JobStatus {
  jobs: { name: string; lastStartedAt: string | null; lastFinishedAt: string | null; lastStatus: "ok" | "failed" | "running" | null; lastError: string | null }[];
  emailsToday: { sent: number; limit: number };
}

export function apiOfficeSettings(store: Store) {
  return {
    updateAcademy: async (patch: Partial<AcademySettings>) => {
      const res = await api<AcademySettings>("/api/v1/settings/academy", { method: "PUT", body: patch });
      if (!res.ok) return res;
      single(store, { academy: res.data });
      return ok(undefined);
    },
    updateNotificationSettings: async (patch: Partial<NotificationSettings>) => {
      const body = {
        ...(patch.events ? { events: patch.events } : {}),
        ...Object.fromEntries((["email", "whatsapp", "sms"] as const).filter((c) => patch[c]).map((c) => [c, { sender: patch[c]!.sender }])),
      };
      const res = await api<NotificationSettings>("/api/v1/settings/notifications", { method: "PUT", body });
      if (!res.ok) return res;
      single(store, { notificationSettings: res.data });
      return ok(undefined);
    },
    updateBilling: async (input: Partial<BillingSettings>) => {
      const res = await api<BillingSettings>("/api/v1/settings/billing", { method: "PUT", body: { ...store.billing, ...input } });
      if (!res.ok) return res;
      single(store, { billing: res.data });
      return ok(true as const);
    },
    requestMyDataDeletion: async (reason?: string) => {
      const res = await api<PrivacyRequest>("/api/v1/me/privacy-requests", { method: "POST", body: { type: "deletion", ...(reason ? { reason } : {}) } });
      if (!res.ok) return res;
      put(store, { privacyRequests: [res.data] });
      return ok(res.data);
    },
    exportMyData: () => api<Export>("/api/v1/me/export"),
    jobStatus: () => api<JobStatus>("/api/v1/admin/jobs"),
    exportStudentData: (studentId: string) => api<Export>(`/api/v1/privacy-requests/${id(studentId)}/export`),
    resolvePrivacyRequest: async (requestId: string, status: "completed" | "rejected", resolution: string) => {
      const res = await api<PrivacyRequest>(`/api/v1/privacy-requests/${id(requestId)}/resolve`, { method: "POST", body: { status, resolution } });
      if (!res.ok) return res;
      put(store, { privacyRequests: [res.data] });
      return ok(undefined);
    },
  };
}
