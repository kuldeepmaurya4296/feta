// Staff at work: the front desk and trainers open the dashboard, a batch, a student and a report.
// Admins need the email code, so this uses front desk and trainer logins. Pass: p95 < 400 ms.
import { sleep } from "k6";
import http from "k6/http";
import { BASE, gql, hashOf, indiaDay, json, list, ok, signIn } from "./lib.js";

const STAFF = list("STAFF", "frontdesk@learnatfeta.com,abdul.quadir@feta.example,rohit.verma@feta.example");
const DASHBOARD = hashOf("DASHBOARD");
const BATCH = hashOf("BATCH");
const STUDENT_360 = hashOf("STUDENT_360");
const REPORT = hashOf("REPORT");

export const options = {
  scenarios: { staff: { executor: "constant-vus", vus: Number(__ENV.VUS || 10), duration: __ENV.DURATION || "3m" } },
  thresholds: { "http_req_duration{kind:read}": ["p(95)<400"], http_req_failed: ["rate<0.005"] },
};

let cookie;
let ids;

export default function () {
  if (!cookie) {
    const login = STAFF[(__VU - 1) % STAFF.length];
    cookie = signIn(login);
    const people = http.get(`${BASE}/api/v1/admin/people`, { ...json(cookie), tags: { kind: "read", name: "admin/people" } });
    const room = http.get(`${BASE}/api/v1/admin/classroom`, { ...json(cookie), tags: { kind: "read", name: "admin/classroom" } });
    ok(people, "admin/people");
    ok(room, "admin/classroom");
    ids = {
      students: (people.json("data.students") || []).map((x) => x._id),
      batches: (room.json("data.batches") || []).map((x) => x._id),
      frontDesk: login.startsWith("frontdesk"),
    };
  }
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  gql(cookie, DASHBOARD, {}, "Dashboard");
  sleep(3);
  if (ids.batches.length) gql(cookie, BATCH, { id: any(ids.batches), from: indiaDay(30), to: indiaDay() }, "Batch");
  sleep(3);
  if (ids.students.length) gql(cookie, STUDENT_360, { id: any(ids.students) }, "Student360");
  sleep(3);
  // Only trainers (and admins) run live classes; the front desk is refused on purpose.
  if (!ids.frontDesk) ok(http.get(`${BASE}/api/v1/live-sessions`, { ...json(cookie), tags: { kind: "read", name: "live-sessions" } }), "live-sessions");
  gql(cookie, REPORT, { name: "admissions" }, "Report");
  sleep(5);
}
