import type { Enquiry, StudentStatus } from "@/data/types";
import { API_ADMIN, API_CLASSROOM, API_LEARNING } from "@/lib/demo";
import { fail, ok, type Result } from "@/lib/result";
import { contactEnquirySchema, enquiryNoteSchema, idProofSchema, parseInput, staffAccountSchema } from "@/lib/schemas";
import { denied, matches, me, paginate, run, wrap, type Store } from "./core";
import { apiClassroomPeople } from "./classroomApi";
import { apiOfficePeople } from "./officeApi";
import { apiUpdateMyProfile } from "./learningApi";

export interface StudentQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: StudentStatus;
  batchId?: string;
  courseId?: string;
}

export interface EnquiryQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: Enquiry["status"] | "open";
  followUpDue?: boolean;
}

/**
 * Students, staff logins, trainers, batches, enquiries, notices and guest lectures.
 * API: /api/students, /api/users, /api/faculty, /api/batches, /api/enquiries, /api/announcements, /api/guest-lectures.
 */
export function createPeopleService(store: Store) {
  const today = () => new Date().toISOString().slice(0, 10);
  return {
    // ---- Students ----
    /** Trainers get only students in their batches. */
    listStudents: (q: StudentQuery = {}) =>
      run(store, "students.view", () => {
        const mine = store.activeFaculty
          ? new Set(store.batches.filter((b) => b.facultyIds?.includes(store.activeFaculty!._id)).map((b) => b._id))
          : null;
        const items = store.students.filter(
          (s) =>
            (!mine || store.getStudentBatchIds(s._id).some((id) => mine.has(id))) &&
            (!q.status || s.status === q.status) &&
            (!q.batchId || store.getStudentBatchIds(s._id).includes(q.batchId)) &&
            (!q.courseId || store.isStudentEnrolledInCourse(s._id, q.courseId)) &&
            matches(q.search ?? "", s.name, s.rollNo, s.email, s.phone)
        );
        return ok(paginate(items, q.page, q.pageSize));
      }),
    updateStudent: wrap(store, "students.edit", "updateStudent"),
    deleteStudent: wrap(store, "students.delete", "deleteStudent"),
    addStudentNote: wrap(store, "students.edit", "addStudentNote"),
    /** A student edits their own profile. */
    updateMyProfile: API_LEARNING
      ? (apiUpdateMyProfile(store) as (patch: Parameters<Store["updateStudentProfile"]>[1]) => Promise<Result<undefined>>)
      : (patch: Parameters<Store["updateStudentProfile"]>[1]) =>
          run(store, "student", () => {
            const who = me(store);
            return who.ok ? store.updateStudentProfile(who.data.student._id, patch) : who;
          }),

    /** Staff add an ID proof for any student; a student adds their own. */
    addIdProof: (studentId: string, doc: Parameters<Store["addStudentDocument"]>[1]) =>
      run(store, "signed_in", () => {
        const user = store.currentUser!;
        const own = user.role === "student" && user.studentId === studentId;
        if (!own) {
          const no = denied(store, "students.edit");
          if (no) return no;
        }
        const v = parseInput(idProofSchema, doc);
        if (!v.ok) return v;
        const current = store.students.find((s) => s._id === studentId)?.documents?.find((d) => d.kind === "id_proof");
        if (own && current?.verifiedAt) return fail("forbidden", "Your ID proof is already checked. Ask the centre to change it.");
        return ok(store.addStudentDocument(studentId, v.data));
      }),
    verifyDocument: wrap(store, "students.edit", "verifyStudentDocument"),
    removeDocument: wrap(store, "students.edit", "removeStudentDocument"),
    recordConsent: wrap(store, "students.edit", "recordConsent"),

    // ---- Staff logins ----
    addStaffAccount: (input: Parameters<Store["addStaffAccount"]>[0]) =>
      run(store, "staff.manage", () => {
        const v = parseInput(staffAccountSchema, input);
        return v.ok ? store.addStaffAccount(v.data) : v;
      }),
    updateAccount: wrap(store, "staff.manage", "updateAccount"),
    setAccountStatus: wrap(store, "staff.manage", "setAccountStatus"),
    setAccountPassword: wrap(store, "staff.manage", "setAccountPassword"),

    // ---- Trainers ----
    addFaculty: wrap(store, "faculty.manage", "addFaculty"),
    updateFaculty: wrap(store, "faculty.manage", "updateFaculty"),
    deleteFaculty: wrap(store, "faculty.manage", "deleteFaculty"),
    setFacultyAssignments: wrap(store, "faculty.manage", "setFacultyAssignments"),

    // ---- Batches ----
    addBatch: wrap(store, "batches.manage", "addBatch"),
    updateBatch: wrap(store, "batches.manage", "updateBatch"),
    deleteBatch: wrap(store, "batches.manage", "deleteBatch"),

    // ---- Enquiries ----
    /** The public Contact form. */
    submitEnquiry: (input: { name: string; phone: string; email?: string; message: string; courseId?: string }) =>
      run(store, "public", () => {
        const v = parseInput(contactEnquirySchema, input);
        return v.ok ? ok(store.addEnquiry({ ...v.data, courseId: v.data.courseId || undefined })) : v;
      }),
    listEnquiries: (q: EnquiryQuery = {}) =>
      run(store, "enquiries.manage", () => {
        const open = (e: Enquiry) => e.status === "new" || e.status === "contacted";
        const items = store.enquiries
          .filter(
            (e) =>
              (!q.status || (q.status === "open" ? open(e) : e.status === q.status)) &&
              (!q.followUpDue || (open(e) && Boolean(e.nextFollowUpOn) && (e.nextFollowUpOn as string) <= today())) &&
              matches(q.search ?? "", e.name, e.phone, e.email, e.message)
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return ok(paginate(items, q.page, q.pageSize));
      }),
    addEnquiryNote: (enquiryId: string, text: string) =>
      run(store, "enquiries.manage", () => {
        const v = parseInput(enquiryNoteSchema, text);
        return v.ok ? store.addEnquiryNote(enquiryId, v.data) : v;
      }),
    updateEnquiry: wrap(store, "enquiries.manage", "updateEnquiryDetails"),
    deleteEnquiry: wrap(store, "enquiries.manage", "deleteEnquiry"),

    // ---- Notices & guest lectures ----
    addAnnouncement: wrap(store, "attendance.mark", "addAnnouncement"),
    updateAnnouncement: wrap(store, "attendance.mark", "updateAnnouncement"),
    deleteAnnouncement: wrap(store, "attendance.mark", "deleteAnnouncement"),
    addGuestLecture: wrap(store, "support.manage", "addGuestLecture"),
    updateGuestLecture: wrap(store, "support.manage", "updateGuestLecture"),
    deleteGuestLecture: wrap(store, "support.manage", "deleteGuestLecture"),
    toggleGuestLectureAttendance: wrap(store, "support.manage", "toggleGuestLectureAttendance"),
    ...(API_CLASSROOM ? apiClassroomPeople(store) : {}),
    ...(API_ADMIN ? apiOfficePeople(store) : {}),
  };
}
