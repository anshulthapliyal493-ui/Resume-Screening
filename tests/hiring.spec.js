import { expect, test } from "@playwright/test";
import { file, mockGeminiScreening } from "./fixtures.mjs";

const raterPosting = "We need a rater who can perform calibration and document evaluation decisions for Gemini results.";
const writerPosting = "We need a writer who can produce editorial guidance and revise examples for clarity and accuracy.";

test.beforeEach(async ({ page }) => {
  await mockGeminiScreening(page);
});

async function createProject(page, name, products = ["Google Gemini"]) {
  await page.getByRole("link", { name: "New process" }).click();
  await page.getByLabel("Project name").fill(name);
  for (const product of products) await page.getByRole("checkbox", { name: product }).check();
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

async function setCriterion(page, name, terms) {
  const remove = page.getByRole("button", { name: /^Remove criterion/ });
  for (let count = await remove.count(); count > 1; count--) {
    await remove.last().click();
    await expect(remove).toHaveCount(count - 1);
  }
  await page.getByLabel("Criterion name").first().fill(name);
  await page.getByLabel("Evidence terms").first().fill(terms);
  await page.getByLabel("Weight (%)").first().fill("100");
}

async function createRole(page, name, posting, criterion, terms) {
  await page.getByRole("link", { name: "Add role" }).click();
  await page.getByLabel("Role name").fill(name);
  await page.getByLabel("Job description").fill(posting);
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await setCriterion(page, criterion, terms);
  await page.getByRole("button", { name: "Save role" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

async function submitResumes(page, files) {
  await expect(page.getByRole("heading", { name: "Add candidate resumes" })).toBeVisible();
  await expect(page.getByLabel("Job description")).toHaveCount(0);
  await page.locator("#resume-files").setInputFiles(files);
  await expect(page.getByText(`${files.length} / 400 resumes`)).toBeVisible();
  await page.getByRole("button", { name: "Review process" }).click();
  await expect(page.getByRole("heading", { name: "Scorecard comparison" })).toBeVisible();
}

async function expectTop(page, name) {
  const top = page.locator(".shortlist-list li").first();
  await expect(top).toContainText(name);
  await expect(top).toContainText("5.00");
}

test("starts with project setup, supports both products and custom roles, and reuses each role’s saved scorecard", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Hiring projects" })).toBeVisible();
  await createProject(page, "Search Quality", ["Google Gemini", "Google Chrome"]);
  const projectUrl = page.url();
  await expect(page.locator(".product-tags")).toContainText("Google Gemini");
  await expect(page.locator(".product-tags")).toContainText("Google Chrome");

  await createRole(page, "Rater", raterPosting, "Rating accuracy", "calibration");
  const raterUrl = page.url();
  await page.getByText("View job description and criteria", { exact: true }).click();
  await expect(page.getByText(raterPosting, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Search Quality", exact: true }).click();
  await createRole(page, "Editorial Lead", writerPosting, "Writing craft", "editorial");
  const writerUrl = page.url();
  await page.getByRole("link", { name: "Search Quality", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Screening roles" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Rater", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Editorial Lead", exact: true })).toBeVisible();

  const shared = [
    file("Priya.txt", "Ran calibration for reviewer teams and analyzed benchmark results."),
    file("Sam.txt", "Wrote the editorial guidelines and edited support copy."),
  ];
  await page.getByRole("link", { name: "Screen resumes for Rater" }).click();
  await submitResumes(page, shared);
  await expectTop(page, "Priya");
  await page.getByRole("link", { name: "Back to Rater" }).click();
  await expect(page).toHaveURL(raterUrl);
  await page.getByRole("link", { name: "Screen resumes", exact: true }).click();
  await submitResumes(page, [file("Devika.txt", "Led weekly calibration for the answer quality team.")]);
  await expectTop(page, "Devika");

  await page.goto(writerUrl);
  await expect(page.getByText("No batches yet.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Screen resumes", exact: true }).click();
  await submitResumes(page, shared);
  await expectTop(page, "Sam");

  await page.goto(raterUrl);
  await expect(page.getByRole("region", { name: "Screening history" }).locator(".process-row")).toHaveCount(2);
  await page.goto(projectUrl);
  await expect(page.locator(".role-card")).toHaveCount(2);
});

test("keeps existing batch criteria after a role edit and uses the new criteria for future batches", async ({ page }) => {
  await page.goto("/");
  await createProject(page, "Gemini Evaluation");
  await createRole(page, "Reviewer", raterPosting, "Calibration", "calibration");
  const roleUrl = page.url();
  const files = [
    file("Rae.txt", "Led calibration for a review team and tracked results weekly."),
    file("Lee.txt", "Created a documentation standard and wrote reference materials."),
  ];
  await page.getByRole("link", { name: "Screen resumes", exact: true }).click();
  await submitResumes(page, files);
  await expectTop(page, "Rae");
  const batchUrl = page.url();
  await page.getByRole("link", { name: "Back to Reviewer" }).click();
  await page.getByRole("link", { name: "Edit role" }).click();
  await expect(page.getByLabel("Job description")).toHaveValue(raterPosting);
  await page.getByLabel("Job description").fill("We need a reviewer who can write documentation and maintain reference materials for the project.");
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await expect(page.getByLabel("Evidence terms")).toHaveValue("calibration");
  await setCriterion(page, "Documentation", "documentation");
  await page.getByRole("button", { name: "Save role" }).click();
  await expect(page).toHaveURL(roleUrl);
  await page.getByRole("link", { name: "Screen resumes", exact: true }).click();
  await submitResumes(page, files);
  await expectTop(page, "Lee");

  await page.goto(batchUrl);
  await expectTop(page, "Rae");
  await page.getByRole("button", { name: "Revise batch", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revise batch" }).click();
  await expect(page.getByRole("heading", { name: "Add candidate resumes" })).toBeVisible();
  await expect(page.getByLabel("Job description")).toHaveCount(0);
  await page.getByRole("button", { name: "Review process" }).click();
  await expectTop(page, "Rae");
  await page.getByRole("button", { name: /Rae/ }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Calibration" })).toBeVisible();
});

test("validates project details, allows another product, and keeps role names local to their project", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New process" }).click();
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("alert")).toContainText("Enter a project name");
  await page.getByLabel("Project name").fill("Custom review");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("alert")).toContainText("Choose a Google product");
  await page.getByLabel(/Other product/).fill("Google Maps");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.locator(".product-tags")).toContainText("Google Maps");
  await page.getByRole("link", { name: "Edit project" }).click();
  await page.getByLabel("Project name").fill("Maps Review");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByRole("heading", { name: "Maps Review", exact: true })).toBeVisible();
  await createRole(page, "Reviewer", raterPosting, "Rating accuracy", "calibration");
  await page.getByRole("link", { name: "Maps Review", exact: true }).click();
  await page.getByRole("link", { name: "Add role" }).click();
  await page.getByLabel("Role name").fill("reviewer");
  await page.getByLabel("Job description").fill(raterPosting);
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await page.getByRole("button", { name: "Save role" }).click();
  await expect(page.getByRole("alert")).toContainText("already exists in the project");
  await page.getByRole("link", { name: "Workspace", exact: true }).click();
  await createProject(page, "Chrome Review", ["Google Chrome"]);
  await createRole(page, "Reviewer", writerPosting, "Documentation", "editorial");
  await expect(page.getByRole("heading", { name: "Reviewer", exact: true })).toBeVisible();
});

test("upgrades existing browser data and keeps original standalone resumes and screenings accessible", async ({ page }) => {
  await page.route("**/storage-fixture.html", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Storage fixture</title>" }));
  await page.goto("/storage-fixture.html");
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("fieldnote-screening", 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        const old = database.createObjectStore("projects", { keyPath: "id" });
        const files = database.createObjectStore("files", { keyPath: "id" });
        files.createIndex("projectId", "projectId");
        old.put({
          id: "legacy-review", title: "Earlier standalone screening", description: "Prior job description for a reviewer role.",
          outputLanguage: "en", language: "en", criteria: [{ name: "Evidence", weight: 100, terms: "review" }],
          resumes: [{ id: "legacy-file", name: "Avery", filename: "Avery.txt" }], step: 2, updatedAt: Date.now(), results: null,
        });
        files.put({ id: "legacy-file", projectId: "legacy-review", blob: new Blob(["Weekly review for a team."], { type: "text/plain" }), text: "Weekly review for a team." });
      };
      request.onsuccess = () => { request.result.close(); resolve(); };
      request.onerror = () => reject(request.error);
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Previous screenings" })).toBeVisible();
  await page.getByRole("link", { name: "Earlier standalone screening", exact: true }).click();
  await expect(page.getByText("1 / 400 resumes")).toBeVisible();
  await page.getByRole("button", { name: "Review process" }).click();
  await expectTop(page, "Avery");
  await page.getByRole("button", { name: /Avery/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resume" }).click();
  expect((await download).suggestedFilename()).toBe("Avery.txt");
});
