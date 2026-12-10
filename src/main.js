import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./style.css";
import "./workspace.css";
import {
  MAX_CRITERIA, MAX_RESUMES, MAX_RESUME_CHARS, candidateName, generateCriteria, guessLanguage, normalize, rankCandidates, rankingCsv,
  sampleCriteria, sampleResumes, sampleRole, validateCriteria, validateFile, weightTotal,
} from "./screening.js";
import { GeminiKeyError, reviewCandidateWithGemini, screenCandidateWithGemini } from "./gemini.js";
import { createFileReader } from "./files.js";
import { GOOGLE_PRODUCTS, projectPath, rolePath, validateProject } from "./hiring.js";
import { dashboard, projectForm, projectOverview, roleOverview } from "./hiring-view.js";
import * as db from "./storage.js";
import { contentPage, escapeHtml as h, exampleRanking, landing, reportText, samplePreview } from "./views.js";
import { candidateDetails, geminiReviewForm, geminiReviewResult, messagePage, rankingTable, report, wizard } from "./workspace-view.js";

const root = document.querySelector("#app");
const example = { ...sampleRole, criteria: sampleCriteria, results: exampleRanking };
const state = { page: "", token: 0, project: null, scope: null, editingProject: null, busy: false, transitioning: false, progress: "", uploadNotice: [], preview: 0, panel: 0, query: "", order: "desc" };
let saveTimer;
let saveQueue = Promise.resolve();
let toast;
let geminiRequest;
let batchRequest;

const readHash = () => location.hash.startsWith("#/") ? location.hash.slice(2).split("/").filter(Boolean) : [];
const isCurrent = (project) => state.project === project && state.page === "wizard";
const show = (markup) => {
  geminiRequest?.abort();
  root.innerHTML = markup;
};
const sortProjects = (projects) => projects.sort((a, b) => b.updatedAt - a.updatedAt);

function renderWizard() {
  show(wizard(state.project, state.busy, state.progress, state.uploadNotice, {
    scope: state.scope, isRoleSetup: state.project.roleSetup,
    hasGeminiKey: state.project.step === 3 && Boolean(db.getGeminiKey()),
  }));
}

function renderReport() {
  show(report(state.project, state.panel, state.query, state.order, state.page === "example", state.scope));
}

function scrollToAnchor(behavior = "auto") {
  if (!location.hash || location.hash.startsWith("#/")) return false;
  const target = document.getElementById(location.hash.slice(1));
  if (!target) return false;
  target.scrollIntoView({ behavior });
  return true;
}

function freshProject() {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), title: "", description: "", language: "en", outputLanguage: "auto",
    criteria: [], resumes: [], step: 0, results: null, createdAt: now, updatedAt: now,
  };
}

function roleScope(project, role) {
  return {
    project, role,
    backPath: role ? rolePath(project.id, role.id) : projectPath(project.id),
    backLabel: role ? `Back to ${role.title}` : `Back to ${project.name}`,
  };
}

function missing(title, detail) {
  state.page = "missing";
  show(messagePage(title, detail));
}

