import { test } from "vitest";
import assert from "node:assert/strict";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { parseVideoUrl, safeUrl } from "@/lib/utils";
import { validateEmail, validateIndianPhone, validateNumberRange, validateRequired, validateUrl } from "@/lib/validation";

test("sanitizeHtml removes scripts, event handlers, and protocol-relative links", () => {
  const dirty =
    '<p onclick="alert(1)">Hello <strong>FETA</strong><script>alert(1)</script><a href="//evil.com">bad</a><a href="https://feta.in">good</a></p>';
  const clean = sanitizeHtml(dirty);
  assert.equal(clean.includes("<script"), false);
  assert.equal(clean.includes("onclick"), false);
  assert.equal(clean.includes("//evil.com"), false);
  assert.equal(clean.includes("<strong>FETA</strong>"), true);
  assert.equal(clean.includes('href="https://feta.in"'), true);
});

test("safeUrl allows http/https and rejects javascript/data/protocol-relative URLs", () => {
  assert.equal(safeUrl("https://example.com/a.pdf"), "https://example.com/a.pdf");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(safeUrl("//evil.com", { allowRelative: true }), "");
  assert.equal(safeUrl("/courses/123", { allowRelative: true }), "/courses/123");
  assert.equal(safeUrl("blob:https://feta.in/123", { allowBlob: true }), "blob:https://feta.in/123");
});

test("parseVideoUrl parses YouTube/Vimeo and rejects unsafe protocols", () => {
  const yt = parseVideoUrl("https://youtu.be/dQw4w9WgXcQ");
  assert.equal(yt.provider, "youtube");
  assert.equal(yt.embedUrl, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");

  const xss = parseVideoUrl("javascript:alert(1)//youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(xss.embedUrl, "");
  assert.equal(xss.originalUrl, "");
});

test("validation helpers check Indian phone, email, and URL", () => {
  assert.equal(validateIndianPhone("9876543210"), null);
  assert.equal(validateIndianPhone("+91 98765 43210"), null);
  assert.notEqual(validateIndianPhone("12345"), null);

  assert.equal(validateEmail("student@feta.in", true), null);
  assert.notEqual(validateEmail("bad-email", true), null);

  assert.equal(validateUrl("https://canva.com/design/1", true), null);
  assert.notEqual(validateUrl("ftp://example.com", true), null);

  assert.equal(validateRequired("FETA", "Name"), null);
  assert.notEqual(validateRequired("   ", "Name"), null);

  assert.equal(validateNumberRange(75, 0, 100, "Score"), null);
  assert.notEqual(validateNumberRange(120, 0, 100, "Score"), null);
});

test("after sign-in, only in-app pages the role may open are used as the next page", async () => {
  const { homeAfterSignIn } = await import("@/lib/permissions");
  assert.equal(homeAfterSignIn("student", "/student/fees"), "/student/fees");
  assert.equal(homeAfterSignIn("student", "/admin/fees"), "/student");
  assert.equal(homeAfterSignIn("admin", "/admin/fees"), "/admin/fees");
  assert.equal(homeAfterSignIn("front_desk", "/admin/settings"), "/admin");
  assert.equal(homeAfterSignIn("trainer", "/admin/attendance"), "/admin/attendance");
  for (const bad of ["https://evil.example/admin", "//evil.example/admin", "/\\evil.example", "javascript:alert(1)", "", null])
    assert.equal(homeAfterSignIn("admin", bad), "/admin");
});
