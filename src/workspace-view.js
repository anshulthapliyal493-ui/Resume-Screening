import { MAX_CRITERIA, MAX_RESUMES, SUPPORTED_FILES, comparison, weightTotal } from "./screening.js";
import { avatar, brand, escapeHtml as h, icon, pill, reportText } from "./views.js";

const steps = ["Job posting", "Scorecard", "Resumes", "Review"];
const stepIcons = ["file", "sliders", "upload", "check"];
const score = (value) => Number(value).toFixed(2);
const countLabel = (count, t) => `${count} ${count === 1 ? t("resume", "currículum") : t("resumes", "currículums")}`;

export function shell(content, isExample = false) {
  return `<div class="app-layout"><a class="skip-link" href="#workspace-main">Skip to content</a>
    <header class="app-sidebar">
      <a class="sidebar-brand" href="#/workspace" aria-label="Fieldnote home">${brand()}</a>
      <nav aria-label="Workspace navigation"><a href="#/workspace" ${isExample ? "" : 'aria-current="location"'}>${icon("folder", 18)} <span>Workspace</span></a><a href="#/example" ${isExample ? 'aria-current="location"' : ""}>${icon("chart", 18)} <span>Example</span></a></nav>
      <div class="sidebar-footer"><a href="#/privacy" aria-label="Privacy">${icon("lock", 16)} <span>Privacy</span></a><span class="local-label">Original files stay in this browser</span></div>
    </header>
    <main id="workspace-main" class="workspace-main">${content}</main>
    <dialog id="modal" class="modal"><div id="modal-content"></div></dialog><div class="toast-area" id="toast-area" role="status" aria-live="polite"></div></div>`;
}

