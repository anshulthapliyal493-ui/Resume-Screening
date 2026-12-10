import { expect, test } from "@playwright/test";
import { docx, file, legacyDoc, mockGeminiScreening, pdf, scoredReview } from "./fixtures.mjs";

const roleText = "We are hiring a research specialist to conduct user research, interviews, and analytics. The role requires stakeholder communication and documentation.";

async function sampleUploadStep(page) {
  await page.goto("/#/workspace/new");
  await page.getByRole("button", { name: "Try a sample posting" }).click();
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await page.getByRole("button", { name: "Continue to resumes" }).click();
}

async function run(page, timeout = 5000) {
  await page.getByRole("button", { name: "Review process" }).click();
  await expect(page).toHaveURL(/\/report$/, { timeout });
}

async function imageFixture(page, mimeType, secondLine) {
  const base64 = await page.evaluate(({ mimeType, secondLine }) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 330;
    const context = canvas.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "black";
    context.font = "52px Arial";
    context.fillText("Figma and user research", 42, 104);
    context.fillText(secondLine, 42, 198);
    return canvas.toDataURL(mimeType, .95).split(",")[1];
  }, { mimeType, secondLine });
  return Buffer.from(base64, "base64");
}

test("landing navigation, interactive preview, guides, privacy and FAQ", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/#/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Find the signal\s+in every resume/);
  await page.getByRole("button", { name: "Full ranking" }).click();
  await expect(page.locator(".preview-row")).toHaveCount(4);
  await page.getByRole("button", { name: "Interview guide" }).click();
  await expect(page.getByText("What to ask Avery Morgan")).toBeVisible();
  await page.getByRole("link", { name: "How it works", exact: true }).first().click();
  await expect(page).toHaveURL(/#how-it-works$/);
  await page.getByText("Which file formats can I upload?", { exact: true }).click();
  await expect(page.getByText(/Upload PDF, Word/)).toBeVisible();
  await page.getByRole("link", { name: "All guides" }).click();
  await page.getByRole("link", { name: /Write a resume scorecard/ }).click();
  await expect(page.getByRole("heading", { name: "Agree on weights before review" })).toBeVisible();
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await page.getByRole("link", { name: "Open workspace" }).click();
  await expect(page.getByRole("heading", { name: "Your workspace is empty" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("example has a radar chart, searchable ranking, details, exports and interview questions", async ({ page }) => {
  let geminiRequest;
  let attempts = 0;
  await page.route("https://generativelanguage.googleapis.com/**", async route => {
    geminiRequest = route.request();
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({ status: 429, json: { error: { status: "RESOURCE_EXHAUSTED" } } });
      return;
    }
    await route.fulfill({
      json: {
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          summary: "Review the original resume for context.",
          criteria: [0, 1, 2, 3].map(criterionId => ({ criterionId, evidence: [], verify: [] })),
        }) }] } }],
      },
    });
  });
  await page.goto("/#/example");
  await expect(page.getByRole("img", { name: "Candidate scores compared by criterion" })).toBeVisible();
  await expect(page.locator(".shortlist-list li")).toHaveCount(3);
  await page.getByRole("button", { name: "Full ranking" }).click();
  await page.getByRole("combobox", { name: "Sort candidates" }).selectOption("asc");
  await expect(page.getByRole("row").nth(1)).toContainText("Casey Patel");
  const search = page.getByRole("searchbox", { name: "Search candidates" });
  await search.fill("JORDAN");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: "View Jordan Rivera" }).click();
  const panel = page.getByRole("dialog", { name: "Jordan Rivera" });
  await expect(panel.getByText("Matched terms:", { exact: false }).first()).toBeVisible();
  await panel.getByRole("button", { name: "Review evidence with Gemini" }).click();
  const reviewForm = page.getByRole("dialog");
  await reviewForm.getByLabel("Gemini API key").fill("discarded-key");
  await page.keyboard.press("Escape");
  await expect(reviewForm).not.toBeVisible();
  await page.getByRole("button", { name: "View Jordan Rivera" }).click();
  await panel.getByRole("button", { name: "Review evidence with Gemini" }).click();
  await expect(reviewForm.getByLabel("Gemini API key")).toBeEmpty();
  await reviewForm.getByLabel("Gemini API key").fill("test-key");
  await reviewForm.getByRole("button", { name: "Send resume for review" }).click();
  await expect(reviewForm.getByRole("status")).toContainText("quota limit");
  await expect(reviewForm.getByLabel("Gemini API key")).toHaveCount(0);
  await expect(reviewForm.getByRole("button", { name: "Remove saved key" })).toBeVisible();
  await reviewForm.getByRole("button", { name: "Send resume for review" }).click();
  await expect(page.getByText("AI-generated notes may be inaccurate.")).toBeVisible();
  expect(geminiRequest.headers()["x-goog-api-key"]).toBe("test-key");
  expect(geminiRequest.postData()).not.toContain("test-key");
  await reviewForm.getByRole("button", { name: "Back to scorecard" }).click();
  const resumeDownload = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Download resume" }).click();
  expect((await resumeDownload).suggestedFilename()).toBe("Jordan Rivera.txt");
  await page.keyboard.press("Escape");
  await expect(panel).not.toBeVisible();
  await search.fill("Unknown");
  await expect(page.getByText("No candidates match that search.")).toBeVisible();
  await page.getByRole("button", { name: "Interview guide" }).click();
  await expect(page.getByRole("heading", { name: "Questions to ask" })).toHaveCount(3);
  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await csvDownload).suggestedFilename()).toBe("Product Designer-ranking.csv");
});

