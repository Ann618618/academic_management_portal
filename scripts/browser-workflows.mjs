import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const base = process.env.FRONTEND_URL || "http://localhost:5173";
const out = path.resolve(process.env.EVIDENCE_DIR || "browser-evidence");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const checks = [],
  errors = [],
  httpErrors = [];
let current = "startup";
async function check(name, fn) {
  current = name;
  await fn();
  checks.push(name);
  console.log("PASS " + name);
}
async function login(username, password) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) =>
    errors.push({ page: page.url(), error: e.message }),
  );
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("/auth/check-identity"))
      httpErrors.push({ page: page.url(), url: r.url(), status: r.status() });
  });
  await page.goto(base + "/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.locator("button[type=submit]").click();
  await page.waitForURL("**/dashboard");
  await page.getByRole("heading", { name: "Dashboard", exact: true }).waitFor();
  return { context, page };
}
async function visit(page, route) {
  await page.goto(base + route);
  await page.waitForLoadState("networkidle");
  assert.equal(new URL(page.url()).pathname, route);
  assert.ok((await page.locator("main,body").first().innerText()).length > 40);
}
async function selectMui(page, label, text) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: text, exact: true }).click();
}
try {
  const staff = await login("alexwong", "alexwong123!"),
    student = await login("tmchan", "tmchan123!");
  await check(
    "Both demo roles sign in without a frontend .env and survive reload",
    async () => {
      for (const p of [staff.page, student.page]) {
        await p.reload();
        await p
          .getByRole("heading", { name: "Dashboard", exact: true })
          .waitFor();
      }
    },
  );
  for (const route of [
    "/profile-staff",
    "/student-profiles",
    "/student-enrollment",
    "/courses-programs-management",
    "/account-creation",
    "/issue-time-tickets",
    "/process-requests",
    "/release-grade",
    "/courses-catalog",
    "/staff-list",
    "/department/1",
    "/password-change",
  ])
    await check("Staff page " + route, () => visit(staff.page, route));
  for (const route of [
    "/profile-student",
    "/submit-requests",
    "/register-courses",
    "/academic-progress",
    "/courses-catalog",
    "/staff-list",
    "/department/1",
    "/password-change",
  ])
    await check("Student page " + route, () => visit(student.page, route));
  await check("Staff searches and saves a seeded student profile", async () => {
    await visit(staff.page, "/student-profiles");
    await staff.page.getByPlaceholder("Search students").fill("tmchan");
    await staff.page
      .getByRole("button", { name: "Edit Chan Tai Man", exact: true })
      .click();
    await staff.page
      .getByLabel("Phone number", { exact: true })
      .fill("+852 60001122");
    await staff.page
      .getByRole("button", { name: "Save student profile", exact: true })
      .click();
    await staff.page
      .getByText("Student profile saved successfully.", { exact: true })
      .waitFor();
    await staff.page.screenshot({
      path: path.join(out, "staff-profile.png"),
      fullPage: true,
    });
  });
  for (const [role, page, route] of [
    ["Staff", staff.page, "/profile-staff"],
    ["Student", student.page, "/profile-student"],
  ])
    await check(role + " saves own profile", async () => {
      await visit(page, route);
      await page
        .getByLabel("Phone Number", { exact: true })
        .fill("+852 61234567");
      await page.getByRole("button", { name: /Save/ }).click();
      await page.getByText(/Profile updated successfully/i).waitFor();
    });
  await check(
    "Student registers and then deregisters an ungraded course",
    async () => {
      await visit(student.page, "/register-courses");
      const row = student.page.getByRole("row").filter({ hasText: "CS101" });
      await row.locator("input[type=checkbox]").check();
      await student.page.getByRole("button", { name: /Save/ }).click();
      await student.page
        .getByText("Course registration updated successfully!")
        .waitFor();
      await row.locator("input[type=checkbox]").uncheck();
      await student.page.getByRole("button", { name: /Save/ }).click();
      await student.page
        .getByText("Course registration updated successfully!")
        .waitFor();
      await row.locator("input[type=checkbox]").check();
      await student.page.getByRole("button", { name: /Save/ }).click();
      await student.page
        .getByText("Course registration updated successfully!")
        .waitFor();
    },
  );
  await check(
    "Student submits a mitigation request with an attachment",
    async () => {
      await visit(student.page, "/submit-requests");
      await student.page.locator("form select").selectOption("CS101");
      await student.page.locator("form input[type=date]").fill("2026-11-30");
      await student.page
        .getByPlaceholder("Describe the extenuating circumstances...")
        .fill("Synthetic browser test absence");
      await student.page
        .locator("form input[type=file]")
        .setInputFiles({
          name: "evidence.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("%PDF-1.4\nBrowser test fixture"),
        });
      await student.page
        .getByRole("button", { name: "Submit Mitigation Request", exact: true })
        .click();
      await student.page
        .getByText("Mitigation request submitted successfully.", {
          exact: true,
        })
        .waitFor();
    },
  );
  await check(
    "Staff rejects mitigation and Student sees the decision",
    async () => {
      await visit(staff.page, "/process-requests");
      await staff.page
        .getByRole("row")
        .filter({ hasText: "Synthetic browser test absence" })
        .getByRole("button", { name: "Reject", exact: true })
        .click();
      await staff.page
        .getByRole("row")
        .filter({ hasText: "Synthetic browser test absence" })
        .getByText("REJECTED", { exact: false })
        .waitFor();
      await visit(student.page, "/submit-requests");
      await student.page
        .getByRole("row")
        .filter({ hasText: "Synthetic browser test absence" })
        .getByText("REJECTED", { exact: false })
        .waitFor();
    },
  );
  await check(
    "Student submits credit overload; Staff approves it",
    async () => {
      await student.page
        .getByRole("button", { name: /Credit Overload/ })
        .click();
      await student.page
        .getByPlaceholder(
          "Explain why you require additional course credits beyond the standard limit...",
        )
        .fill("Synthetic browser overload");
      await student.page
        .getByRole("button", { name: "Submit Overload Request", exact: true })
        .click();
      await student.page
        .getByText("Credit overload request submitted successfully.", {
          exact: true,
        })
        .waitFor();
      await visit(staff.page, "/process-requests");
      await staff.page.getByRole("button", { name: /Credit Overload/ }).click();
      await staff.page
        .getByRole("row")
        .filter({ hasText: "Synthetic browser overload" })
        .getByRole("button", { name: "Approve", exact: true })
        .click();
      await staff.page
        .getByRole("row")
        .filter({ hasText: "Synthetic browser overload" })
        .getByText("APPROVED", { exact: false })
        .waitFor();
    },
  );
  await check("Student sees overload reviewer name", async () => {
    await visit(student.page, "/submit-requests");
    await student.page.getByRole("button", { name: /Credit Overload/ }).click();
    const row = student.page
      .getByRole("row")
      .filter({ hasText: "Synthetic browser overload" });
    await row.getByText("Dr. Alex Wong", { exact: true }).waitFor();
    await student.page.screenshot({
      path: path.join(out, "requests.png"),
      fullPage: true,
    });
  });
  await check("Staff creates and updates a course through the UI", async () => {
    await visit(staff.page, "/courses-programs-management");
    await staff.page
      .getByRole("textbox", { name: /^Course Code/ })
      .fill("UI101");
    await staff.page
      .getByRole("textbox", { name: /^Course Name/ })
      .fill("Browser Test Course");
    await staff.page
      .getByLabel("Description", { exact: true })
      .fill("Synthetic demonstration course");
    await selectMui(staff.page, "Difficulty", "B1");
    await staff.page.getByRole("spinbutton", { name: /^Credits/ }).fill("3");
    await selectMui(
      staff.page,
      "Offering Department",
      "Department of Computer Science",
    );
    await staff.page
      .getByRole("button", { name: "Create Course", exact: true })
      .click();
    await staff.page.getByText(/Course created successfully/i).waitFor();
    await staff.page
      .getByRole("tab", { name: "Update Courses", exact: true })
      .click();
    await staff.page.locator("#course-select").selectOption("UI101");
    await staff.page
      .locator("input[name=Name]")
      .fill("Browser Test Course Updated");
    await staff.page
      .getByRole("button", { name: /Save|Update Course/ })
      .click();
    await staff.page
      .getByText("Course updated successfully!", { exact: true })
      .waitFor();
  });
  await check(
    "Course catalog finds a newly created unassigned course",
    async () => {
      await visit(student.page, "/courses-catalog");
      await student.page
        .getByText("Browser Test Course Updated", { exact: true })
        .waitFor();
    },
  );
  await check(
    "Assigned Staff publishes a grade; Student sees it and cannot drop it",
    async () => {
      await visit(staff.page, "/release-grade");
      await staff.page.locator("#course-select").selectOption("CS101");
      const row = staff.page
        .getByRole("row")
        .filter({ hasText: "Chan Tai Man" });
      await row.locator("select").selectOption("F");
      await staff.page.getByRole("button", { name: /Save/ }).click();
      await staff.page
        .getByText("Grades published. Students can view them immediately.", {
          exact: true,
        })
        .waitFor();
      await visit(student.page, "/academic-progress");
      await student.page
        .getByRole("button", { name: "DegreeWorks Audit" })
        .click();
      await student.page.getByText("Not passed", { exact: true }).waitFor();
      await student.page.screenshot({
        path: path.join(out, "degree-progress.png"),
        fullPage: true,
      });
      await visit(student.page, "/register-courses");
      const checkbox = student.page
        .getByRole("row")
        .filter({ hasText: "CS101" })
        .locator("input[type=checkbox]");
      assert.equal(await checkbox.isChecked(), true);
      assert.equal(await checkbox.isDisabled(), true);
    },
  );
  await check("Student cannot open Staff management pages", async () => {
    await student.page.goto(base + "/student-profiles");
    await student.page.waitForURL("**/dashboard");
  });
  await check(
    "No page JavaScript errors or unexpected HTTP failures",
    async () => {
      assert.deepEqual(errors, []);
      assert.deepEqual(httpErrors, []);
    },
  );
} catch (error) {
  for (const [i, context] of browser.contexts().entries())
    for (const page of context.pages()) {
      await page.screenshot({
        path: path.join(out, "failure-" + i + ".png"),
        fullPage: true,
      });
      fs.writeFileSync(
        path.join(out, "failure-" + i + ".txt"),
        await page.locator("body").innerText(),
      );
    }
  fs.writeFileSync(path.join(out, "failure.txt"), current + "\n" + error.stack);
  throw error;
} finally {
  fs.writeFileSync(
    path.join(out, "browser-results.json"),
    JSON.stringify(
      {
        date: new Date().toISOString(),
        current,
        passed: checks.length,
        checks,
        errors,
        httpErrors,
      },
      null,
      2,
    ),
  );
  await browser.close();
}
