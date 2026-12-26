// 300 students on a normal day: home, a lesson, progress saves, the quiz page and fees, with think time.
// Pass: signed-in reads p95 < 400 ms, writes p95 < 500 ms, under 0.5% errors.
// STUDENTS is a comma list of student logins on the load-test database; each VU signs in once.
import http from "k6/http";
import { sleep } from "k6";
import { BASE, gql, hashOf, json, ok, signIn, students } from "./lib.js";

const STUDENTS = students("neha.joshi@example.com,FETA-2026-001");
const ME = hashOf("ME");
const MY_COURSE = hashOf("MY_COURSE");
const MY_FEES = hashOf("MY_FEES");

export const options = {
  scenarios: {
    students: { executor: "ramping-vus", stages: [{ duration: "30s", target: Number(__ENV.VUS || 300) }, { duration: __ENV.DURATION || "3m", target: Number(__ENV.VUS || 300) }, { duration: "20s", target: 0 }] },
  },
  thresholds: {
    "http_req_duration{kind:read}": ["p(95)<400"],
    "http_req_duration{kind:write}": ["p(95)<500"],
    http_req_failed: ["rate<0.005"],
  },
};

let cookie;
let plan;

export default function () {
  if (!cookie) {
    cookie = signIn(STUDENTS[(__VU - 1) % STUDENTS.length]);
    const me = gql(cookie, ME, {}, "Me").json("data.me") || {};
    const courseId = ((me.enrollments || [])[0] || {}).courseId;
    const lessons = [];
    if (courseId) {
      const c = gql(cookie, MY_COURSE, { courseId }, "MyCourse").json("data.myCourse") || {};
      for (const m of c.modules || []) if (m.access && m.access.unlocked) for (const l of m.lessons || []) lessons.push({ id: l._id, moduleId: m.module._id });
    }
    plan = { courseId, lessons };
  }
  gql(cookie, ME, {}, "Me");
  sleep(2);
  if (plan.courseId) gql(cookie, MY_COURSE, { courseId: plan.courseId }, "MyCourse");
  const lesson = plan.lessons.length ? plan.lessons[Math.floor(Math.random() * plan.lessons.length)] : null;
  if (lesson) {
    const r = http.get(`${BASE}/api/v1/me/lessons/${lesson.id}`, { ...json(cookie), tags: { kind: "read", name: "me/lesson" } });
    if (ok(r, "lesson")) {
      sleep(5);
      for (const pct of [30, 60]) {
        ok(http.put(`${BASE}/api/v1/me/progress/${lesson.id}`, JSON.stringify({ watchedPercent: pct, positionSec: pct * 6 }), { ...json(cookie), tags: { kind: "write", name: "me/progress" } }), "progress");
        sleep(5);
      }
      http.get(`${BASE}/api/v1/me/quizzes/${lesson.moduleId}`, { ...json(cookie), tags: { kind: "read", name: "me/quiz" }, responseCallback: http.expectedStatuses(200, 404) });
    }
  }
  gql(cookie, MY_FEES, {}, "MyFees");
  sleep(3);
}
