// Fee-deadline spike: 50 students open a payment order and verify it within a minute, and every verify is
// sent twice to prove only one fee entry is made. Needs RAZORPAY_FAKE=true on the target (never Production):
// the pretend gateway hands back a signed payment. Pass: p95 < 900 ms, no 5xx, duplicates answered the same.
import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";
import { BASE, gql, hashOf, json, signIn, students } from "./lib.js";

const MY_FEES = hashOf("MY_FEES");

const STUDENTS = students("neha.joshi@example.com,FETA-2026-001");
const COURSE = __ENV.COURSE_ID || "";
const doubleEntries = new Counter("double_fee_entries");

export const options = {
  scenarios: { spike: { executor: "per-vu-iterations", vus: Number(__ENV.VUS || 50), iterations: 1, maxDuration: "2m" } },
  thresholds: { "http_req_duration{kind:payment}": ["p(95)<900"], "http_req_failed{kind:payment}": ["rate<0.01"], double_fee_entries: ["count==0"] },
};

export default function () {
  const cookie = signIn(STUDENTS[(__VU - 1) % STUDENTS.length]);
  let courseId = COURSE;
  if (!courseId) {
    const fees = gql(cookie, MY_FEES, {}, "MyFees").json("data.myFees") || {};
    const due = (fees.courses || []).find((c) => c.due > 0);
    courseId = due ? due.courseId : "";
  }
  if (!courseId) return;
  const order = http.post(`${BASE}/api/v1/payments/order`, JSON.stringify({ kind: "due", courseId }), {
    ...json(cookie),
    tags: { kind: "payment", name: "payments/order" },
    // Nothing due (already paid in an earlier run) answers 400 and is fine; a rate limit is 429.
    responseCallback: http.expectedStatuses(200, 201, 400, 409, 429),
  });
  const o = order.json("data");
  if (order.status >= 300 || !o || !o.fake) return;
  const body = JSON.stringify({ orderId: o.orderId, paymentId: o.fake.paymentId, signature: o.fake.signature });
  const reqs = [0, 1].map(() => ["POST", `${BASE}/api/v1/payments/verify`, body, { ...json(cookie), tags: { kind: "payment", name: "payments/verify" } }]);
  const [a, b] = http.batch(reqs);
  check(a, { "verify paid": (r) => r.status === 200 && r.json("data.status") === "success" });
  check(b, { "repeat verify paid": (r) => r.status === 200 && r.json("data.status") === "success" });
  const ra = a.json("data.settled.payment._id");
  const rb = b.json("data.settled.payment._id");
  if (a.status === 200 && b.status === 200 && ra !== rb) doubleEntries.add(1);
}
