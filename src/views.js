import { localText, sampleRole, sampleCriteria, sampleResumes, evaluate } from "./screening.js";

const shapes = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>', diagonal: '<path d="M6 18 18 6M8 6h10v10"/>',
  back: '<path d="m12 19-7-7 7-7m-7 7h15"/>', file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v7h7M8 14h8m-8 4h6"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5"/>',
  check: '<path d="m5 12 4 4L19 6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>', chevron: '<path d="m9 18 6-6-6-6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  upload: '<path d="M12 16V3M7 8l5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  chart: '<path d="M4 3v17h17M8 15v-3m5 3V8m5 7V5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  trophy: '<path d="M8 20h8m-4-4v4M8 4h8v5a4 4 0 0 1-8 0Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4"/>',
  sliders: '<path d="M4 6h7m4 0h5M4 12h3m4 0h9M4 18h11m4 0h1"/><circle cx="13" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', trash: '<path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  edit: '<path d="m14 6 4 4M5 15 16 4a2.8 2.8 0 0 1 4 4L9 19l-5 1Z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="m9 5 11 7-11 7Z"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v2"/>',
};
export const icon = (name, size = 20) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[name] ?? ""}</svg>`;
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
export const brand = () => `<span class="brand"><img src="${import.meta.env.BASE_URL}fieldnote.svg" alt="" width="31" height="31"><span>Fieldnote</span></span>`;
export const avatar = (name, index = 0) => `<span class="avatar avatar-${index % 4}" aria-hidden="true">${escapeHtml(name.trim().split(/\s+/).slice(0, 2).map(part => [...part][0]).join("").toUpperCase())}</span>`;
export const pill = (value, variant = "") => `<span class="pill ${variant}">${escapeHtml(value)}</span>`;
export const exampleRanking = evaluate(sampleRole, sampleCriteria, sampleResumes);

const sampleTabs = ["Shortlist", "Full ranking", "Interview guide"];

function sampleRows(results, mode) {
  return results.map((candidate, index) => {
    const note = ["Design craft and user research", "Technical fluency and launch experience", "Research and stakeholder alignment", "Usability testing and visual design"][index];
    return `<div class="preview-row"><span class="position">${String(index + 1).padStart(2, "0")}</span>${avatar(candidate.name, index)}
      <span class="preview-name"><strong>${escapeHtml(candidate.name)}</strong><span>${note}</span></span>
      <span class="preview-score">${candidate.score.toFixed(2)}<span> / 5</span></span>
      ${mode === 1 ? '<span class="mini-bar"><i style="width:' + (candidate.score / 5 * 100) + '%"></i></span>' : ""}</div>`;
  }).join("");
}

export function samplePreview(mode = 0) {
  return `<div class="preview-window">
    <div class="preview-top"><div class="window-dots" aria-hidden="true"><i></i><i></i><i></i></div><span>${icon("lock", 11)} Fieldnote workspace</span><span></span></div>
    <div class="preview-body">
      <div class="preview-head"><div><div class="preview-kicker">HIRING PROCESS</div><strong>Product Designer</strong></div><span class="preview-status"><i></i> Complete</span></div>
      <div class="preview-tabs" aria-label="Sample result views">${sampleTabs.map((tab, i) => `<button data-action="sample-tab" data-mode="${i}" aria-pressed="${mode === i}" class="${mode === i ? "active" : ""}">${tab}</button>`).join("")}</div>
      <div class="preview-list">
        ${mode === 2
          ? `<div class="preview-question"><span>${icon("list", 21)}</span><div><strong>What to ask Avery Morgan</strong><p>Tell us about a design system you built. What trade-offs did you make, and how did you measure adoption?</p></div></div>`
          : sampleRows(exampleRanking.slice(0, mode === 0 ? 3 : 4), mode)}
      </div>
      <div class="preview-foot"><span>${icon("check", 13)} 4 resumes evaluated</span><a href="#/example">Open sample ${icon("diagonal", 12)}</a></div>
    </div>
  </div>`;
}

const faq = [
  ["Which file formats can I upload?", "Upload PDF, Word (.docx and Word 97–2003 .doc), TXT, JPEG, or PNG. Fieldnote reads image files and scanned PDFs with optical character recognition. Each file can be up to 15 MB."],
  ["Can I change the evaluation criteria?", "Yes. Review the criteria suggested from the job posting, edit the evidence terms, and adjust any weight before you evaluate. The weights must add up to 100%."],
  ["How many resumes can I review?", "Each hiring process accepts up to 400 resumes. Processing time depends on document size, format, and your device."],
  ["Where are my files stored?", "Documents and results are stored in this browser. You can remove a hiring process at any time to delete its files and results."],
  ["What languages are supported?", "Reports are available in English and Spanish. Fieldnote suggests a language based on the job posting, and you can change it before evaluating."],
  ["How are scores calculated?", "Each criterion receives a score from zero to five based on the evidence terms found in the resume. Fieldnote combines those scores using the weights you set and shows the matching excerpts for review."],
];

export const guides = [
  { id: "write-a-scorecard", title: "Write a resume scorecard that holds up", label: "Scorecards", intro: "Turn a job description into criteria two reviewers can apply consistently.", sections: [["Start with outcomes", "List the work someone will own in the first few months. Translate each outcome into skills or experience a candidate could describe in a resume."], ["Agree on weights before review", "Assign more weight to requirements that affect early success. Keep a small number of distinct criteria and define the evidence you expect to see for each."], ["Review a small sample", "Run a handful of resumes through the scorecard. Examine which terms were found, adjust ambiguous criteria, and rerun the same sample before scoring the full batch."]] },
  { id: "review-a-shortlist", title: "Review a shortlist with evidence", label: "Screening", intro: "Use ranked results to make a case for who to speak with and what to ask.", sections: [["Open the original resume", "Compare highlighted excerpts with the entire document. Check whether the candidate owned the work and what outcomes they reported."], ["Read gaps as questions", "Candidates often describe the same skill with different words. Use a missing term as a point to verify during review or an interview."], ["Calibrate across reviewers", "Discuss close scores and review outliers together. Record your decision and the evidence that informed it."]] },
  { id: "prepare-an-interview", title: "Prepare a more useful first interview", label: "Interviews", intro: "Use your scorecard to ask comparable questions and follow up on individual evidence.", sections: [["Ask for a specific example", "Start with a concrete project from the resume. Ask what the candidate owned, which trade-offs they made, and how they measured the result."], ["Use a shared set of questions", "Ask everyone about the same essential outcomes. Add candidate-specific follow-up prompts where evidence is incomplete."], ["Keep notes tied to requirements", "Capture the evidence the interview surfaced and connect it to the scorecard. Compare candidates against the agreed role requirements."]] },
];

function guideCards() {
  return guides.map((guide, index) => `<a class="guide-card" href="#/guides/${guide.id}"><span class="guide-icon">${icon(["sliders", "trophy", "users"][index], 22)}</span><span class="eyebrow">${guide.label}</span><h3>${guide.title}</h3><p>${guide.intro}</p><span>Read guide ${icon("diagonal", 15)}</span></a>`).join("");
}

function header() {
  return `<header class="site-header"><div class="frame site-nav">
    <a href="#/about" aria-label="About Fieldnote">${brand()}</a>
    <button type="button" class="icon-button nav-toggle" aria-label="Toggle navigation" aria-expanded="false" aria-controls="site-navigation" data-action="menu">${icon("menu")}</button>
    <nav id="site-navigation" aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#/example">Example report</a><a href="#/guides">Guides</a><a href="#faq">FAQ</a></nav>
    <a href="#/workspace" class="button btn-outline nav-cta">Open workspace ${icon("diagonal", 16)}</a>
  </div></header>`;
}

function footer() {
  return `<footer class="site-footer"><div class="frame footer-row"><a href="#/about" aria-label="About Fieldnote">${brand()}</a><nav aria-label="Footer navigation"><a href="#how-it-works">How it works</a><a href="#/guides">Guides</a><a href="#/privacy">Privacy</a><a href="#faq">FAQ</a></nav><span>Browser-based resume screening</span></div></footer>`;
}

export function landing(mode) {
  const workflow = [
    ["file", "Add the job posting", "Paste the description or upload the original file."],
    ["sliders", "Set the scorecard", "Review the suggested criteria, evidence terms, and weights."],
    ["upload", "Upload your resumes", "Add a batch of up to 400 documents in common formats."],
    ["chart", "Run the evaluation", "Apply the same weighted scorecard to each document."],
    ["trophy", "Review the shortlist", "Compare the top three, see the evidence, and plan interviews."],
  ];
  return `<a href="#main-content" class="skip-link">Skip to content</a>${header()}
    <main id="main-content">
      <section class="hero"><div class="frame hero-layout">
        <div class="hero-copy">
          <p class="eyebrow"><span class="eyebrow-dot"></span> A RESUME SCREENING WORKSPACE</p>
          <h1>Find the signal<br> in <em>every resume.</em></h1>
          <p class="hero-description">Turn a stack of applications into a shortlist you can explain. Set your criteria, upload resumes, and see the evidence behind every score.</p>
          <div class="hero-actions"><a href="#/workspace/project/new" class="button btn-primary">Start screening ${icon("arrow", 18)}</a><a href="#/example" class="button btn-text"><span class="play-icon">${icon("play", 12)}</span> See an example</a></div>
          <p class="hero-note">${icon("lock", 15)} Your documents stay in your browser.</p>
        </div>
        <div class="hero-visual">
          <div class="hero-orbit" aria-hidden="true"></div>
          <div class="scene-label"><span><i></i> EXAMPLE REPORT</span></div>
          <div id="hero-preview">${samplePreview(mode)}</div>
        </div>
      </div></section>
      <section aria-label="Screening features" class="facts"><div class="frame facts-grid">
        <div><span class="fact-icon">${icon("layers", 22)}</span><span><strong>Up to 400 resumes</strong><small>Review an entire batch in one process</small></span></div>
        <div><span class="fact-icon">${icon("sliders", 22)}</span><span><strong>Criteria you control</strong><small>Adjust the evidence terms and weights</small></span></div>
        <div><span class="fact-icon">${icon("list", 22)}</span><span><strong>Evidence for every score</strong><small>Read excerpts and open the original CV</small></span></div>
      </div></section>
      <section id="how-it-works" class="section frame workflow"><div>
        <p class="eyebrow"><span class="eyebrow-dot"></span> THE WORKFLOW</p>
        <h2>From job posting<br>to <em>shortlist.</em></h2>
        <p class="section-copy">A consistent way to review resumes and decide who to talk to next.</p>
        <a class="button btn-outline" href="#/workspace/project/new">Create a process ${icon("arrow", 16)}</a>
      </div><ol>${workflow.map(([symbol, title, text], index) => `<li><span class="workflow-icon">${icon(symbol)}</span><div><h3>${title}</h3><p>${text}</p></div><span class="step-index" aria-hidden="true">0${index + 1}</span></li>`).join("")}</ol></section>
      <section class="section example-section"><div class="frame example-layout"><div class="example-graphic" aria-hidden="true">
        <div class="example-sheet"><span class="tag">SAMPLE REPORT</span><div class="fake-heading">Top candidates</div>${exampleRanking.slice(0, 3).map((candidate, index) => `<div class="fake-row">${avatar(candidate.name, index)}<b>${candidate.name}</b><i></i><span>${candidate.score.toFixed(2)}</span></div>`).join("")}</div>
      </div><div><p class="eyebrow"><span class="eyebrow-dot"></span> THE RESULT</p><h2>See what put someone <em>on the list.</em></h2><p class="section-copy">Open a candidate’s scorecard, compare the top three side by side, and bring focused questions into the interview.</p><a class="button btn-outline" href="#/example">Explore the example report ${icon("diagonal", 16)}</a></div></div></section>
      <section class="frame section" id="guides"><div class="section-heading"><div><p class="eyebrow"><span class="eyebrow-dot"></span> FIELD NOTES</p><h2>Build a better <em>review.</em></h2></div><a class="button btn-text" href="#/guides">All guides ${icon("arrow", 16)}</a></div><div class="guide-grid">${guideCards()}</div></section>
      <section id="faq" class="section faq-section"><div class="frame faq-layout"><div><p class="eyebrow"><span class="eyebrow-dot"></span> QUESTIONS</p><h2>Before you <em>start.</em></h2></div><div class="faq-items">${faq.map(([question, answer]) => `<details><summary>${question}${icon("plus", 18)}</summary><p>${answer}</p></details>`).join("")}</div></div></section>
      <section class="frame final-cta"><div><h2>Your next shortlist starts here.</h2><p>Create a project and add the roles you screen for.</p></div><a class="button btn-lime" href="#/workspace/project/new">Start screening ${icon("arrow", 17)}</a></section>
    </main>${footer()}`;
}

export function contentPage(kind, id) {
  const guide = guides.find(item => item.id === id);
  let content;
  if (kind === "privacy") content = `<article class="article"><p class="eyebrow">WORKSPACE DATA</p><h1>Privacy</h1><p>Fieldnote reads documents, calculates scores, and saves projects in the browser you use to open the workspace. Uploaded documents and results stay on this device unless you choose the optional Gemini evidence review.</p><h2>Optional Gemini review</h2><p>If you use it, Fieldnote sends the resume text, job description, and scorecard to Google Gemini for that request. Fieldnote saves your API key in this browser profile for future reviews. Use <strong>Remove saved key</strong> in the review form to erase it. Use this feature only when authorized to share the information, and review Google’s terms and privacy practices.</p><h2>Manage your data</h2><p>Delete a process from the workspace to remove its results and files. Clearing this website’s browser data removes all processes on that browser. Files and rankings you download are managed separately on your device.</p><h2>Hosting</h2><p>When you open a hosted copy of Fieldnote, the hosting service receives the requests needed to serve the website, document readers, and language models.</p></article>`;
  else if (guide) content = `<article class="article"><a href="#/guides" class="button btn-text">${icon("back", 16)} All guides</a><p class="eyebrow">${guide.label}</p><h1>${guide.title}</h1><p>${guide.intro}</p>${guide.sections.map(([title, body]) => `<h2>${title}</h2><p>${body}</p>`).join("")}</article>`;
  else if (id) content = `<article class="article"><h1>Guide unavailable</h1><a class="button btn-outline" href="#/guides">Browse guides ${icon("arrow", 16)}</a></article>`;
  else content = `<section class="section frame guide-page"><p class="eyebrow">FIELD NOTES</p><h1>Hiring guides</h1><p class="section-copy">Practical advice for setting criteria, reviewing resumes, and interviewing your shortlist.</p><div class="guide-grid">${guideCards()}</div></section>`;
  return `${header()}<main class="content-page">${content}</main>${footer()}`;
}

export const reportText = (language) => (en, es) => localText(language, en, es);