test("reuses a Gemini key on future visits and lets the reviewer replace or remove it", async ({ page, context }) => {
  const requestKeys = [];
  let revokedKey;
  await context.route("https://generativelanguage.googleapis.com/**", async route => {
    const key = route.request().headers()["x-goog-api-key"];
    requestKeys.push(key);
    if (key === revokedKey) {
      await route.fulfill({
        status: 400,
        json: { error: { details: [{ reason: "API_KEY_INVALID" }] } },
      });
      return;
    }
    await route.fulfill({
      json: {
        candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({
          summary: "Example review.",
          criteria: [0, 1, 2, 3].map(criterionId => ({ criterionId, evidence: [], verify: [] })),
        }) }] } }],
      },
    });
  });

  const openReview = async (tab, candidate) => {
    await tab.getByRole("button", { name: new RegExp(candidate) }).click();
    await tab.getByRole("button", { name: "Review evidence with Gemini" }).click();
  };
  const sendReview = tab => tab.getByRole("button", { name: "Send resume for review" }).click();

  await page.goto("/#/example");
  await openReview(page, "Avery Morgan");
  await page.getByLabel("Gemini API key").fill("first-test-key");
  await sendReview(page);
  await expect(page.getByText("Example review.")).toBeVisible();
  await page.close();

  const nextVisit = await context.newPage();
  await nextVisit.goto("/#/example");
  await openReview(nextVisit, "Jordan Rivera");
  await expect(nextVisit.getByLabel("Gemini API key")).toHaveCount(0);
  expect(requestKeys).toEqual(["first-test-key"]);
  await sendReview(nextVisit);
  await expect(nextVisit.getByText("Example review.")).toBeVisible();
  expect(requestKeys).toEqual(["first-test-key", "first-test-key"]);

  revokedKey = "first-test-key";
  await nextVisit.getByRole("button", { name: "Back to scorecard" }).click();
  await nextVisit.getByRole("button", { name: "Review evidence with Gemini" }).click();
  await sendReview(nextVisit);
  await expect(nextVisit.getByRole("dialog").getByRole("status")).toContainText("Google rejected the API key");
  await expect(nextVisit.getByLabel("Gemini API key")).toBeEmpty();
  await nextVisit.getByLabel("Gemini API key").fill("replacement-test-key");
  await sendReview(nextVisit);
  await expect(nextVisit.getByText("Example review.")).toBeVisible();
  expect(requestKeys).toEqual(["first-test-key", "first-test-key", "first-test-key", "replacement-test-key"]);

  await nextVisit.getByRole("button", { name: "Back to scorecard" }).click();
  await nextVisit.getByRole("button", { name: "Review evidence with Gemini" }).click();
  await nextVisit.getByRole("button", { name: "Remove saved key" }).click();
  await nextVisit.reload();
  await openReview(nextVisit, "Jordan Rivera");
  await expect(nextVisit.getByLabel("Gemini API key")).toBeEmpty();
});

