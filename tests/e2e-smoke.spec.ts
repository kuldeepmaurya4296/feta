/**
 * FETA LMS E2E Smoke Test Checklist (Playwright-compatible)
 * Usage (with @playwright/test installed and `npm run dev` running):
 *   npx playwright test tests/e2e-smoke.spec.ts
 */
import { e2eConfig } from "./e2e-smoke.config";

export interface SmokeScenario {
  name: string;
  route: string;
  assertions: string[];
}

export const fetaSmokeScenarios: SmokeScenario[] = [
  {
    name: "Landing Page Hero & Per-Course Roadmap Switcher",
    route: `${e2eConfig.baseURL}/`,
    assertions: [
      "Hero cycles through Amazon Business Launchpad, Amazon Professional, and Digital Commerce Expert",
      "Roadmap switches cleanly between 30 Days, 60 Days, and 90 Days",
      "Portal & Menu dropdown opens Theme, Sign In, Registration, Student, and Admin links",
    ],
  },
  {
    name: "Offline ₹0 Registration with Capacity & Duplicate Check",
    route: `${e2eConfig.baseURL}/register`,
    assertions: [
      "Offline program pre-selects ₹0 Pay Later plan",
      "Invalid 10-digit phone or duplicate email/phone shows toast error",
      "ConfirmDialog appears before generating Roll Number",
    ],
  },
  {
    name: "Offline vs Online Course Player Behavior",
    route: `${e2eConfig.baseURL}/student/learn/course_03_expert`,
    assertions: [
      "Offline course displays Classroom Notes, Official PDF, and Practical Task without dummy videos",
      "Needs Revision submission displays Faculty Feedback and allows Resubmit",
    ],
  },
  {
    name: "Admin Complete Attendance Register & Assessments",
    route: `${e2eConfig.baseURL}/admin/attendance`,
    assertions: [
      "Defaults to today's date with Day X of N and curriculum topic",
      "Complete Register tab renders multi-date matrix and exports CSV",
    ],
  },
];
