# Fieldnote

Fieldnote is an independent, browser-local resume screening workspace. Choose **New process** to make a hiring project for Google Gemini, Google Chrome, both, or another product. Add roles such as Rater, Writer, or Reviewer and save a job description and weighted scorecard for each. Then use **Screen resumes** to upload up to 400 candidates per batch and review their ranking, evidence, and interview guide.

## Use Fieldnote

[Open Fieldnote on GitHub Pages](https://anshulthapliyal493-ui.github.io/Resume-Screening/#/workspace). The hosted app runs directly in a browser.

## Development

Requires Node.js 22.13 or later and npm. Tests use an installed Chrome browser by default.

```sh
npm ci
npm run dev
```

The first install copies the English and Spanish OCR models. The production build includes the document processors and language models so processing can stay in the browser.

```sh
npm test
npm run test:e2e
npm run build
```

To run the browser suite in an installed Microsoft Edge, set `FIELDNOTE_BROWSER=msedge`.

The **Deploy to GitHub Pages** action runs the unit tests and publishes on pushes to `main`. Set the Pages source to **GitHub Actions** in the repository settings. To reproduce the Pages build locally, run `npm run build -- --base=/Resume-Screening/`.

## Behavior

- Fieldnote reads PDF, DOCX, Word 97–2003 DOC, TXT, JPG, JPEG, and PNG. It uses OCR for scanned PDF pages and images. OCR quality depends on the source image.
- Fieldnote scores evidence-term coverage from 0 to 5 per criterion and calculates an overall weighted score. The report shows matching terms and excerpts, and provides access to the original resume. Reviewers make the hiring decision.
- After **Run evaluation**, open a candidate’s scorecard and select **Review evidence with Gemini**. This sends the resume text, job description, and scorecard to Gemini 3.5 Flash-Lite for evidence notes. Scores and rankings come from the local scorecard. Verify any AI-suggested evidence against the original resume.
- IndexedDB stores projects, role scorecards, drafts, original files, and reports in the current browser profile. New screening batches reuse their role's scorecard. Each batch keeps the scorecard it started with, so edits apply to future batches. Earlier standalone drafts and reports appear under **Previous screenings**. Deleting a batch also removes its originals. Reports can be exported as CSV.
- English and Spanish reports, ranking search and sort, top-three comparison, interview prompts, and draft revision are available in the workspace. The workspace does not require a Fieldnote account. Cloud sync, payment processing, and external notifications are outside this implementation.

## Gemini setup

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). For real resumes, use a project with active Cloud Billing and permission to share the data. Google’s [Gemini API terms](https://ai.google.dev/gemini-api/terms) prohibit sending personal, sensitive, or confidential information to the unpaid service.
2. To try the integration with synthetic data, open **Example** in Fieldnote and choose any candidate. Enter your own key the first time you send a resume for review. Fieldnote remembers it in the same browser profile for future reviews. To clear or replace it, select **Remove saved key** in the review form.
3. For a key with website restrictions, allow requests from the GitHub Pages origin `https://anshulthapliyal493-ui.github.io` and allow the Generative Language API. Check your project’s usage if the app reports a rate or quota limit.

GitHub Pages serves a static site. The key you enter is sent directly from your browser to Google. Keep shared credentials out of the repository, Actions build, and frontend bundle.

## Reference evidence

REA captured the public [CandidatePilot landing page](https://candidatepilot.com/) under evidence ID `ev_2a8825628ff2deba65df50a034affc417ba3c2169fff6ce8a4f451fdfdeaec8c`. Its visible workflow and example report show the job posting, criterion weights, resume upload, ranking, supporting evidence, and top-three comparison.

The [application URL](https://app.candidatepilot.com/) returned a public HTML shell in REA evidence `ev_d9427097feee169ce2b79a4ea9ed23cf74e181aa0feb33dfe2dc7e5ca5b8a876`. The capture did not show a usable workspace, so Fieldnote's workspace, design, persistence, and scoring are independent implementations. The legacy Word reader follows the documented piece table format. [Microsoft MS-DOC specification](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-doc/1caae71f-35c4-49d7-adf0-af5fc766331c)