async function openHiringRoute([id, section, roleId, action], token) {
  if (id === "new") {
    state.page = "project-form";
    show(projectForm(null));
    return;
  }
  const project = id && await db.getHiringProject(id);
  if (token !== state.token) return;
  if (!project) {
    missing("Project unavailable", "Open the workspace to find your saved projects.");
    return;
  }
  if (section === "edit") {
    state.page = "project-form";
    state.editingProject = project;
    show(projectForm(project));
    return;
  }
  if (!section) {
    const roles = await db.getRoles(project.id);
    if (token !== state.token) return;
    state.page = "hiring-project";
    show(projectOverview(project, roles.sort((a, b) => a.title.localeCompare(b.title))));
    return;
  }
  if (section !== "role" || !roleId) {
    missing("Page unavailable", "Open your hiring project to find its roles.");
    return;
  }
  const role = roleId !== "new" ? await db.getRole(roleId) : null;
  if (token !== state.token) return;
  if (roleId !== "new" && role?.hiringProjectId !== project.id) {
    missing("Role unavailable", "Open your hiring project to find its roles.");
    return;
  }
  const scope = roleScope(project, role);
  if (roleId === "new" || action === "edit") {
    state.page = "wizard";
    state.scope = scope;
    state.project = { ...freshProject(), ...role, roleSetup: true };
    renderWizard();
  } else if (action === "screen") {
    const { title, description, language, outputLanguage, criteria, criteriaSource } = role;
    state.page = "wizard";
    state.scope = scope;
    state.project = {
      ...freshProject(), title, description, language, outputLanguage, criteria, criteriaSource,
      roleId: role.id, hiringProjectId: project.id, step: 2,
    };
    renderWizard();
  } else if (!action) {
    const batches = await db.getRoleScreenings(role.id);
    if (token !== state.token) return;
    state.page = "role";
    show(roleOverview(project, role, sortProjects(batches)));
  } else {
    missing("Page unavailable", "Open your hiring project to find its roles.");
  }
}

async function openScreening(id, view, token) {
  const project = id === "new" ? freshProject() : await db.getProject(id);
  if (token !== state.token) return;
  if (!project) {
    missing("Process unavailable", "It may have been deleted or created in a different browser.");
    return;
  }
  if (project.roleId) {
    const [hiringProject, role] = await Promise.all([
      db.getHiringProject(project.hiringProjectId), db.getRole(project.roleId),
    ]);
    if (token !== state.token) return;
    if (hiringProject && role) state.scope = roleScope(hiringProject, role);
  }
  state.project = project;
  if (project.results) {
    state.page = "report";
    if (view !== "report") history.replaceState(null, "", `#/workspace/${project.id}/report`);
    renderReport();
  } else {
    state.page = "wizard";
    if (view === "report") history.replaceState(null, "", `#/workspace/${project.id}`);
    renderWizard();
  }
}

async function route() {
  flushAutosave();
  const hasAnchor = location.hash.length > 1 && !location.hash.startsWith("#/");
  const [page = hasAnchor ? "about" : "workspace", id, ...rest] = readHash();
  if (page === "about" && state.page === "home") {
    if (!scrollToAnchor("smooth")) window.scrollTo(0, 0);
    return;
  }
  geminiRequest?.abort();
  batchRequest?.abort();
  const token = ++state.token;
  Object.assign(state, { project: null, scope: null, editingProject: null, busy: false, transitioning: false, progress: "", uploadNotice: [], panel: 0, query: "", order: "desc" });
  try {
    if (page === "workspace") {
      document.title = "Hiring workspace — Fieldnote";
      await saveQueue.catch(() => {});
      if (token !== state.token) return;
      if (!id) {
        const [projects, roles, screenings] = await Promise.all([db.getHiringProjects(), db.getAllRoles(), db.getProjects()]);
        if (token !== state.token) return;
        state.page = "dashboard";
        show(dashboard(sortProjects(projects), roles, sortProjects(screenings.filter(batch => !batch.roleId))));
      } else if (id === "project") {
        await openHiringRoute(rest, token);
      } else {
        await openScreening(id, rest[0], token);
      }
    } else if (page === "example") {
      state.page = "example";
      state.project = example;
      document.title = "Example report — Fieldnote";
      renderReport();
    } else if (page === "privacy" || page === "guides") {
      state.page = page;
      document.title = page === "privacy" ? "Privacy — Fieldnote" : "Hiring guides — Fieldnote";
      show(contentPage(page, id));
    } else if (page === "about") {
      state.page = "home";
      document.title = "Fieldnote — Find the signal in every resume";
      show(landing(state.preview));
    } else {
      missing("Page unavailable", "Open the workspace to find your processes.");
    }
    if (token !== state.token) return;
    if (!scrollToAnchor()) window.scrollTo(0, 0);
  } catch (error) {
    if (token !== state.token) return;
    console.error(error);
    state.page = "storage-error";
    show(messagePage("Could not open the workspace", "Check whether browser storage is available, then reopen the workspace."));
  }
}

