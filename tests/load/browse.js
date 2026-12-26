// 200 visitors a minute on the home page, the catalogue and course pages. Pass: p95 < 150 ms on cached GETs.
import http from "k6/http";
import { sleep } from "k6";
import { BASE, ok } from "./lib.js";

export const options = {
  scenarios: { visitors: { executor: "constant-arrival-rate", rate: Number(__ENV.RATE || 200), timeUnit: "1m", duration: __ENV.DURATION || "2m", preAllocatedVUs: 20 } },
  thresholds: {
    "http_req_duration{kind:api}": ["p(95)<150"],
    "http_req_duration{kind:page}": ["p(95)<400"],
    http_req_failed: ["rate<0.005"],
  },
};

export function setup() {
  const courses = (http.get(`${BASE}/api/v1/catalogue`).json("data.courses") || []).map((c) => c.slug || c._id);
  return { courses: courses.length ? courses : [""] };
}

export default function (data) {
  ok(http.get(`${BASE}/`, { tags: { kind: "page", name: "home" } }), "home");
  ok(http.get(`${BASE}/api/v1/website`, { tags: { kind: "api", name: "website" } }), "website");
  ok(http.get(`${BASE}/api/v1/catalogue`, { tags: { kind: "api", name: "catalogue" } }), "catalogue");
  const id = data.courses[Math.floor(Math.random() * data.courses.length)];
  if (id) ok(http.get(`${BASE}/api/v1/courses/${id}`, { tags: { kind: "api", name: "course" } }), "course");
  sleep(1);
}
