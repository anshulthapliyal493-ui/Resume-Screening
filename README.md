# Fieldnote

Fieldnote is an independent, browser-local resume screening workspace. Choose **New process** to make a hiring project for Google Gemini, Google Chrome, both, or another product. Add roles such as Rater, Writer, or Reviewer and save a job description and weighted scorecard for each. Then use **Screen resumes** to upload up to 400 candidates per batch and review their ranking, evidence, and interview guide.

## Use Fieldnote

[Open Fieldnote on GitHub Pages](https://shashank4066.github.io/fieldnote-screening/). The hosted app runs directly in a browser.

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

For the GitHub Pages deployment, build with `npm run build -- --base=/fieldnote-screening/` and publish the contents of `dist/` to the root of the `gh-pages` branch alongside an empty `.nojekyll` file.

## Behavior

- Fieldnote reads PDF, DOCX, Word 97–2003 DOC, TXT, JPG, JPEG, and PNG. It uses OCR for scanned PDF pages and images. OCR quality depends on the source image.
- Fieldnote scores evidence-term coverage from 0 to 5 per criterion and calculates an overall weighted score. The report shows matching terms and excerpts, and provides access to the original resume. Reviewers make the hiring decision.
- An optional Gemini evidence review can identify resume excerpts that may be relevant even when wording differs from scorecard terms. It does not change scores or rankings or make a hiring recommendation. When used, the browser sends the resume text, job description, and scorecard to Google. Enter a restricted Gemini API key for each request; Fieldnote does not save it. Only use this option when authorized to share the candidate information, and verify all AI notes against the original resume.
- IndexedDB stores projects, role scorecards, drafts, original files, and reports in the current browser profile. New screening batches reuse their role's scorecard. Each batch keeps the scorecard it started with, so edits apply to future batches. Earlier standalone drafts and reports appear under **Previous screenings**. Deleting a batch also removes its originals. Reports can be exported as CSV.
- English and Spanish reports, ranking search and sort, top-three comparison, interview prompts, and draft revision are available in the workspace. The workspace does not require a Fieldnote account. Cloud sync, payment processing, and external notifications are outside this implementation.

## Reference evidence

REA captured the public [CandidatePilot landing page](https://candidatepilot.com/) under evidence ID `ev_2a8825628ff2deba65df50a034affc417ba3c2169fff6ce8a4f451fdfdeaec8c`. Its visible workflow and example report show the job posting, criterion weights, resume upload, ranking, supporting evidence, and top-three comparison.

The [application URL](https://app.candidatepilot.com/) returned a public HTML shell in REA evidence `ev_d9427097feee169ce2b79a4ea9ed23cf74e181aa0feb33dfe2dc7e5ca5b8a876`. The capture did not show a usable workspace, so Fieldnote's workspace, design, persistence, and scoring are independent implementations. The legacy Word reader follows the documented piece table format. [Microsoft MS-DOC specification](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-doc/1caae71f-35c4-49d7-adf0-af5fc766331c)