function persist(project, files = [], removed = [], expectedUpdatedAt) {
  if (project.roleSetup) return Promise.resolve();
  clearTimeout(saveTimer);
  saveTimer = undefined;
  const previousUpdatedAt = project.updatedAt;
  project.updatedAt = Math.max(Date.now(), (previousUpdatedAt ?? 0) + 1);
  const snapshot = structuredClone(project);
  saveQueue = saveQueue.catch(() => {}).then(() => db.saveProject(snapshot, files, removed, expectedUpdatedAt));
  return saveQueue.then(() => {
    if (isCurrent(project) && (location.hash === "#/workspace/new" || location.hash.endsWith("/screen"))) {
      history.replaceState(null, "", `#/workspace/${project.id}`);
    }
  }, error => {
    if (project.updatedAt === snapshot.updatedAt) project.updatedAt = previousUpdatedAt;
    throw error;
  });
}

function formMessage(message) {
  const element = document.getElementById("form-message");
  if (element) {
    element.textContent = message;
    element.hidden = !message;
  }
}

function saveError() {
  formMessage("Changes could not be saved. Check available browser storage and try again.");
}

function flushAutosave() {
  if (saveTimer && state.project) persist(state.project).catch(saveError);
}

function scheduleSave(project) {
  if (project.roleSetup) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persist(project).catch(saveError), 250);
}

function notice(message) {
  const area = document.getElementById("toast-area");
  if (!area) return;
  clearTimeout(toast);
  const element = document.createElement("p");
  element.textContent = message;
  area.replaceChildren(element);
  toast = setTimeout(() => element.remove(), 3500);
}

