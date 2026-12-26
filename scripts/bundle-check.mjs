/**
 * Bundle check (M8), run after `next build` (npm run bundle:check, also in CI):
 * 1. No server code or secret name reaches the browser's JavaScript.
 * 2. The browser JavaScript stays within the budget in bundle-budget.json (raise it on purpose, in review).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), ".next/static/chunks");
const budget = JSON.parse(readFileSync(path.join(process.cwd(), "bundle-budget.json"), "utf8"));
const files = [];
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const full = path.join(d, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (name.endsWith(".js")) files.push(full);
  }
};
walk(dir);

// Names that only server code uses. Finding one in a browser chunk means a server module was bundled for the browser.
const SERVER_MARKERS = [
  "MONGODB_URI", "mongodb+srv", "AUTH_SECRET", "NEXTAUTH_SECRET", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET",
  "R2_SECRET_ACCESS_KEY", "SMTP_PASS", "CRON_SECRET", "GOOGLE_CLIENT_SECRET", "aws4fetch", "nodemailer", "graphql-yoga", "scryptSync",
];
const problems = [];
let total = 0;
let largest = { file: "", size: 0 };
for (const f of files) {
  const text = readFileSync(f, "utf8");
  total += text.length;
  if (text.length > largest.size) largest = { file: path.basename(f), size: text.length };
  for (const m of SERVER_MARKERS) if (text.includes(m)) problems.push(`${path.basename(f)} contains "${m}" (server code in the browser bundle)`);
}
const kb = (n) => `${Math.round(n / 1024)} KB`;
if (total > budget.totalBytes) problems.push(`Browser JavaScript is ${kb(total)}, over the ${kb(budget.totalBytes)} budget.`);
if (largest.size > budget.largestChunkBytes) problems.push(`Largest chunk ${largest.file} is ${kb(largest.size)}, over the ${kb(budget.largestChunkBytes)} budget.`);
console.log(`Browser JavaScript: ${files.length} chunks, ${kb(total)} in all, largest ${kb(largest.size)}.`);
if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("Bundle check passed.");
