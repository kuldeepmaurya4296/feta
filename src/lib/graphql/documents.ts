/**
 * The only GraphQL queries the app sends (05-graphql-api.md §4 "Persisted operations"). The browser sends the
 * sha256 of the text, not the text, and Production accepts nothing else. Change a query → change its `hash`
 * (`node -e "console.log(require('crypto').createHash('sha256').update(TEXT).digest('hex'))"`); the unit
 * test `graphql-documents.test.ts` fails until they match, so a stale hash never ships.
 *
 * In place of GraphQL Code Generator: three small queries don't need a build step, and the result types live
 * in `src/services/graphql.ts` next to the code that reads them.
 */

export interface PersistedDocument {
  name: string;
  hash: string;
  text: string;
}

export const MY_FEES: PersistedDocument = {
  name: "MyFees",
  hash: "47ecec3f91b0066dc1c06e28d8b75e8d6632edbc93291e907b07881fb0c2e87f",
  text: `query MyFees {
  myFees {
    totalCourseFee
    paid
    due
    courses { courseId enrollmentId netFee paid due status course { _id title format } }
    payments { _id receiptNo studentId courseId enrollmentId category channel status amount mode referenceId note paidAt createdAt refunded }
    refunds { _id refundNo paymentId studentId courseId amount mode reason referenceId refundedAt createdAt }
  }
}`,
};

export const MY_COURSE: PersistedDocument = {
  name: "MyCourse",
  hash: "8e3c439db27653e784f5f08ed5aa90bf9776c99e7d816165e0fe50c26e55649d",
  text: `query MyCourse($courseId: ID!) {
  myCourse(courseId: $courseId) {
    courseId
    course { _id title format }
    completedLessons
    totalLessons
    progressPercent
    modules {
      module { _id title order dayRange unlockRule }
      access { unlocked reason }
      lessons { _id title order dayNumber completed bookmarked hasPractical }
      quiz { questionCount passingScore timeLimitMinutes maxAttempts allowed reason blockedBy passed attemptsUsed attemptsLeft best }
      practicals { lessonId status dueDate late }
    }
  }
}`,
};

export const ME: PersistedDocument = {
  name: "Me",
  hash: "8ed9a136b7063ab21e15b2604d9889c135647d009e7414320da2465dce65ea7c",
  text: `query Me {
  me {
    student { _id name rollNo email phone city photoUrl status joinedAt }
    enrollments { _id courseId batchId enrolledAt completedLessons totalLessons progressPercent course { _id title format slug } }
    feePaid
    feeDue
    certificates { _id certificateNo courseId issuedAt verifyCode grade }
  }
}`,
};

export const BATCH: PersistedDocument = {
  name: "Batch",
  hash: "0a555be6d7bbd67bee51b9a97b046fda664515b9eda2730a5d42b23cb6297475",
  text: `query Batch($id: ID!, $from: String!, $to: String!) {
  batch(id: $id) {
    batch { _id name code startDate endDate timing capacity status mode assignedCourseIds holidays }
    students { _id name rollNo status attendancePercent }
    liveSessions { _id title courseId startAt endAt finalizedAt }
    notices { _id title type createdAt }
    attendanceGrid(from: $from, to: $to) { studentId date status }
  }
}`,
};

export const DASHBOARD: PersistedDocument = {
  name: "Dashboard",
  hash: "8e3010cb11d6d47f618e4943d7820626355914073bca9fe3533e5c19b2430b1a",
  text: `query Dashboard {
  dashboard { activeStudents activeBatches newEnquiries followUpsDue openPrivacyRequests pendingPracticals openTickets liveClassesNext24h todayAttendancePercent collectedThisMonth refundedThisMonth }
}`,
};

export const STUDENT_360: PersistedDocument = {
  name: "Student360",
  hash: "4d909c288dc70ba43038ec5bb089a1c28abc0293af8062f7afd415d9101c6d62",
  text: `query Student360($id: ID!) {
  student(id: $id) {
    student { _id name rollNo status email phone city joinedAt }
    courses { courseId title batchId lessonsDone lessonsTotal attendancePercent netFee paid due certificateNo }
    quizAttempts pendingPracticals openTickets
  }
}`,
};

export const REPORT: PersistedDocument = {
  name: "Report",
  hash: "93c4273c6541eee81ab22119cfc80fb3fd34b2d0dc8d6eecfe87435430ab8556",
  text: `query Report($name: String!, $from: String, $to: String) {
  report(name: $name, from: $from, to: $to) { name from to headers rows }
}`,
};

export const PERSISTED_DOCUMENTS: readonly PersistedDocument[] = [MY_FEES, MY_COURSE, ME, BATCH, DASHBOARD, STUDENT_360, REPORT];