function updateProgress(message) {
  state.progress = message;
  const element = document.getElementById("progress-message");
  if (element) {
    element.textContent = message;
    element.hidden = !message;
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dialog(html) {
  const modal = document.getElementById("modal");
  geminiRequest?.abort();
  document.getElementById("modal-content").innerHTML = html;
  modal.setAttribute("aria-labelledby", "modal-title");
  const heading = modal.querySelector("h2");
  heading.id = "modal-title";
  if (!modal.open) modal.showModal();
  else {
    heading.tabIndex = -1;
    heading.focus();
  }
}

root.addEventListener("close", ({ target }) => {
  if (target.id === "modal" && !target.open && target.querySelector("#gemini-form")) {
    geminiRequest?.abort();
    target.querySelector("#modal-content").replaceChildren();
  }
}, true);

function confirmDialog(title, description, action, id, label) {
  dialog(`<div class="confirmation"><h2>${h(title)}</h2><p>${h(description)}</p><div><button data-action="close-dialog" class="button btn-outline" autofocus>Cancel</button><button data-action="${action}" data-id="${h(id)}" class="button ${action === "delete" ? "btn-danger" : "btn-primary"}">${h(label)}</button></div></div>`);
}

async function navigateStep(project, step) {
  if (state.transitioning || state.busy) return;
  state.transitioning = true;
  const previous = project.step;
  const draft = project.geminiDraft;
  project.step = step;
  if (previous === 3 && step < 3) delete project.geminiDraft;
  try { await persist(project); }
  catch (error) {
    project.step = previous;
    if (draft) project.geminiDraft = draft;
    throw error;
  }
  finally { if (isCurrent(project)) state.transitioning = false; }
  if (!isCurrent(project)) return;
  renderWizard();
  document.querySelector(".wizard-panel h2")?.scrollIntoView({ block: "nearest" });
}

function suggestCriteria(project) {
  project.criteria = project.description === sampleRole.description && project.language === "en"
    ? structuredClone(sampleCriteria) : generateCriteria(project.description, project.language);
  project.criteriaSource = project.description;
}

async function saveConfiguredRole(project) {
  const { project: hiringProject } = state.scope;
  const { id, title, description, criteria, criteriaSource, language, outputLanguage } = project;
  state.transitioning = true;
  const button = document.querySelector("#wizard-form button[type=submit]");
  button.disabled = true;
  try {
    await db.saveRole({
      id, title, description, criteria, criteriaSource, language, outputLanguage,
      nameKey: normalize(title), hiringProjectId: hiringProject.id, updatedAt: Date.now(),
    });
    if (isCurrent(project)) location.hash = rolePath(hiringProject.id, id);
  } catch (error) {
    if (!isCurrent(project)) return;
    state.transitioning = false;
    button.disabled = false;
    formMessage(error.name === "ConstraintError" ? "A role with this name already exists in the project." : "The role could not be saved. Check browser storage and try again.");
  }
}

async function nextStep(form) {
  const project = state.project;
  if (state.busy || state.transitioning || state.page !== "wizard") return;
  formMessage("");
  try {
    if (project.step === 0) {
      project.title = project.title.trim();
      project.description = project.description.trim();
      if (!normalize(project.title) || project.title.length > 100 || project.description.length < 20 || project.description.length > 30000) {
        formMessage("Enter a role name and a job description of at least 20 characters.");
        document.querySelector(project.title ? "[name=description]" : "[name=title]")?.focus();
        return;
      }
      const language = project.outputLanguage === "auto" ? guessLanguage(project.description) : project.outputLanguage;
      const postingChanged = project.criteriaSource !== project.description || project.language !== language;
      project.language = language;
      if (!project.criteria.length || (!project.roleSetup && postingChanged)) suggestCriteria(project);
    }
    if (project.step >= 1) {
      const errors = validateCriteria(project.criteria, "en");
      if (errors) { formMessage(errors); return; }
      if (project.roleSetup) { await saveConfiguredRole(project); return; }
    }
    if (project.step >= 2) {
      if (!project.resumes.length) { formMessage("Add at least one resume before continuing."); return; }
      const unnamed = project.resumes.findIndex(item => !item.name.trim());
      if (unnamed >= 0) { formMessage("Enter a name for every candidate."); document.getElementById(`resume-${unnamed}`)?.focus(); return; }
      project.resumes.forEach(item => { item.name = item.name.trim(); });
    }
    if (project.step < 2) {
      await navigateStep(project, project.step + 1);
      return;
    }
    const keyInput = form.elements.apiKey;
    const apiKey = keyInput ? keyInput.value.trim() : db.getGeminiKey();
    if (project.step === 2) {
      await navigateStep(project, 3);
    } else if (!apiKey) {
      renderWizard();
      formMessage("Enter a Gemini API key to review these resumes.");
    }
    if (apiKey && isCurrent(project)) {
      if (keyInput) db.setGeminiKey(apiKey);
      await runGeminiBatch(project, apiKey);
    } else if (isCurrent(project)) {
      document.querySelector("#wizard-form [name=apiKey]")?.focus();
    }
  } catch (error) {
    if (!isCurrent(project)) return;
    state.busy = false;
    state.progress = "";
    renderWizard();
    formMessage(error.message || "Could not start the Gemini review. Try again.");
  }
}

async function runGeminiBatch(project, apiKey) {
  const controller = new AbortController();
  batchRequest = controller;
  const running = () => isCurrent(project) && !controller.signal.aborted;
  state.busy = true;
  state.progress = "Starting Gemini review…";
  renderWizard();
  let message = "";
  try {
    const review = async lock => {
      if (!lock) throw new Error("This screening is already running in another tab.");
      const saved = await db.getProject(project.id);
      if (!running()) return;
      if (saved?.updatedAt !== project.updatedAt) throw new Error("This screening changed in another tab. Reload to continue.");

      for (let index = project.geminiDraft?.length ?? 0; index < project.resumes.length; index++) {
        if (!running()) return;
        const candidate = project.resumes[index];
        updateProgress(`Gemini is reviewing resume ${index + 1} of ${project.resumes.length} · ${candidate.name}`);
        const source = candidate.sample
          ? sampleResumes.find(item => item.id === candidate.id)
          : await db.getFile(candidate.id);
        if (!running()) return;
        if (!source?.text) throw new Error(`The saved text for ${candidate.name} is unavailable. Go back and upload this resume again.`);
        const result = await screenCandidateWithGemini({
          apiKey, role: project, criteria: project.criteria, resumeText: source.text, signal: controller.signal,
        }, candidate);
        if (!running()) return;
        const previous = project.geminiDraft;
        project.geminiDraft = [...(previous ?? []), result];
        try { await persist(project, [], [], project.updatedAt); }
        catch (error) { project.geminiDraft = previous; throw error; }
      }
      if (!running()) return;
      const draft = project.geminiDraft;
      project.results = rankCandidates(draft, project.language);
      delete project.geminiDraft;
      try { await persist(project, [], [], project.updatedAt); }
      catch (error) {
        project.results = null;
        project.geminiDraft = draft;
        throw error;
      }
      if (isCurrent(project)) location.hash = `#/workspace/${project.id}/report`;
    };
    if (navigator.locks) await navigator.locks.request(`fieldnote-screening:${project.id}`, { ifAvailable: true }, review);
    else await review(true);
  } catch (error) {
    if (running()) {
      if (error instanceof GeminiKeyError && db.getGeminiKey() === apiKey) db.setGeminiKey("");
      message = error.message || "Gemini could not finish the review. Try again.";
    }
  } finally {
    if (batchRequest === controller) batchRequest = undefined;
    if (isCurrent(project) && !project.results) {
      state.busy = false;
      state.progress = controller.signal.aborted ? "Gemini review paused." : "";
      renderWizard();
      formMessage(message);
    }
  }
}

async function acceptFiles(fileList, kind) {
  const project = state.project;
  if (state.page !== "wizard" || state.busy || state.transitioning || !fileList.length) return;
  if ((kind === "job-file" && project.step !== 0) || (kind === "resume-files" && project.step !== 2)) return;
  const files = [...fileList];
  const reader = createFileReader();
  state.busy = true;
  state.progress = kind === "job-file" ? "Reading job posting…" : "Preparing resumes…";
  state.uploadNotice = [];
  renderWizard();
  const original = project.resumes;
  let jobError = "";
  try {
    if (kind === "job-file") {
      const text = await reader.read(files[0], project.outputLanguage === "en" ? "en" : "es");
      if (text.length > 30000) throw new Error("Use a job posting with up to 30,000 characters.");
      project.description = text;
      if (!project.roleSetup && !project.title.trim()) project.title = candidateName(files[0].name).slice(0, 100);
      await persist(project);
    } else {
      const saved = [];
      const accepted = [];
      const rejected = [];
      const digests = new Set(project.resumes.map(item => item.digest));
      for (const [index, file] of files.entries()) {
        if (!isCurrent(project)) break;
        if (original.length + accepted.length >= MAX_RESUMES) {
          const skipped = files.length - index;
          rejected.push(`Reached the ${MAX_RESUMES}-resume limit. ${skipped} remaining ${skipped === 1 ? "file was" : "files were"} skipped.`);
          break;
        }
        updateProgress(`Reading ${index + 1} of ${files.length} · ${file.name}`);
        try {
          const issue = validateFile(file);
          if (issue) throw new Error(issue);
          const body = await file.arrayBuffer();
          const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))]
            .map(byte => byte.toString(16).padStart(2, "0")).join("");
          if (digests.has(digest)) throw new Error("Duplicate resume.");
          const text = await reader.read(file, project.language);
          if (text.length > MAX_RESUME_CHARS) throw new Error("Use a resume with up to 200,000 characters.");
          const item = { id: crypto.randomUUID(), name: candidateName(file.name).slice(0, 100), filename: file.name, digest };
          accepted.push(item);
          saved.push({ id: item.id, blob: file, text });
          digests.add(digest);
        } catch (error) {
          rejected.push(`${file.name} — ${error.message}`);
        }
      }
      project.resumes = [...original, ...accepted];
      if (saved.length) await persist(project, saved);
      if (isCurrent(project)) state.uploadNotice = rejected;
    }
  } catch (error) {
    project.resumes = original;
    jobError = error.message || "The files could not be saved.";
  } finally {
    await reader.close();
    if (isCurrent(project)) {
      state.busy = false;
      state.progress = "";
      renderWizard();
      if (jobError) formMessage(jobError);
    }
  }
}

