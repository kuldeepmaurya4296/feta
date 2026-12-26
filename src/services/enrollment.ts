import { requiresAttendance, seatsTaken } from "@/data/lookup";
import { fail, ok } from "@/lib/result";
import { parseInput, registrationSchema, type RegistrationInput } from "@/lib/schemas";
import { findDuplicateStudent } from "@/lib/validation";
import { API_PAYMENTS } from "@/lib/demo";
import { denied, run, wrap, type Store } from "./core";
import { createApiEnrollmentService } from "./paymentsApi";

/**
 * Admission and course enrolment. API: POST /api/registrations (public, website; needs the code
 * sent to the student's email or phone) and
 * POST /api/students (staff, centre), POST /api/enrollments, PATCH /api/enrollments/:id (batch).
 * The server repeats every check here: duplicates, seats, fee and consent.
 */
export function createBrowserEnrollmentService(store: Store) {
  return {
    /**
     * Registers a student. From the website (`channel` "online") anyone may call it;
     * at the centre (`channel` "centre") it needs the students.register permission.
     */
    register: (input: RegistrationInput) =>
      run(store, input.channel === "centre" ? "students.register" : "public", () => {
        const v = parseInput(registrationSchema, input);
        if (!v.ok) return v;
        const data = v.data;
        const dup = findDuplicateStudent(store.students, data.phone, data.email);
        if (dup) return fail("conflict", `Already registered with roll no ${dup.rollNo}. Please sign in instead.`, "phone");
        if (store.accounts.some((a) => a.role !== "student" && a.email && data.email && a.email.toLowerCase() === data.email.toLowerCase()))
          return fail("conflict", "This email belongs to a staff login. Use another email.", "email");
        const course = data.courseId ? store.courses.find((c) => c._id === data.courseId) : undefined;
        if (data.courseId && (!course || (!course.published && data.channel !== "centre")))
          return fail("not_found", "This course is not open for admission.", "courseId");
        if (course) {
          // The fee is the course's offer price, never what the form says.
          if (data.totalFee !== course.offerPrice) return fail("invalid", "The course fee changed. Please reload the page.");
          if (data.channel !== "centre" && !requiresAttendance(course) && data.initialPayment < course.offerPrice)
            return fail("invalid", "Online courses need the full fee at registration.");
        }
        if (data.initialPayment > data.totalFee) return fail("invalid", "Payment can't be more than the course fee.");
        if (data.batchId) {
          const batch = store.batches.find((b) => b._id === data.batchId);
          if (!batch) return fail("not_found", "This batch no longer exists.", "batchId");
          if (seatsTaken(store.students, store.enrollments, batch._id) >= batch.capacity)
            return fail("conflict", `${batch.name} is full. Choose another batch.`, "batchId");
        }
        // Website registration: the email (or phone) must be confirmed with the code we sent. Checked last,
        // so a mistake elsewhere on the form doesn't use the code up.
        if (data.channel !== "centre") {
          const code = store.checkRegistrationCode(data.email, data.phone, data.contactCode ?? "");
          if (!code.ok) return code;
        }
        const res = store.registerStudent(data);
        // The browser takes the payment with the form, so nothing is left to pay through checkout.
        return ok({ ...res, paymentPending: false });
      }),

    /** Adds a course to an existing student (staff). */
    enrollStudent: (studentId: string, courseId: string, netFee: number) =>
      run(store, "students.register", () => {
        const e = store.enrollStudent(studentId, courseId, netFee);
        return e ? ok(e) : fail("conflict", "The student is already in this course.");
      }),

    /** Puts a student in a batch for one course (or takes them out with ""). */
    assignBatch: (studentId: string, batchId: string, courseId?: string) => {
      const no = denied(store, "students.edit");
      if (no) return Promise.resolve(no);
      return wrap(store, "students.edit", "assignBatch")(studentId, batchId, courseId);
    },
  };
}

export type EnrollmentService = ReturnType<typeof createBrowserEnrollmentService>;

export function createEnrollmentService(store: Store): EnrollmentService {
  const browser = createBrowserEnrollmentService(store);
  return API_PAYMENTS ? createApiEnrollmentService(store, browser) : browser;
}
