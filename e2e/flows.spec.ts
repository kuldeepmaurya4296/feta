import { expect, test, type Page } from "@playwright/test";

/**
 * Main flows, run in a real browser against the built app. Every test starts with empty browser
 * storage, so the seed data from src/data is loaded fresh. Seed sign-ins use the demo password.
 */
const DEMO_PASSWORD = "feta@123";

/** Reads the newest demo code shown in a toast. */
async function latestDemoCode(page: Page): Promise<string> {
  const toast = page.getByText(/your code is \d{6}/i).last();
  await expect(toast).toBeVisible();
  await page.waitForTimeout(300); // let a just-sent toast replace an older one
  const code = ((await toast.textContent()) ?? "").match(/(\d{6})/)?.[1] ?? "";
  expect(code).toHaveLength(6);
  return code;
}

/** Admin second step: on /login/verify, send the email code and enter it. */
async function passSecondStep(page: Page) {
  await expect(page).toHaveURL(/\/login\/verify/);
  await expect(page.getByText(/your code is \d{6}/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Send code to my email" }).click();
  await page.locator("#verify-code").fill(await latestDemoCode(page));
  await page.getByRole("button", { name: "Verify and continue" }).click();
}

async function signIn(page: Page, id: string, password = DEMO_PASSWORD, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.locator("#login-id").fill(id);
  await page.locator("#login-password").fill(password);
  await page.locator("form button[type=submit]").click();
  if (id.startsWith("admin@")) await passSecondStep(page);
}

/** Fails the test on any uncaught page error. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return () => expect(errors, "page errors").toEqual([]);
}

test("signed-out visitors are sent to sign in, then back to the page they asked for", async ({ page }) => {
  const noErrors = watchErrors(page);
  await page.goto("/student/fees");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent%2Ffees/);

  await page.locator("#login-id").fill("FETA-2026-001");
  await page.locator("#login-password").fill("wrongpass1");
  await page.locator("form button[type=submit]").click();
  await expect(page.getByText(/wrong password/i)).toBeVisible();

  await page.locator("#login-password").fill(DEMO_PASSWORD);
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/student\/fees$/);
  noErrors();
});

test("a student can't open the admin panel", async ({ page }) => {
  await signIn(page, "FETA-2026-001");
  await expect(page).toHaveURL(/\/student$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/student$/);
});

test("front desk sees only what their role allows", async ({ page }) => {
  await signIn(page, "frontdesk@learnatfeta.com");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Enquiries", exact: true })).toBeVisible();
  await expect(page.locator('a[href="/admin/settings"]')).toHaveCount(0);
  await expect(page.locator('a[href="/admin/courses"]')).toHaveCount(0);
  await page.goto("/admin/settings");
  await expect(page.getByText("You don't have access to this page")).toBeVisible();
});

test("one-time code sign-in shows the demo code and rejects a wrong one", async ({ page }) => {
  await page.goto("/login?next=%2Fadmin%2Ffees");
  await page.getByRole("tab", { name: "One-time code" }).click();
  await page.locator("#login-id").fill("admin@learnatfeta.com");
  await page.locator("form button[type=submit]").click();
  const code = await latestDemoCode(page);

  await page.locator("#login-code").fill(code === "000000" ? "111111" : "000000");
  await page.locator("form button[type=submit]").click();
  await expect(page.getByText(/code is not right/i)).toBeVisible();

  await page.locator("#login-code").fill(code);
  await page.locator("form button[type=submit]").click();
  await passSecondStep(page);
  await expect(page).toHaveURL(/\/admin\/fees$/);
});

test("an admin can't open the admin panel until the emailed code is entered", async ({ page }) => {
  const noErrors = watchErrors(page);
  await page.goto("/login?next=%2Fadmin%2Fstudents");
  await page.locator("#login-id").fill("admin@learnatfeta.com");
  await page.locator("#login-password").fill(DEMO_PASSWORD);
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/login\/verify\?next=%2Fadmin%2Fstudents/);

  // Going straight to an admin page sends them back to the code page.
  await page.goto("/admin/fees");
  await expect(page).toHaveURL(/\/login\/verify\?next=%2Fadmin%2Ffees/);

  await page.getByRole("button", { name: "Send code to my email" }).click();
  const code = await latestDemoCode(page);
  await page.locator("#verify-code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.locator("#verify-error")).toContainText(/code is not right/i);

  await page.locator("#verify-code").fill(code);
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/admin\/fees$/);
  noErrors();
});

test("front desk signs in without the admin code", async ({ page }) => {
  await signIn(page, "frontdesk@learnatfeta.com");
  await expect(page).toHaveURL(/\/admin$/);
});

test("home page quick enrol needs an email and the emailed code", async ({ page }) => {
  const noErrors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Apply for Next Batch" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Full Name").fill("Quick Student");
  await form.getByLabel("Phone Number").fill("9123409876");
  await form.getByLabel("City").fill("Pune");
  await form.locator("#qe-consent").check();
  await form.getByRole("button", { name: "Confirm Registration" }).click();
  await expect(form.locator("#quick-email")).toBeFocused();

  await form.locator("#quick-email").fill("quick.student@example.com");
  await form.getByRole("button", { name: "Confirm Registration" }).click();
  await page.getByRole("button", { name: "Send code by Email" }).click();
  await page.locator("#reg-code").fill(await latestDemoCode(page));
  await page.getByRole("button", { name: "Confirm Admission" }).click();
  await expect(page.getByText(/Admission confirmed! Roll No: FETA-/)).toBeVisible();
  noErrors();
});

test("website registration needs consent and the emailed code, then signs the new student in", async ({ page }) => {
  const noErrors = watchErrors(page);
  await page.goto("/register");
  await page.getByLabel("Full Name").fill("Test Student");
  await page.locator("#reg-phone").fill("9123456780");
  await page.locator("input[type=email]").first().fill("test.student@example.com");
  await page.locator("form button[type=submit]").click();
  await expect(page.locator("#reg-consent-error")).toBeVisible();

  await page.locator("#reg-consent").check();
  await page.locator("form button[type=submit]").click();

  // The account is created only with the code sent to the email.
  await page.getByRole("button", { name: "Send code by Email" }).click();
  const code = await latestDemoCode(page);
  await page.locator("#reg-code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirm & Generate Roll No" }).click();
  await expect(page.locator("#reg-code-error")).toContainText(/code is not right/i);
  await page.locator("#reg-code").fill(code);
  await page.getByRole("button", { name: "Confirm & Generate Roll No" }).click();
  await expect(page.getByText(/Roll No: FETA-/).first()).toBeVisible();

  await page.goto("/student/profile");
  await expect(page).toHaveURL(/\/student\/profile$/);
  await expect(page.locator("main").getByText("Test Student", { exact: true }).first()).toBeVisible();
  noErrors();
});

test("a student buys a recorded course with a coupon; the price comes from the course", async ({ page }) => {
  const noErrors = watchErrors(page);
  await signIn(page, "FETA-2026-002");
  await expect(page).toHaveURL(/\/student$/);
  await page.goto("/student/explore/course_03_expert_online");
  await page.getByRole("button", { name: /Enroll & pay full fee/ }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Enter coupon code").fill("NOTACODE");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/not valid|doesn't exist|no such/i).first()).toBeVisible();

  await dialog.getByPlaceholder("Enter coupon code").fill("FETA20");
  await dialog.getByRole("button", { name: "Apply" }).click();
  // ₹12,999 less 20% = ₹10,399
  await expect(dialog.getByRole("button", { name: /Complete Purchase · ₹10,399/ })).toBeVisible();
  await dialog.getByRole("button", { name: /Complete Purchase/ }).click();
  await page.getByRole("button", { name: "Pay & Unlock" }).click();

  await page.goto("/student/fees");
  await expect(page.getByText("₹10,399").first()).toBeVisible();
  noErrors();
});

/** Marks every lesson of a module done for a student in the saved browser data, then reloads. */
async function finishLessons(page: Page, studentId: string, moduleId: string) {
  await page.evaluate(
    ({ studentId, moduleId }) => {
      const key = "feta_lms_state_v17";
      const state = JSON.parse(localStorage.getItem(key) || "{}");
      const now = new Date().toISOString();
      for (const l of state.lessons.filter((x: { moduleId: string }) => x.moduleId === moduleId)) {
        state.lessonProgress = state.lessonProgress.filter((p: { studentId: string; lessonId: string }) => !(p.studentId === studentId && p.lessonId === l._id));
        state.lessonProgress.push({ _id: `lp_${l._id}`, studentId, lessonId: l._id, watchedPercent: 100, completedSteps: [], completedAt: now, updatedAt: now });
      }
      localStorage.setItem(key, JSON.stringify(state));
    },
    { studentId, moduleId }
  );
  await page.reload();
}

/** Answers every question with the option at `pick`, then submits. */
async function takeQuiz(page: Page, pick: (i: number) => number) {
  await page.getByRole("button", { name: /Start (new attempt|quiz)/ }).click();
  for (let i = 0; ; i++) {
    await page.locator("button[aria-pressed]").nth(pick(i)).click();
    const next = page.getByRole("button", { name: "Next Question" });
    if (await next.isVisible()) await next.click();
    else break;
  }
  await page.getByRole("button", { name: "Submit Quiz" }).click();
  await page.getByRole("button", { name: "Submit Answers" }).click();
}

test("quiz: a failed attempt hides the answers; passing shows them and unlocks the next module", async ({ page }) => {
  const noErrors = watchErrors(page);
  await signIn(page, "FETA-2026-005");
  await expect(page).toHaveURL(/\/student$/);
  await page.goto("/student/quiz/mod_c1_1");
  await expect(page.getByText("Quiz locked")).toBeVisible();
  await finishLessons(page, "stu_05", "mod_c1_1");

  // Every seed answer is the first option, so the second one always fails.
  await takeQuiz(page, () => 1);
  await expect(page.getByText("NEEDS RETRY", { exact: true })).toBeVisible();
  await expect(page.getByText(/Correct:/)).toHaveCount(0);
  await expect(page.getByText(/open once you pass/i)).toBeVisible();

  await page.getByRole("button", { name: "Retry Quiz" }).click();
  await takeQuiz(page, () => 0);
  await expect(page.getByText("PASSED", { exact: true })).toBeVisible();
  await expect(page.getByText(/Unlocked:/).first()).toBeVisible();
  noErrors();
});

test("contact form enquiry reaches the admin's enquiry list", async ({ page }) => {
  await page.goto("/contact");
  await page.locator("#c-name").fill("Enquiry Person");
  await page.locator("#c-phone").fill("9876543299");
  await page.locator("#c-msg").fill("Please call me about the weekend batch.");
  await page.getByRole("button", { name: /Submit Enquiry/ }).click();
  await expect(page.getByRole("button", { name: "Send Another Message" })).toBeVisible();

  await signIn(page, "admin@learnatfeta.com", DEMO_PASSWORD, "/admin/enquiries");
  await expect(page).toHaveURL(/\/admin\/enquiries$/);
  await expect(page.getByText("Enquiry Person").first()).toBeVisible();
});

test("a refund can't be more than what was paid", async ({ page }) => {
  await signIn(page, "admin@learnatfeta.com", DEMO_PASSWORD, "/admin/fees");
  await expect(page).toHaveURL(/\/admin\/fees$/);
  await page.locator("button[aria-label^='Refund']").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#refund-amount").fill("99999999");
  await dialog.locator("#refund-reason").fill("Test refund");
  await dialog.getByRole("button", { name: "Record refund" }).click();
  await expect(dialog.getByText(/more than|at most|only/i).first()).toBeVisible();

  await dialog.locator("#refund-amount").fill("500");
  await dialog.getByRole("button", { name: "Record refund" }).click();
  await expect(page.getByText(/Refund .* recorded/).first()).toBeVisible();
  await expect(page.getByText("₹500 refunded").first()).toBeVisible();
});