async function submitProjectForm(form) {
  if (state.page !== "project-form" || state.transitioning) return;
  const data = new FormData(form);
  const name = String(data.get("projectName")).trim();
  const custom = String(data.get("customProduct")).trim();
  const selection = GOOGLE_PRODUCTS.filter(product => data.getAll("products").includes(product));
  const other = GOOGLE_PRODUCTS.find(product => normalize(product) === normalize(custom)) ?? custom;
  const products = [...new Set(other ? [...selection, other] : selection)];
  const issue = validateProject(name, products);
  if (issue) {
    formMessage(issue);
    (name ? form.elements.namedItem("customProduct") : form.elements.namedItem("projectName")).focus();
    return;
  }
  formMessage("");
  const token = state.token;
  const id = state.editingProject?.id ?? crypto.randomUUID();
  const button = form.querySelector("button[type=submit]");
  state.transitioning = true;
  button.disabled = true;
  try {
    await db.saveHiringProject({ id, name, products, updatedAt: Date.now() });
    if (token === state.token) location.hash = projectPath(id);
  } catch (error) {
    if (token !== state.token) return;
    state.transitioning = false;
    button.disabled = false;
    saveError();
  }
}

root.addEventListener("input", (event) => {
  const input = event.target;
  if (input.id === "candidate-search") {
    state.query = input.value;
    updateRanking();
  }
  if (state.page !== "wizard" || state.busy || !input.closest("#wizard-form")) return;
  const project = state.project;
  const index = Number(input.dataset.index);
  switch (input.name) {
    case "title": case "description": case "outputLanguage":
      project[input.name] = input.value;
      break;
    case "criterionName":
      project.criteria[index].name = input.value;
      break;
    case "weight": {
      project.criteria[index].weight = input.value;
      const total = weightTotal(project.criteria);
      const badge = document.getElementById("weight-total");
      badge.textContent = `Total ${total}%`;
      badge.classList.toggle("weight-valid", total === 100);
      break;
    }
    case "terms":
      project.criteria[index].terms = input.value;
      break;
    case "resumeName":
      project.resumes[index].name = input.value;
      break;
    default: return;
  }
  formMessage("");
  scheduleSave(project);
});

