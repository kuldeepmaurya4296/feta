import { describe, expect, test } from "vitest";
import { toCsv } from "@/lib/csv";
import { contentSecurityPolicy, cspHeaderName, securityHeaders } from "@/lib/securityHeaders";

describe("security headers", () => {
  test("the CSP blocks framing, plugins, other sites' scripts and form posts elsewhere", () => {
    const csp = contentSecurityPolicy({ NODE_ENV: "production", VERCEL_ENV: "production" });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline' https:\/\/checkout\.razorpay\.com(;|$)/);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("form-action 'self' https://accounts.google.com");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toMatch(/connect-src[^;]*https:(;| )/);
  });

  test("the R2 endpoint is allowed for uploads; a non-https endpoint is ignored", () => {
    expect(contentSecurityPolicy({ R2_S3_ENDPOINT: "https://files.example.in/x" })).toContain("https://files.example.in");
    expect(contentSecurityPolicy({ R2_S3_ENDPOINT: "http://files.example.in" })).not.toContain("files.example.in");
  });

  test("report-only on Preview, enforced on Production and locally, CSP_MODE overrides", () => {
    expect(cspHeaderName({ VERCEL_ENV: "preview" })).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName({ VERCEL_ENV: "production" })).toBe("Content-Security-Policy");
    expect(cspHeaderName({})).toBe("Content-Security-Policy");
    expect(cspHeaderName({ VERCEL_ENV: "production", CSP_MODE: "report-only" })).toBe("Content-Security-Policy-Report-Only");
  });

  test("HSTS only on Vercel; the other headers always", () => {
    const local = securityHeaders({}).map((h) => h.key);
    expect(local).toEqual(expect.arrayContaining(["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy"]));
    expect(local).not.toContain("Strict-Transport-Security");
    expect(securityHeaders({ VERCEL_ENV: "production" }).find((h) => h.key === "Strict-Transport-Security")?.value).toContain("includeSubDomains");
  });
});

describe("CSV", () => {
  test("cells that would run as a spreadsheet formula get an apostrophe; quotes are doubled", () => {
    const csv = toCsv(["Name", "Amount"], [["=SUM(A1)", 5], ["+1", -3], ["@x", 0], ['say "hi"', null]]);
    expect(csv.split("\n")).toEqual(['"Name","Amount"', `"'=SUM(A1)","5"`, `"'+1","-3"`, `"'@x","0"`, '"say ""hi""",""']);
  });
});
