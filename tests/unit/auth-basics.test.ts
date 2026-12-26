import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { isCommonPassword } from "@/server/auth/common-passwords";
import { isBreachedPassword } from "@/server/auth/password";
import { maskIdentifier } from "@/server/auth/events";
import { parseIdentifier } from "@/server/auth/identifiers";
import { portalDecision } from "@/lib/portalAccess";
import { passwordSchema } from "@/lib/schemas/auth";

describe("parseIdentifier", () => {
  test("emails are trimmed and lowercased", () => {
    expect(parseIdentifier("  Zoya.Khan@Example.COM ")).toEqual({ kind: "email", value: "zoya.khan@example.com" });
  });

  test("Indian mobiles become 10 digits, with or without +91, spaces or dashes", () => {
    expect(parseIdentifier("98765 43210")).toEqual({ kind: "phone", value: "9876543210" });
    expect(parseIdentifier("+91 98765-43210")).toEqual({ kind: "phone", value: "9876543210" });
    expect(parseIdentifier("09876543210")).toEqual({ kind: "phone", value: "9876543210" });
  });

  test("roll numbers are uppercased", () => {
    expect(parseIdentifier("feta-2026-0001")).toEqual({ kind: "roll", value: "FETA-2026-0001" });
  });

  test("junk, empty, over-long and operator-looking input is refused", () => {
    for (const bad of ["", "   ", "a@b", "x".repeat(121), '{"$gt":""}', "abc", "1234567890$", "<script>"]) {
      expect(parseIdentifier(bad), bad).toBeNull();
    }
  });

  test("a 10-digit number not starting 6–9 is not a mobile", () => {
    expect(parseIdentifier("1234567890")).toEqual({ kind: "roll", value: "1234567890" });
  });
});

describe("common passwords", () => {
  test("well-known passwords are refused, case-insensitively", () => {
    expect(isCommonPassword("password1")).toBe(true);
    expect(isCommonPassword("PASSWORD1")).toBe(true);
    expect(isCommonPassword("feta@123")).toBe(true);
  });

  test("an unusual password passes", () => {
    expect(isCommonPassword("blue-mango-tractor-42")).toBe(false);
  });

  test("common passwords with only letters or only digits are refused too", () => {
    for (const p of ["password", "12345678", "iloveyou", "qwertyuiop"]) expect(isCommonPassword(p)).toBe(true);
  });

  test("HIBP breached-password check sends only 5 hash chars and fails open on error", async () => {
    const sha1 = createHash("sha1").update("hunter2-breached").digest("hex").toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);
    let requestedUrl = "";
    const mockHit = (async (url: string | URL | Request) => {
      requestedUrl = String(url);
      return new Response(`${suffix}:42\n00000000000000000000000000000000000:0\n`, { status: 200 });
    }) as typeof fetch;

    expect(await isBreachedPassword("hunter2-breached", mockHit)).toBe(true);
    expect(requestedUrl).toBe(`https://api.pwnedpasswords.com/range/${prefix}`);
    expect(await isBreachedPassword("unique-safe-passphrase-99", mockHit)).toBe(false);

    const mockFail = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    expect(await isBreachedPassword("hunter2-breached", mockFail)).toBe(false);
  });
});

describe("password rules (ASVS 5.0 V6.2)", () => {
  test("length matters, not composition: 8 to 128 characters of anything", () => {
    expect(passwordSchema.safeParse("correcthorsebatterystaple").success).toBe(true);
    expect(passwordSchema.safeParse("98271635409").success).toBe(true);
    expect(passwordSchema.safeParse("पासवर्ड-सुरक्षित").success).toBe(true);
    expect(passwordSchema.safeParse("short7!").success).toBe(false);
    expect(passwordSchema.safeParse("x".repeat(129)).success).toBe(false);
  });
});

describe("maskIdentifier", () => {
  test("emails and phones are partly hidden; roll numbers are kept", () => {
    expect(maskIdentifier("Zoya@Example.com")).not.toContain("zoya");
    expect(maskIdentifier("9876543210")).not.toContain("98765");
    expect(maskIdentifier("feta-2026-0001")).toBe("FETA-2026-0001");
  });
});

describe("portalDecision (proxy)", () => {
  const student = { role: "student", status: "active" } as const;
  const admin = { role: "admin", status: "active" } as const;
  const trainer = { role: "trainer", status: "active" } as const;

  test("pages outside the portals are never touched", () => {
    expect(portalDecision("/courses", "", null)).toEqual({ next: true });
    expect(portalDecision("/administrator", "", null)).toEqual({ next: true });
    expect(portalDecision("/login/verify", "", null)).toEqual({ next: true });
  });

  test("signed out or disabled → sign in, keeping where they were going", () => {
    expect(portalDecision("/admin/fees", "?tab=due", null)).toEqual({ next: false, redirect: "/login?next=%2Fadmin%2Ffees%3Ftab%3Ddue" });
    expect(portalDecision("/student", "", { ...student, status: "disabled" })).toMatchObject({ redirect: "/login?next=%2Fstudent" });
  });

  test("an admin without the emailed code goes to the code page", () => {
    expect(portalDecision("/admin", "", { ...admin, secondStepPending: true })).toEqual({ next: false, redirect: "/login/verify?next=%2Fadmin" });
    expect(portalDecision("/admin", "", admin)).toEqual({ next: true });
  });

  test("each person stays in their own portal and their own admin pages", () => {
    expect(portalDecision("/admin", "", student)).toEqual({ next: false, redirect: "/student" });
    expect(portalDecision("/student/courses", "", trainer)).toEqual({ next: false, redirect: "/admin" });
    expect(portalDecision("/admin/settings", "", trainer)).toEqual({ next: false, redirect: "/admin" });
    expect(portalDecision("/student/courses", "", student)).toEqual({ next: true });
  });

  test("a Google sign-up without a profile is sent back with a reason", () => {
    expect(portalDecision("/student", "", { ...student, status: "pending_profile" })).toEqual({ next: false, redirect: "/login?error=profile_incomplete" });
  });
});