function updateRanking() {
  document.getElementById("ranking-results").innerHTML = rankingTable(state.project, state.query, state.order, reportText(state.project.language));
}

root.addEventListener("change", event => {
  const input = event.target;
  if (input.type === "file") acceptFiles(input.files, input.id);
  if (input.id === "candidate-order") { state.order = input.value; updateRanking(); }
});
root.addEventListener("submit", event => {
  if (event.target.id === "project-form") {
    event.preventDefault();
    submitProjectForm(event.target);
  } else if (event.target.id === "wizard-form") {
    event.preventDefault();
    nextStep(event.target);
  } else if (event.target.id === "gemini-form") {
    event.preventDefault();
    submitGeminiReview(event.target);
  }
});

async function submitGeminiReview(form) {
  const project = state.project;
  const candidate = project?.results?.find(item => item.id === form.dataset.candidateId);
  const submit = form.querySelector('button[type="submit"]');
  if (!candidate || submit.disabled) return;
  const t = reportText(project.language);
  const keyInput = form.elements.apiKey;
  const apiKey = keyInput ? keyInput.value.trim() : db.getGeminiKey();
  if (!apiKey) {
    openGeminiForm(project, candidate, t("Enter a Gemini API key.", "Introduce una clave de API de Gemini."));
    return;
  }
  if (keyInput) db.setGeminiKey(apiKey);
  const controller = new AbortController();
  geminiRequest = controller;
  const message = form.querySelector("#gemini-message");
  const isOpen = () => !controller.signal.aborted && state.project === project && form.closest("dialog")?.open;
  submit.disabled = true;
  if (keyInput) {
    keyInput.value = "";
    keyInput.disabled = true;
  }
  message.textContent = t("Sending resume text to Google Gemini…", "Enviando el texto del currículum a Google Gemini…");
  message.hidden = false;
  try {
    const source = candidate.sample
      ? sampleResumes.find(item => item.id === candidate.id)
      : await db.getFile(candidate.id);
    if (!isOpen()) return;
    if (!source?.text) throw new Error(t(
      "The saved resume text is unavailable. Revise the screening, remove this resume, and upload it again.",
      "El texto guardado del currículum no está disponible. Edita la evaluación, elimina este currículum y vuelve a subirlo.",
    ));
    const review = await reviewCandidateWithGemini({
      apiKey,
      role: project,
      criteria: project.criteria,
      resumeText: source.text,
      signal: controller.signal,
    });
    if (isOpen()) {
      geminiRequest = undefined;
      dialog(geminiReviewResult(project, candidate, review));
    }
  } catch (error) {
    if (isOpen()) {
      if (error instanceof GeminiKeyError && db.getGeminiKey() === apiKey) db.setGeminiKey("");
      geminiRequest = undefined;
      openGeminiForm(project, candidate, error.message || "Gemini could not review this resume. Try again.");
    }
  } finally {
    if (geminiRequest === controller) geminiRequest = undefined;
  }
}

