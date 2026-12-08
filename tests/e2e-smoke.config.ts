// Playwright E2E Smoke Configuration for FETA LMS
// Run after installing @playwright/test: npx playwright test

export const e2eConfig = {
  baseURL: "http://localhost:3000",
  routes: [
    "/",
    "/courses",
    "/courses/course_03_expert",
    "/register",
    "/login",
    "/student",
    "/student/courses",
    "/student/explore",
    "/student/learn/course_03_expert",
    "/student/attendance",
    "/student/fees",
    "/student/profile",
    "/student/support",
    "/admin",
    "/admin/batches",
    "/admin/students",
    "/admin/attendance",
    "/admin/fees",
    "/admin/courses",
    "/admin/assessments",
    "/admin/guest-lectures",
    "/admin/website",
  ],
};