export function screeningList(screenings, title, forRole = false) {
  return `<section class="workspace-panel processes" aria-label="${h(title)}"><div class="panel-line"><h2>${h(title)}</h2><span>${screenings.length} ${screenings.length === 1 ? "batch" : "batches"}</span></div>
    ${screenings.map(batch => {
      const date = new Date(batch.createdAt ?? batch.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      const label = forRole ? `Screening · ${date}` : batch.title || "Untitled process";
      const href = `#/workspace/${h(batch.id)}${batch.results ? "/report" : ""}`;
      return `<div class="process-row"><span class="process-icon">${icon("file", 18)}</span><div class="process-name"><a href="${href}">${h(label)}</a><small>${batch.resumes.length} ${batch.resumes.length === 1 ? "resume" : "resumes"}${forRole ? "" : ` · ${h(date)}`}</small></div>${pill(batch.results ? "Complete" : "Draft", batch.results ? "pill-green" : "")}
      <button class="icon-button subtle" data-action="confirm-delete" data-id="${h(batch.id)}" aria-label="Delete ${h(label)}">${icon("trash", 17)}</button></div>`;
    }).join("")}
    ${screenings.length ? "" : `<p class="screening-empty">No batches yet. Start a screening when you have resumes for this role.</p>`}</section>`;
}

function uploadBox(id, multiple, title, busy) {
  return `<div class="dropzone ${multiple ? "" : "dropzone-compact"}" data-drop="${id}"><span class="drop-icon">${icon("upload", 20)}</span><div><label for="${id}">${title}</label>
    <p>Drag and drop or <span>browse files</span></p><small>PDF, DOCX, DOC, TXT, JPG, PNG · 15 MB per file</small></div>
    <input type="file" id="${id}" name="${id}" accept="${SUPPORTED_FILES}" ${multiple ? "multiple" : ""} ${busy ? "disabled" : ""}></div>`;
}

function posting(project, busy, isRoleSetup) {
  return `${isRoleSetup ? "" : "<h2>Start with the job posting</h2>"}<p class="panel-description">${isRoleSetup ? "Save the job description once. Each new batch will use this role’s scorecard." : "Give the role a name and add the job description to suggest a scorecard."}</p>
    <label class="field">Role name<input name="title" maxlength="100" placeholder="${isRoleSetup ? "e.g. Rater, Writer, Reviewer, Lead" : "e.g. Product Designer"}" value="${h(project.title)}" required ${busy ? "disabled" : ""}></label>
    <div class="field"><label for="job-description">Job description</label><textarea id="job-description" name="description" maxlength="30000" rows="7" placeholder="Paste the responsibilities, required skills, and outcomes for this role." required ${busy ? "disabled" : ""}>${h(project.description)}</textarea></div>
    ${uploadBox("job-file", false, "Upload a job posting", busy)}
    <div class="inline-settings"><div class="field"><label for="report-language">Report language</label><select id="report-language" name="outputLanguage" ${busy ? "disabled" : ""}><option value="auto" ${project.outputLanguage === "auto" ? "selected" : ""}>Detect from posting</option><option value="en" ${project.outputLanguage === "en" ? "selected" : ""}>English</option><option value="es" ${project.outputLanguage === "es" ? "selected" : ""}>Español</option></select></div>
    ${isRoleSetup ? "" : `<button type="button" class="button btn-text" data-action="sample-posting" ${busy ? "disabled" : ""}>${icon("file", 16)} Try a sample posting</button>`}</div>`;
}

function scorecard(project, isRoleSetup) {
  const total = weightTotal(project.criteria);
  return `<h2>Set your scorecard</h2><p class="panel-description">Edit the suggested criteria and use commas to separate terms. Weights must add up to 100%.</p>
     <div class="criteria-list">${project.criteria.map((criterion, index) => `<fieldset class="criterion"><legend>Criterion ${index + 1}</legend><div>
        <label class="field">Criterion name<input data-index="${index}" name="criterionName" maxlength="70" value="${h(criterion.name)}" placeholder="e.g. User research"></label>
        <label class="field weight-field">Weight (%)<input data-index="${index}" name="weight" type="number" min="1" max="100" value="${h(criterion.weight)}"></label>
        <button type="button" class="icon-button subtle criterion-remove" data-action="remove-criterion" data-index="${index}" aria-label="Remove criterion ${index + 1}">${icon("trash", 17)}</button>
        <label class="field term-field">Evidence terms<input data-index="${index}" name="terms" maxlength="500" value="${h(criterion.terms)}" placeholder="e.g. user research, usability testing, interviews"></label>
      </div></fieldset>`).join("")}</div>
      <div class="inline-settings criteria-footer"><div class="scorecard-actions"><button type="button" class="button btn-outline" data-action="add-criterion" ${project.criteria.length >= MAX_CRITERIA ? "disabled" : ""}>${icon("plus", 17)} Add criterion</button>
      ${isRoleSetup ? `<button type="button" class="button btn-text" data-action="suggest-criteria">${icon("sliders", 17)} Suggest criteria again</button>` : ""}</div>
      <span id="weight-total" class="weight-total ${total === 100 ? "weight-valid" : ""}">Total ${total}%</span></div>`;
}

function resumes(project, busy, uploadNotice) {
  return `<h2>Add candidate resumes</h2><p class="panel-description">Upload up to ${MAX_RESUMES} files. You can edit candidate names after uploading.</p>
    ${uploadBox("resume-files", true, "Upload candidate resumes", busy)}
    <div class="inline-settings file-heading"><strong>${project.resumes.length} / ${MAX_RESUMES} resumes</strong><button class="button btn-text" type="button" data-action="sample-resumes" ${busy || project.resumes.some(item => item.sample) ? "disabled" : ""}>${icon("file", 16)} Add sample resumes</button></div>
    ${uploadNotice.length ? `<ul class="upload-errors">${uploadNotice.map(message => `<li>${h(message)}</li>`).join("")}</ul>` : ""}
    ${project.resumes.length ? `<ul class="resume-list">${project.resumes.map((item, index) => `<li><span class="process-icon">${icon("file", 17)}</span><div><label class="sr-only" for="resume-${index}">Candidate name ${index + 1}</label><input id="resume-${index}" name="resumeName" data-index="${index}" maxlength="100" value="${h(item.name)}" ${busy ? "disabled" : ""}><small>${h(item.filename)}</small></div><button type="button" class="icon-button subtle" aria-label="Remove ${h(item.filename)}" data-action="remove-resume" data-id="${h(item.id)}" ${busy ? "disabled" : ""}>${icon("x", 18)}</button></li>`).join("")}</ul>` : ""}
    <p class="info-line">${icon("file", 17)} Review process sends the resume text, job description, and scorecard to Google Gemini. Use an approved, billed Gemini project for real resumes.</p>
  `;
}

function review(project, busy, hasGeminiKey) {
  const completed = project.geminiDraft?.length ?? 0;
  const keyField = hasGeminiKey
    ? `<button class="button btn-text" type="button" data-action="forget-batch-key">Remove saved key</button>`
    : `<label class="field">Gemini API key<input name="apiKey" type="password" autocomplete="off" spellcheck="false" required></label>
       <p class="ai-review-note">Enter your key to send this batch to Gemini. Fieldnote remembers it in this browser for future reviews.</p>`;
  return `<h2>Gemini review</h2><p class="panel-description">Gemini reviews each resume against the scorecard and provides scores and supporting evidence for a human reviewer.</p>
    <dl class="review-data"><div><dt>Role</dt><dd>${h(project.title)}</dd></div><div><dt>Resumes</dt><dd>${project.resumes.length}</dd></div><div><dt>Report language</dt><dd>${project.language === "es" ? "Español" : "English"}</dd></div></dl>
    <div class="review-criteria"><h3>Criterion weights</h3><ul>${project.criteria.map(item => `<li><span>${h(item.name)}</span><strong>${h(item.weight)}%</strong></li>`).join("")}</ul></div>
    ${completed && !busy ? `<p class="info-line">${completed} of ${project.resumes.length} resume reviews saved.</p>` : ""}
    ${busy ? "" : keyField}`;
}

export function wizard(project, busy, progress, uploadNotice, context) {
  const step = project.step;
  const { scope, isRoleSetup = false, hasGeminiKey } = context;
  const firstStep = project.roleId ? 2 : 0;
  const lastStep = isRoleSetup ? 1 : 3;
  const stepList = steps.slice(firstStep, lastStep + 1);
  const panel = [() => posting(project, busy, isRoleSetup), () => scorecard(project, isRoleSetup), () => resumes(project, busy, uploadNotice), () => review(project, busy, hasGeminiKey)][step]();
  const heading = isRoleSetup ? scope.role ? "Edit role" : "Add a role" : project.title || "New process";
  const reviewLabel = project.geminiDraft?.length ? "Resume Gemini review" : "Start Gemini review";
  const backButton = step > firstStep
    ? `<button type="button" class="button btn-outline" data-action="step-to" data-step="${step - 1}" ${busy ? "disabled" : ""}>${icon("back", 17)} Back</button>`
    : "<span></span>";
  return shell(`<a class="breadcrumbs" href="${h(scope?.backPath ?? "#/workspace")}">${icon("back", 17)} ${h(scope?.backLabel ?? "All processes")}</a>
    <div class="workspace-heading compact"><div><h1>${h(heading)}</h1>${scope ? `<p>${h(scope.project.name)} · ${h(scope.project.products.join(" + "))}</p>` : ""}</div>${isRoleSetup ? "" : pill("Draft")}</div>
    <div class="wizard-layout"><nav aria-label="Screening steps"><ol class="wizard-steps">${stepList.map((item, position) => { const index = firstStep + position; return `<li class="${index === step ? "current" : index < step ? "done" : ""}"><button type="button" data-action="step-to" data-step="${index}" ${index === step ? 'aria-current="step"' : ""} ${index >= step || busy ? "disabled" : ""}><span>${icon(index < step ? "check" : stepIcons[index], 15)}</span><span>${item}</span></button></li>`; }).join("")}</ol></nav>
      <form class="workspace-panel wizard-panel" id="wizard-form" novalidate>${project.roleId ? `<p class="role-scorecard-note">${icon("sliders", 16)} Using the saved ${h(project.title)} scorecard.</p>` : ""}${panel}
       <p class="form-message" id="form-message" role="alert" hidden></p>
       <p class="progress-message" id="progress-message" role="status" ${progress ? "" : "hidden"}>${h(progress)}</p>
       <div class="wizard-actions">${busy && step === 3 ? '<button type="button" class="button btn-outline" data-action="pause-gemini-batch">Pause review</button>' : backButton}<button type="submit" class="button btn-primary" ${busy ? "disabled" : ""}>${isRoleSetup && step === 1 ? "Save role" : ["Continue to scorecard", "Continue to resumes", "Review process", busy ? "Reviewing with Gemini" : reviewLabel][step]} ${icon(step === 3 ? "play" : "arrow", 17)}</button></div>
      </form></div>`);
}

const plotColors = ["#335f7d", "#9d5038", "#63734f"];
function radar(criteria, results, t) {
  if (criteria.length < 3) return "";
  const radius = 91;
  const center = [210, 130];
  const point = (index, factor) => {
    const angle = Math.PI * 2 * index / criteria.length - Math.PI / 2;
    return [center[0] + Math.cos(angle) * radius * factor, center[1] + Math.sin(angle) * radius * factor];
  };
  const points = (getFactor) => criteria.map((_, index) => point(index, getFactor(index)).map(num => num.toFixed(1)).join(",")).join(" ");
  const grid = [0.2, 0.4, 0.6, 0.8, 1].map(level => `<polygon points="${points(() => level)}" fill="none" stroke="#dcdcd6"/>`);
  const axes = criteria.map((_, index) => { const [x, y] = point(index, 1); return `<line x1="${center[0]}" y1="${center[1]}" x2="${x}" y2="${y}" stroke="#dcdcd6"/>`; });
  const polys = results.map((result, index) => `<polygon points="${points(dimension => result.dimensions[dimension].score / 5)}" fill="${plotColors[index]}" fill-opacity=".12" stroke="${plotColors[index]}" stroke-width="2.5" stroke-linejoin="round"/>`);
  const labels = criteria.map((criterion, index) => {
    const [x, y] = point(index, 1.15);
    const offset = x - center[0];
    const anchor = offset > 48 ? "start" : offset < -48 ? "end" : "middle";
    const label = Array.from(criterion.name);
    const name = label.length > 17 ? label.slice(0, 16).join("") + "…" : criterion.name;
    return `<text x="${x}" y="${y + 4}" text-anchor="${anchor}" fill="#434954" stroke="#fbfaf8" stroke-width="4" paint-order="stroke" stroke-linejoin="round" font-size="10.5"><title>${h(criterion.name)}</title>${h(name)}</text>`;
  });
  return `<div class="radar"><svg viewBox="0 0 420 263" role="img" aria-label="${t("Candidate scores compared by criterion", "Comparación de puntuaciones por criterio")}">${grid.join("")}${axes.join("")}${polys.join("")}${labels.join("")}</svg>
    <div class="radar-legend">${results.map((candidate, index) => `<span><i style="background:${plotColors[index]}"></i>${h(candidate.name)}</span>`).join("")}</div></div>`;
}

function shortlist(project, t) {
  const leading = project.results.slice(0, 3);
  const heading = leading[0]?.geminiSummary === undefined ? t("Interview shortlist", "Preselección de entrevistas") : t("Scorecard comparison", "Comparación de evaluaciones");
  return `<div class="shortlist-layout"><div><h2>${heading}</h2><p class="panel-description">${t("Top scores based on the weights in your scorecard.", "Las mejores puntuaciones según los pesos de tu evaluación.")}</p><ul class="shortlist-list">${leading.map((candidate, index) => `<li><button data-action="candidate" data-id="${h(candidate.id)}"><span class="position">${String(candidate.rank).padStart(2, "0")}</span>${avatar(candidate.name, index)}<strong>${h(candidate.name)}</strong><span class="candidate-score">${score(candidate.score)} <small>/ 5</small></span>${icon("chevron", 16)}</button></li>`).join("")}</ul></div>${radar(project.criteria, leading, t)}</div>`;
}

export function rankingTable(project, query, order, t) {
  const results = project.results.filter(candidate => `${candidate.name} ${candidate.filename}`.toLowerCase().includes(query.toLowerCase().trim()));
  if (order === "asc") results.reverse();
  if (order === "name") results.sort((a, b) => a.name.localeCompare(b.name, project.language));
  return results.length ? `<table class="ranking-table"><thead><tr><th>${t("Rank", "Posición")}</th><th>${t("Candidate", "Candidato")}</th><th>${t("Weighted score", "Puntuación ponderada")}</th><th><span class="sr-only">${t("Details", "Detalles")}</span></th></tr></thead>
    <tbody>${results.map(candidate => `<tr><td>${candidate.rank}</td><td><span>${avatar(candidate.name, candidate.rank - 1)}${h(candidate.name)}</span></td><td><strong>${score(candidate.score)}</strong> <small>/ 5</small></td>
    <td><button class="icon-button" data-action="candidate" data-id="${h(candidate.id)}" aria-label="${t("View", "Ver")} ${h(candidate.name)}">${icon("chevron", 18)}</button></td></tr>`).join("")}</tbody></table>` : `<p class="no-results">${t("No candidates match that search.", "No hay candidatos que coincidan con la búsqueda.")}</p>`;
}

function interview(project, t) {
  return `<h2>${t("Interview guide", "Guía de entrevistas")}</h2><p class="panel-description">${t("Use scorecard strengths and gaps to prepare questions for your shortlist.", "Usa los puntos fuertes y las áreas por confirmar para preparar las entrevistas.")}</p>
    <div class="guide-results">${project.results.slice(0, 3).map((candidate, index) => {
      const notes = comparison(candidate, project.language);
      return `<article><div class="candidate-title">${avatar(candidate.name, index)}<h3>${h(candidate.name)}</h3><strong>${score(candidate.score)} / 5</strong></div>
        <h4>${t("Strengths", "Puntos fuertes")}</h4><p>${notes.strengths.length ? notes.strengths.map(item => `${h(item.name)} (${score(item.score)} / 5)`).join(" · ") : t("No matching evidence terms.", "No se encontraron términos de evidencia.")}</p>
        <h4>${t("Explore further", "Áreas por confirmar")}</h4><p>${notes.gaps.length ? h(notes.gaps.flatMap(item => item.missing).join(", ")) : t("All scorecard terms were found. Verify scope and outcomes.", "Se encontraron todos los términos. Confirma el alcance y los resultados.")}</p>
        <h4>${t("Questions to ask", "Preguntas para la entrevista")}</h4><ol>${notes.questions.map(question => `<li>${h(question)}</li>`).join("")}</ol>
        <button class="button btn-text" data-action="candidate" data-id="${h(candidate.id)}">${t("See scorecard", "Ver evaluación")} ${icon("arrow", 16)}</button></article>`;
    }).join("")}</div>`;
}

export function report(project, panel, query, order, isSample, scope) {
  const t = reportText(project.language);
  const isGemini = project.results[0]?.geminiSummary !== undefined;
  const tabs = [isGemini ? t("Top scores", "Puntuaciones más altas") : t("Shortlist", "Preselección"), t("Full ranking", "Clasificación completa"), t("Interview guide", "Guía de entrevistas")];
  const body = panel === 0 ? shortlist(project, t) : panel === 2 ? interview(project, t) : `<div class="report-tools"><div><h2>${t("Full ranking", "Clasificación completa")}</h2><p class="panel-description">${t("Open a candidate’s scorecard to review evidence and download the original resume.", "Abre la evaluación de un candidato para revisar la evidencia y descargar su currículum.")}</p></div><div class="ranking-filters"><label class="search-box">${icon("search", 17)}<input type="search" id="candidate-search" aria-label="${t("Search candidates", "Buscar candidatos")}" placeholder="${t("Search candidates", "Buscar candidatos")}" value="${h(query)}"></label><select id="candidate-order" aria-label="${t("Sort candidates", "Ordenar candidatos")}"><option value="desc" ${order === "desc" ? "selected" : ""}>${t("Highest score", "Mayor puntuación")}</option><option value="asc" ${order === "asc" ? "selected" : ""}>${t("Lowest score", "Menor puntuación")}</option><option value="name" ${order === "name" ? "selected" : ""}>${t("Name", "Nombre")}</option></select></div></div><div id="ranking-results">${rankingTable(project, query, order, t)}</div>`;
  return shell(`<div lang="${h(project.language)}"><a class="breadcrumbs" href="${h(scope?.backPath ?? "#/workspace")}">${icon("back", 17)} ${scope ? h(scope.backLabel) : t("All processes", "Todos los procesos")}</a>
    <div class="workspace-heading compact"><div>${isSample ? `<span class="report-label">Sample report</span>` : ""}${isGemini ? `<span class="report-label">${t("Reviewed by Gemini", "Revisado por Gemini")}</span>` : ""}<h1>${h(project.title)}</h1><p>${scope ? `${h(scope.project.name)} · ` : ""}${countLabel(project.results.length, t)} · ${project.criteria.length} ${t("criteria", "criterios")}</p></div>
    <div class="report-actions">${isSample ? "" : `<button class="button btn-outline" data-action="confirm-revise">${icon("edit", 16)} ${project.roleId ? t("Revise batch", "Editar lote") : t("Revise process", "Editar proceso")}</button>`}<button class="button btn-primary" data-action="download-csv">${icon("download", 17)} ${t("Export CSV", "Exportar CSV")}</button></div></div>
    <div class="workspace-panel report-panel"><nav class="report-tabs" aria-label="${t("Report views", "Secciones del informe")}">${tabs.map((tab, index) => `<button data-action="report-tab" data-index="${index}" class="${panel === index ? "active" : ""}" aria-pressed="${panel === index}">${icon(["trophy", "list", "file"][index], 17)} ${tab}</button>`).join("")}</nav><section class="report-content">${body}</section></div>
    <p class="info-line">${icon("check", 17)} ${isGemini ? t("Verify Gemini’s evidence against the original resumes before making a hiring decision.", "Verifica la evidencia de Gemini con los currículums originales antes de tomar una decisión.") : t("Review the original resumes before making a hiring decision.", "Revisa los currículums originales antes de tomar una decisión.")}</p></div>`, isSample);
}

export function candidateDetails(project, candidate) {
  const t = reportText(project.language);
  const isGemini = candidate.geminiSummary !== undefined;
  return `<div lang="${h(project.language)}"><div class="modal-head"><div class="candidate-title">${avatar(candidate.name, candidate.rank - 1)}<div><p class="eyebrow">${t("CANDIDATE SCORECARD", "EVALUACIÓN DEL CANDIDATO")}</p><h2>${h(candidate.name)}</h2></div></div><button class="icon-button subtle" data-action="close-dialog" aria-label="${t("Close", "Cerrar")}">${icon("x", 21)}</button></div>
    <div class="candidate-meta"><span>${pill(`${t("Rank", "Posición")} ${candidate.rank}`, "pill-green")} <strong>${score(candidate.score)} / 5</strong></span><button class="button btn-outline" data-action="download-resume" data-id="${h(candidate.id)}">${icon("download", 17)} ${t("Download resume", "Descargar currículum")}</button></div>
    ${isGemini ? `<p class="eyebrow">${t("GEMINI EVIDENCE NOTES", "NOTAS DE EVIDENCIA DE GEMINI")}</p><p>${h(candidate.geminiSummary)}</p>`
      : `<button class="button btn-outline" data-action="gemini-assist" data-id="${h(candidate.id)}">${t("Review evidence with Gemini", "Revisar evidencia con Gemini")}</button>`}
    <ul class="dimension-list">${candidate.dimensions.map(dimension => `<li><div><h3>${h(dimension.name)}</h3><strong>${score(dimension.score)} / 5</strong></div><small>${dimension.weight}% ${t("weight", "de peso")}</small>
      <p>${dimension.found.length ? `${t("Matched terms", "Términos encontrados")}: ${h(dimension.found.join(", "))}` : t("No matching evidence terms found.", "No se encontraron términos de evidencia.")}</p>
      ${dimension.evidence.map((excerpt, index) => `<blockquote>${h(excerpt)}${dimension.explanations?.[index] ? `<br><small>${h(dimension.explanations[index])}</small>` : ""}</blockquote>`).join("")}
      ${dimension.verify?.length ? `<p><strong>${t("Points to verify", "Puntos por verificar")}</strong> ${h(dimension.verify.join(" · "))}</p>` : ""}</li>`).join("")}</ul></div>`;
}

export function geminiReviewForm(project, candidate, { hasKey, message = "" }) {
  const t = reportText(project.language);
  const keyField = hasKey
    ? `<p class="ai-review-note">${t("Using the Gemini API key saved in this browser.", "Se usará la clave de API de Gemini guardada en este navegador.")}</p>
       <button class="button btn-text" type="button" data-action="forget-gemini-key" data-id="${h(candidate.id)}">${t("Remove saved key", "Eliminar clave guardada")}</button>`
    : `<label class="field" for="gemini-api-key">${t("Gemini API key", "Clave de API de Gemini")}<input id="gemini-api-key" name="apiKey" type="password" autocomplete="off" spellcheck="false" required></label>
       <p class="ai-review-note">${t("Use your own key. Fieldnote saves it in this browser for future reviews.", "Usa tu propia clave. Fieldnote la guarda en este navegador para futuras revisiones.")}</p>`;
  return `<div lang="${h(project.language)}"><div class="modal-head"><div><p class="eyebrow">${t("OPTIONAL GEMINI EVIDENCE REVIEW", "REVISIÓN OPCIONAL CON GEMINI")}</p><h2>${h(candidate.name)}</h2></div><button class="icon-button subtle" data-action="close-dialog" aria-label="${t("Close", "Cerrar")}">${icon("x", 21)}</button></div>
    <p class="ai-review-note">${t(
      "This sends the resume text, job description, and scorecard to Google for evidence notes. For real resumes, use a Gemini project with active billing and confirm you have permission to share the data.",
      "Esto envía el texto del currículum, la descripción del puesto y los criterios a Google para buscar evidencia. Para currículums reales, usa un proyecto de Gemini con facturación activa y confirma que tienes permiso para compartir los datos.",
    )}</p>
    <form id="gemini-form" method="post" data-candidate-id="${h(candidate.id)}">${keyField}
      <p id="gemini-message" class="form-message" role="status" ${message ? "" : "hidden"}>${h(message)}</p>
      <div class="wizard-actions">${backToScorecard(candidate, t)}<button class="button btn-primary" type="submit">${t("Send resume for review", "Enviar currículum para revisión")}</button></div>
    </form></div>`;
}

function backToScorecard(candidate, t) {
  return `<button type="button" class="button btn-outline" data-action="candidate" data-id="${h(candidate.id)}">${t("Back to scorecard", "Volver a la evaluación")}</button>`;
}

export function geminiReviewResult(project, candidate, review) {
  const t = reportText(project.language);
  return `<div lang="${h(project.language)}"><div class="modal-head"><div><p class="eyebrow">${t("GEMINI EVIDENCE NOTES", "NOTAS DE EVIDENCIA DE GEMINI")}</p><h2>${h(candidate.name)}</h2></div><button class="icon-button subtle" data-action="close-dialog" aria-label="${t("Close", "Cerrar")}">${icon("x", 21)}</button></div>
    <p class="ai-review-note">${t("AI-generated notes may be inaccurate. Verify each finding against the original resume.", "Las notas generadas por IA pueden ser inexactas. Verifica cada hallazgo con el currículum original.")}</p>
    <p>${h(review.summary)}</p>
    <ul class="dimension-list">${review.criteria.map(item => `<li><h3>${h(item.name)}</h3>
      ${item.evidence.length ? item.evidence.map(evidence => `<blockquote>${h(evidence.quote)}<br><small>${h(evidence.explanation)}</small></blockquote>`).join("") : `<p>${t("No direct supporting quote returned.", "No se encontró una cita de respaldo directa.")}</p>`}
      ${item.verify.length ? `<p><strong>${t("Points to verify", "Puntos por verificar")}</strong> ${h(item.verify.join(" · "))}</p>` : ""}</li>`).join("")}</ul>
    ${backToScorecard(candidate, t)}</div>`;
}

export const messagePage = (title, message) => shell(`<section class="workspace-panel empty-state"><span class="empty-icon">${icon("folder", 25)}</span><h1>${h(title)}</h1><p>${h(message)}</p><a class="button btn-primary" href="#/workspace">Back to workspace ${icon("arrow", 16)}</a></section>`);