test("persists a real process and its resume across a reload, revises, reruns and deletes it", async ({ page }) => {
  const requests = await mockGeminiScreening(page, input => ({
    review: scoredReview(input, "Gemini evidence saved with the screening."),
  }), { savedKey: false });
  await page.goto("/#/workspace/new");
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await expect(page.getByRole("alert")).toContainText("at least 20 characters");
  await page.getByLabel("Role name").fill("Research lead");
  await page.getByLabel("Job description", { exact: true }).fill(roleText);
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await expect(page.getByRole("heading", { name: "Set your scorecard" })).toBeVisible();
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByRole("button", { name: "Continue to resumes" }).click();
  await expect(page.getByRole("alert")).toContainText("Give every criterion");
  await page.getByRole("button", { name: /^Remove criterion/ }).last().click();
  const weight = page.getByLabel("Weight (%)").first();
  const originalWeight = await weight.inputValue();
  await weight.fill("99");
  await page.getByRole("button", { name: "Continue to resumes" }).click();
  await expect(page.getByRole("alert")).toContainText("Weights must add up to 100%");
  await weight.fill(originalWeight);
  await page.getByRole("button", { name: "Continue to resumes" }).click();
  await page.getByRole("button", { name: "Review process" }).click();
  await expect(page.getByRole("alert")).toContainText("at least one resume");
  const fullText = "Led user research and interviews, analyzed analytics, and wrote documentation for stakeholder communication.";
  await page.locator("#resume-files").setInputFiles([
    file("Alex-Perez.txt", fullText),
    file("Duplicate.txt", fullText),
    file("Bad.exe", "binary"),
    file("Empty.txt", ""),
    file("Unreadable.txt", " !!! "),
    file("Discard.txt", "Different background in finance."),
  ]);
  await expect(page.getByText("2 / 400 resumes")).toBeVisible();
  for (const message of ["Duplicate resume", "Unsupported file type", "This file is empty", "No readable text was found"]) {
    await expect(page.locator(".upload-errors")).toContainText(message);
  }
  await page.getByRole("button", { name: "Remove Discard.txt" }).click();
  await expect(page.getByText("1 / 400 resumes")).toBeVisible();
  await page.getByLabel("Candidate name 1").fill("Alex René Perez");
  await page.getByRole("link", { name: "All processes" }).click();
  await page.getByRole("link", { name: "Research lead", exact: true }).click();
  await expect(page.getByLabel("Candidate name 1")).toHaveValue("Alex René Perez");
  await page.getByRole("button", { name: "Review process" }).click();
  await expect(page.getByLabel("Gemini API key")).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.getByLabel("Gemini API key").fill("test-key");
  await page.getByRole("button", { name: "Start Gemini review" }).click();
  await expect(page).toHaveURL(/\/report$/);
  await expect(page.locator(".shortlist-list")).toContainText("Alex René Perez");
  expect(requests).toHaveLength(1);
  expect(requests[0].apiKey).toBe("test-key");
  expect(requests[0].resumeText.trim()).toBe(fullText);
  expect(requests[0].jobDescription).toBe(roleText);
  await page.reload();
  await page.getByRole("button", { name: /Alex René Perez/ }).click();
  await expect(page.getByText("Gemini evidence saved with the screening.")).toBeVisible();
  expect(requests).toHaveLength(1);
  const resume = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resume" }).click();
  expect((await resume).suggestedFilename()).toBe("Alex-Perez.txt");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Revise process" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revise process" }).click();
  await expect(page.getByLabel("Role name")).toHaveValue("Research lead");
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await page.getByRole("button", { name: "Continue to resumes" }).click();
  await expect(page.getByText("1 / 400 resumes")).toBeVisible();
  await run(page);
  const reportUrl = page.url();
  await page.getByRole("link", { name: "All processes" }).click();
  await page.getByRole("button", { name: "Delete Research lead" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("link", { name: "Research lead", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Research lead" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete process" }).click();
  await expect(page.getByRole("heading", { name: "Your workspace is empty" })).toBeVisible();
  await page.goto(reportUrl);
  await expect(page.getByRole("heading", { name: "Process unavailable" })).toBeVisible();
});