function openGeminiForm(project, candidate, message) {
  dialog(geminiReviewForm(project, candidate, { hasKey: Boolean(db.getGeminiKey()), message }));
}

root.addEventListener("dragover", event => {
  const target = event.target.closest("[data-drop]");
  if (!target) return;
  event.preventDefault();
  if (!state.busy) target.classList.add("dragging");
});
root.addEventListener("dragleave", event => {
  const target = event.target.closest("[data-drop]");
  if (target && !target.contains(event.relatedTarget)) target.classList.remove("dragging");
});
root.addEventListener("drop", event => {
  const target = event.target.closest("[data-drop]");
  if (!target) return;
  event.preventDefault();
  target.classList.remove("dragging");
  acceptFiles(event.dataTransfer.files, target.dataset.drop);
});

root.addEventListener("click", async event => {
  const skip = event.target.closest(".skip-link");
  if (skip) {
    event.preventDefault();
    const main = document.querySelector(skip.getAttribute("href"));
    main.setAttribute("tabindex", "-1");
    main.focus();
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const { action, id, mode, index, step } = button.dataset;
  const project = state.project;
  try {
    switch (action) {
      case "menu": {
        const expanded = button.getAttribute("aria-expanded") === "true";
        button.setAttribute("aria-expanded", String(!expanded));
        document.getElementById("site-navigation").classList.toggle("open", !expanded);
        break;
      }
      case "sample-tab":
        state.preview = Number(mode);
        document.getElementById("hero-preview").innerHTML = samplePreview(state.preview);
        document.querySelector(`[data-mode="${mode}"]`)?.focus({ preventScroll: true });
        break;
      case "step-to":
        await navigateStep(project, Number(step));
        break;
      case "pause-gemini-batch":
        batchRequest?.abort();
        break;
      case "forget-batch-key":
        db.setGeminiKey("");
        renderWizard();
        document.querySelector("#wizard-form [name=apiKey]")?.focus();
        break;
      case "sample-posting":
        Object.assign(project, { title: sampleRole.title, description: sampleRole.description });
        await persist(project);
        if (isCurrent(project)) renderWizard();
        break;
      case "suggest-criteria":
        confirmDialog("Replace these criteria?", "Fieldnote will suggest a fresh scorecard from the current job description.", "regenerate-scorecard", project.id, "Replace criteria");
        break;
      case "regenerate-scorecard":
        suggestCriteria(project);
        renderWizard();
        break;
      case "add-criterion":
      case "remove-criterion":
        if (action === "add-criterion" && project.criteria.length < MAX_CRITERIA) {
          project.criteria.push({ name: "", terms: "", weight: 1 });
        } else if (action === "remove-criterion") {
          project.criteria.splice(Number(index), 1);
        }
        await persist(project);
        if (isCurrent(project)) {
          renderWizard();
          if (action === "add-criterion") document.querySelector(".criterion:last-child [name=criterionName]")?.focus();
        }
        break;
      case "sample-resumes": {
        const available = MAX_RESUMES - project.resumes.length;
        if (available < 1) { formMessage("This process already has 400 resumes."); break; }
        const existing = new Set(project.resumes.map(item => item.id));
        const samples = sampleResumes.filter(sample => !existing.has(sample.id)).slice(0, available)
          .map(({ text, ...item }) => item);
        project.resumes.push(...samples);
        await persist(project);
        if (isCurrent(project)) renderWizard();
        break;
      }
      case "remove-resume": {
        const previous = project.resumes;
        project.resumes = previous.filter(item => item.id !== id);
        try { await persist(project, [], previous.some(item => item.id === id && !item.sample) ? [id] : []); }
        catch (error) { project.resumes = previous; throw error; }
        if (isCurrent(project)) renderWizard();
        break;
      }
      case "report-tab":
        state.panel = Number(index);
        renderReport();
        document.querySelector(`.report-tabs [data-index="${index}"]`)?.focus({ preventScroll: true });
        break;
      case "candidate": {
        const candidate = project.results.find(item => item.id === id);
        if (candidate) dialog(candidateDetails(project, candidate));
        break;
      }
      case "gemini-assist":
      case "forget-gemini-key": {
        const candidate = project.results.find(item => item.id === id);
        if (!candidate) break;
        if (action === "forget-gemini-key") db.setGeminiKey("");
        openGeminiForm(project, candidate);
        break;
      }
      case "download-csv":
        download(new Blob([rankingCsv(project.criteria, project.results, project.language)], { type: "text/csv;charset=utf-8" }), `${project.title.replace(/[<>:"/\\|?*]/g, "-")}-ranking.csv`);
        break;
      case "download-resume": {
        const candidate = project.results.find(item => item.id === id);
        const sample = candidate.sample && sampleResumes.find(item => item.id === id);
        const blob = sample ? new Blob([sample.text], { type: "text/plain;charset=utf-8" }) : (await db.getFile(id))?.blob;
        if (blob) download(blob, candidate.filename);
        else notice("The original file is no longer available.");
        break;
      }
      case "confirm-delete":
        if (state.page === "role") {
          confirmDialog("Delete this batch?", "Its uploaded resumes and ranking will be removed from this browser. The role’s saved scorecard stays available.", "delete", id, "Delete batch");
        } else {
          confirmDialog("Delete this process?", "Its scorecard, uploaded originals, and ranking will be removed from this browser.", "delete", id, "Delete process");
        }
        break;
      case "delete":
        button.disabled = true;
        await saveQueue.catch(() => {});
        await db.deleteProject(id);
        await route();
        notice(state.page === "role" ? "Batch deleted." : "Process deleted.");
        break;
      case "confirm-revise":
        if (project.roleId) {
          confirmDialog("Revise this batch?", "This clears the batch report and reopens its resumes. The batch keeps the scorecard it started with.", "revise", project.id, "Revise batch");
        } else {
          confirmDialog("Revise this process?", "This clears the current report and reopens the saved job posting, scorecard, and resumes.", "revise", project.id, "Revise process");
        }
        break;
      case "revise": {
        button.disabled = true;
        const results = project.results;
        project.results = null;
        project.step = project.roleId ? 2 : 0;
        try { await persist(project); }
        catch (error) { project.results = results; throw error; }
        location.hash = `#/workspace/${project.id}`;
        break;
      }
      case "close-dialog":
        document.getElementById("modal").close();
        break;
    }
  } catch (error) {
    console.error(error);
    button.disabled = false;
    if (state.page === "wizard") saveError();
    else notice("The operation could not finish. Try again.");
  }
});

window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => {
  batchRequest?.abort();
  flushAutosave();
});
route();
