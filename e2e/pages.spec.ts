import { expect, test, type Page } from "@playwright/test";

/**
 * Opens every page for each kind of user, at desktop and phone width, and checks that the page
 * loads without errors and doesn't scroll sideways. Ids come from the seed data in src/data.
 */
const PUBLIC = ["/", "/courses", "/courses/course_01_launchpad", "/contact", "/register", "/login", "/login/verify", "/privacy", "/terms", "/refund-policy", "/verify?code=7KQ-29D"];
const STUDENT = [
  "/student",
  "/student/courses",
  "/student/courses/course_03_expert",
  "/student/learn/course_03_expert",
  "/student/quiz/mod_c3_1",
  "/student/explore",
  "/student/explore/course_01_launchpad",
  "/student/attendance",
  "/student/fees",
  "/student/certificates",
  "/student/library",
  "/student/progress",
  "/student/profile",
  "/student/support",
];
const ADMIN = [
  "/admin",
  "/admin/students",
  "/admin/students/stu_01",
  "/admin/courses",
  "/admin/courses/course_01_launchpad",
  "/admin/batches",
  "/admin/batches/batch_feta_01",
  "/admin/faculty",
  "/admin/faculty/fac_01",
  "/admin/attendance",
  "/admin/fees",
  "/admin/practicals",
  "/admin/assessments",
  "/admin/guest-lectures",
  "/admin/enquiries",
  "/admin/reports",
  "/admin/activity",
  "/admin/website",
  "/admin/settings",
  "/admin/settings?tab=billing",
  "/admin/settings?tab=messages",
  "/admin/settings?tab=staff",
  "/admin/settings?tab=coupons",
  "/admin/settings?tab=privacy",
  "/admin/account",
];
const TRAINER = ["/admin", "/admin/students", "/admin/batches", "/admin/attendance", "/admin/practicals", "/admin/assessments", "/admin/reports", "/admin/account"];
const FRONT_DESK = ["/admin", "/admin/students", "/admin/students/stu_01", "/admin/fees", "/admin/enquiries", "/admin/reports", "/admin/account"];

async function signIn(page: Page, id: string) {
  await page.goto("/login");
  await page.locator("#login-id").fill(id);
  await page.locator("#login-password").fill("feta@123");
  await page.locator("form button[type=submit]").click();
  if (id.startsWith("admin@")) {
    // Admin second step: the demo shows the emailed code in a toast.
    await page.waitForURL(/\/login\/verify/);
    await page.getByRole("button", { name: "Send code to my email" }).click();
    const toast = page.getByText(/your code is \d{6}/i).last();
    await expect(toast).toBeVisible();
    await page.locator("#verify-code").fill(((await toast.textContent()) ?? "").match(/(\d{6})/)?.[1] ?? "");
    await page.getByRole("button", { name: "Verify and continue" }).click();
  }
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function sweep(page: Page, paths: string[]) {
  const problems: string[] = [];
  let current = "";
  page.on("pageerror", (e) => problems.push(`${current}: ${e.message}`));
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of paths) {
      current = `${path} @${width}`;
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("main, body").first()).toBeVisible();
      if (await page.getByText("Couldn't load this").isVisible()) problems.push(`${current}: load error shown`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) problems.push(`${current}: scrolls sideways by ${overflow}px`);
    }
  }
  expect(problems).toEqual([]);
}

test.describe.configure({ timeout: 240_000 });

test("public pages", async ({ page }) => sweep(page, PUBLIC));

test("student pages", async ({ page }) => {
  await signIn(page, "FETA-2026-001");
  await sweep(page, STUDENT);
});

test("admin pages", async ({ page }) => {
  await signIn(page, "admin@learnatfeta.com");
  await sweep(page, ADMIN);
});

test("front desk pages", async ({ page }) => {
  await signIn(page, "frontdesk@learnatfeta.com");
  await sweep(page, FRONT_DESK);
});

test("trainer pages", async ({ page }) => {
  await signIn(page, "abdul.quadir@feta.example");
  await sweep(page, TRAINER);
});
