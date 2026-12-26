// A live class starting: every student in the batch joins within two minutes, drops out once and rejoins,
// then leaves. One VU per student (LOAD_STUDENTS or STUDENTS must all be in the batch).
// setup() signs in a trainer of the batch and schedules a class that is open now.
// Pass: join/leave p95 < 300 ms, no 5xx.
import http from "k6/http";
import { check, fail, sleep } from "k6";
import { BASE, json, ok, signIn, students } from "./lib.js";

const STUDENTS = students("neha.joshi@example.com");
const WINDOW = Number(__ENV.JOIN_WINDOW_SEC || 120);
const TRAINER = __ENV.TRAINER || "rohit.verma@feta.example";

export const options = {
  scenarios: { join: { executor: "per-vu-iterations", vus: STUDENTS.length, iterations: 1, maxDuration: "5m" } },
  thresholds: { "http_req_duration{kind:live}": ["p(95)<300"], "http_req_failed{kind:live}": ["rate<0.005"] },
};

export function setup() {
  const cookie = signIn(TRAINER);
  const now = Date.now();
  const res = http.post(
    `${BASE}/api/v1/live-sessions`,
    JSON.stringify({
      courseId: __ENV.COURSE_ID || "course_02_professional_live",
      batchId: __ENV.BATCH_ID || "batch_feta_live_01",
      title: "Load test class",
      startAt: new Date(now - 60_000).toISOString(),
      endAt: new Date(now + 60 * 60_000).toISOString(),
      joinUrl: "https://meet.example.com/load-test",
    }),
    json(cookie)
  );
  if (res.status !== 201) fail(`could not schedule the class (${res.status})`);
  return { id: res.json("data._id") };
}

export default function (data) {
  const cookie = signIn(STUDENTS[__VU - 1]);
  sleep(Math.random() * WINDOW);
  const join = () => check(http.post(`${BASE}/api/v1/me/live/${data.id}/join`, null, { ...json(cookie), tags: { kind: "live", name: "live join" } }), { "join ok": (r) => r.status === 200 && !!r.json("data.joinUrl") });
  const leave = () => ok(http.post(`${BASE}/api/v1/me/live/${data.id}/leave`, null, { ...json(cookie), tags: { kind: "live", name: "live leave" } }), "leave");
  join();
  sleep(5);
  leave();
  sleep(2);
  join();
  sleep(5);
  leave();
}

export function teardown(data) {
  const cookie = signIn(TRAINER);
  http.del(`${BASE}/api/v1/live-sessions/${data.id}`, null, json(cookie));
}