test("starts Gemini from Review process and resumes a batch after a quota error", async ({ page }) => {
  const requests = await mockGeminiScreening(page, (input, attempt) => {
    if (attempt === 2) return { status: 429 };
    const first = input.resumeText.includes("pilot sessions");
    return {
      review: {
        summary: first ? "Gemini identified evidence of evaluation work." : "Gemini found no supporting evidence.",
        criteria: input.criteria.map(({ criterionId }) => ({
          criterionId, score: first ? 4 : 0, matchedTermIds: [],
          evidence: first ? [{ quote: "Ran pilot sessions.", explanation: "Describes structured evaluation." }] : [],
          verify: [],
        })),
      },
    };
  });
  await sampleUploadStep(page);
  await page.locator("#resume-files").setInputFiles([
    file("First.txt", "Ran pilot sessions."),
    file("Second.txt", "Figma and user research."),
  ]);
  await expect(page.getByText("2 / 400 resumes")).toBeVisible();
  await page.getByRole("button", { name: "Review process" }).click();
  await expect(page.getByRole("alert")).toContainText("quota limit");
  await expect(page).not.toHaveURL(/\/report$/);
  expect(requests).toHaveLength(2);
  await page.reload();
  await expect(page.getByText("1 of 2 resume reviews saved.")).toBeVisible();
  expect(requests).toHaveLength(2);
  await page.getByRole("button", { name: "Resume Gemini review" }).click();
  await expect(page).toHaveURL(/\/report$/);
  expect(requests.map(input => input.resumeText.trim())).toEqual(["Ran pilot sessions.", "Figma and user research.", "Figma and user research."]);
  await expect(page.locator(".shortlist-list li").first()).toContainText("First");
  await expect(page.locator(".shortlist-list li").first()).toContainText("4.00");
  await page.getByRole("button", { name: /First/ }).click();
  await expect(page.getByText("Gemini identified evidence of evaluation work.")).toBeVisible();
});

test("reads DOCX job postings and DOC, PDF and TXT resumes, and detects Spanish", async ({ page }) => {
  await mockGeminiScreening(page);
  const job = await docx("Buscamos una persona con experiencia en investigación de usuarios, gestión de proyectos, comunicación y documentación.");
  await page.goto("/#/workspace/new");
  await page.locator("#job-file").setInputFiles(file("Investigador.docx", job, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
  await expect(page.getByLabel("Job description", { exact: true })).toHaveValue(/Buscamos una persona/);
  await expect(page.getByLabel("Role name")).toHaveValue("Investigador");
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await expect(page.getByLabel("Criterion name").first()).not.toHaveValue("");
  await page.getByRole("button", { name: "Continue to resumes" }).click();
  const pdfResume = await pdf("Gestion de proyectos y documentacion.");
  const oldWord = legacyDoc("Investigación de usuarios, comunicación y gestión de proyectos.");
  const currentWord = await docx("Experiencia en diseño, investigación de usuarios y documentación.");
  const latin = Buffer.from("Documentación y comunicación con equipos.", "latin1");
  await page.locator("#resume-files").setInputFiles([
    file("Pilar.pdf", pdfResume, "application/pdf"),
    file("Gabriel.doc", oldWord, "application/msword"),
    file("Elena.docx", currentWord, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    file("Joaquin.txt", latin),
    file("Damaged.pdf", "%PDF-no-recoverable-data", "application/pdf"),
  ]);
  await expect(page.getByText("4 / 400 resumes")).toBeVisible();
  await expect(page.locator(".upload-errors")).toContainText("Damaged.pdf");
  await run(page);
  await expect(page.getByRole("heading", { name: "Comparación de evaluaciones" })).toBeVisible();
  await page.getByRole("button", { name: "Clasificación completa" }).click();
  await expect(page.getByRole("row")).toHaveCount(5);
  await page.getByRole("button", { name: "Ver Gabriel" }).click();
  await expect(page.getByRole("dialog").getByText(/Términos encontrados/).first()).toBeVisible();
});

test("recognizes JPG, PNG and image-only PDF content locally", async ({ page }) => {
  const screeningRequests = await mockGeminiScreening(page);
  await sampleUploadStep(page);
  const jpg = await imageFixture(page, "image/jpeg", "Product metrics and mentoring");
  const png = await imageFixture(page, "image/png", "Usability testing and interviews");
  const scan = await pdf(null, png);
  const requests = [];
  page.on("request", request => requests.push(request.url()));
  await page.locator("#resume-files").setInputFiles([
    file("Jackson.jpg", jpg, "image/jpeg"),
    file("Paula.png", png, "image/png"),
    file("Owen.pdf", scan, "application/pdf"),
  ]);
  await expect(page.getByText("3 / 400 resumes")).toBeVisible({ timeout: 40_000 });
  expect(screeningRequests).toHaveLength(0);
  expect(requests.every(url => url.startsWith("http://127.0.0.1:4173/") || url.startsWith("blob:"))).toBe(true);
  await run(page);
  expect(screeningRequests).toHaveLength(3);
  for (const name of ["Jackson", "Paula", "Owen"]) {
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await expect(page.getByRole("dialog").getByText(/Matched terms:.*Figma/i).first()).toBeVisible();
    await page.keyboard.press("Escape");
  }
});

test("accepts 400 resumes and skips the 401st file", async ({ page }) => {
  await mockGeminiScreening(page);
  await sampleUploadStep(page);
  await page.locator("#resume-files").setInputFiles(Array.from({ length: 401 }, (_, index) =>
    file(`Applicant-${index + 1}.txt`, `Figma, user research and prototyping. Candidate ${index + 1}.`)));
  await expect(page.getByText("400 / 400 resumes")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".upload-errors")).toContainText("1 remaining file was skipped");
  await run(page, 40_000);
  await page.getByRole("button", { name: "Full ranking" }).click();
  await expect(page.getByRole("row")).toHaveCount(401);
  await page.getByRole("searchbox", { name: "Search candidates" }).fill("Applicant 401");
  await expect(page.getByText("No candidates match that search.")).toBeVisible();
});

test("supports mobile navigation and drag-and-drop without horizontal overflow", async ({ page }) => {
  await mockGeminiScreening(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/about");
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await expect(page.getByRole("link", { name: "Example report", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("link", { name: "Start screening" }).first().click();
  await expect(page.getByRole("heading", { name: "New process" })).toBeVisible();
  await page.goto("/#/workspace/new");
  await page.getByRole("button", { name: "Try a sample posting" }).click();
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await page.getByRole("button", { name: "Continue to resumes" }).click();
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["Interviews, Figma, usability testing"], "Mobile.txt", { type: "text/plain" }));
    return transfer;
  });
  await page.locator('[data-drop="resume-files"]').dispatchEvent("drop", { dataTransfer });
  await expect(page.getByText("1 / 400 resumes")).toBeVisible();
  await run(page);
  await expect(page.locator(".shortlist-list")).toContainText("Mobile");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("keeps processes isolated between browser profiles and escapes rendered input", async ({ browser, page }) => {
  await page.goto("/#/workspace/new");
  await page.getByLabel("Role name").fill("<script>Bad</script>");
  await page.getByLabel("Job description", { exact: true }).fill(roleText);
  await page.getByRole("button", { name: "Continue to scorecard" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("<script>Bad</script>");
  const isolated = await browser.newContext();
  try {
    const guest = await isolated.newPage();
    await guest.goto("http://127.0.0.1:4173/#/workspace");
    await expect(guest.getByRole("heading", { name: "Your workspace is empty" })).toBeVisible();
    await guest.goto(page.url());
    await expect(guest.getByRole("heading", { name: "Process unavailable" })).toBeVisible();
  } finally {
    await isolated.close();
  }
});
