export const MAX_RESUMES = 400;
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_RESUME_CHARS = 200_000;
export const SUPPORTED_FILES = ".pdf,.docx,.doc,.jpg,.jpeg,.png,.txt";
export const MAX_CRITERIA = 10;

const vocabulary = [
  ["Technical skills", "Habilidades técnicas", "javascript, typescript, react, python, sql, node.js, java, aws, docker, kubernetes, git, html, css, graphql, terraform, azure, linux, figma, excel, tableau, power bi"],
  ["Role experience", "Experiencia en el puesto", "product management, project management, operations, product design, ux research, user research, account management, recruitment, customer success, data analysis, api development, soporte técnico, gestión de proyectos, operaciones, análisis de datos, investigación de usuarios"],
  ["Commercial skills", "Habilidades comerciales", "b2b, prospecting, outbound, crm, salesforce, hubspot, negotiation, quota, closing, pipeline, lead generation, account planning, consultative selling, prospección, negociación, ventas"],
  ["Execution and impact", "Ejecución e impacto", "launch, delivery, automation, testing, analytics, reporting, roadmap, retention, conversion, metrics, experimentation, performance, a/b testing, automatización, informes, retención, métricas, pruebas"],
  ["Collaboration", "Colaboración", "stakeholder, communication, cross-functional, team leadership, mentoring, facilitation, documentation, liderazgo, comunicación, documentación, colaboración"],
  ["Professional training", "Formación profesional", "certification, certified, bachelor's, master’s, degree, mba, licenciatura, certificación, maestría, ingeniería"],
];

const stopWords = new Set(`about above across after also among and are based been being both build can candidate candidates como con contra could cual cuando cules cuenta cada cuales deber desea desde durante ella ellos entre eran eres esas esta estas este estos great have helps hiring into job join looking make must needs needed only our over para part per por porque puesto que resume role said should sobre some strong such sus than that the their them then there these they this through todos trabaje trabajo una uno unos use using want we're were what when where which while will with within work would years you your mínimo menos equipo experiencia requisitos years experience required prefer preferred responsabilidades abilities habilidades skills knowledge`.split(/\s+/));

export const sampleRole = {
  title: "Product Designer",
  description: "We are looking for a Product Designer to lead Figma design, prototyping and design systems, conduct user research and usability testing, and use analytics to measure product outcomes. You will partner with cross-functional teams, guide stakeholder communication and maintain clear documentation.",
  language: "en",
};

export const sampleCriteria = [
  { name: "Design craft", terms: "figma, design systems, prototyping, interaction design, accessibility, visual design", weight: 35 },
  { name: "User research", terms: "user research, usability testing, interviews, surveys, synthesis", weight: 30 },
  { name: "Execution and impact", terms: "analytics, product metrics, experimentation, launch, conversion", weight: 20 },
  { name: "Collaboration", terms: "stakeholder, cross-functional, documentation, mentoring", weight: 15 },
];

export const sampleResumes = [
  ["Avery Morgan", "Senior product designer using Figma, design systems, prototyping, interaction design, accessibility and visual design. Led user research, usability testing, interviews, surveys and synthesis. Used analytics, product metrics and experimentation to increase conversion. Cross-functional stakeholder partnership, documentation and mentoring."],
  ["Jordan Rivera", "Product designer in Figma, design systems, prototyping, interaction design and accessibility. Led user research, usability testing and interviews through synthesis. Used analytics, product metrics and conversion data after launch. Cross-functional work, stakeholder reviews and documentation."],
  ["Taylor Kim", "Product design lead in Figma, design systems, prototyping, visual design and accessibility. Ran user research, interviews and synthesis. Used analytics, product metrics and experimentation to improve conversion and direct launch plans. Maintained stakeholder relationships, documentation and mentoring."],
  ["Casey Patel", "UX designer using Figma, prototyping, interaction design and visual design. Conducted user research, usability testing and surveys. Owned a feature launch and cross-functional stakeholder documentation."],
].map(([name, text], index) => ({ id: `sample-${index}`, name, filename: `${name}.txt`, text, sample: true }));

export const localText = (language, en, es) => language === "es" ? es : en;

export function normalize(value) {
  return String(value).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}+#.'-]+/gu, " ").trim();
}

export function termsFrom(value) {
  const terms = new Map();
  for (const part of String(value).split(/[,;\n]+/)) {
    const term = part.trim();
    const key = normalize(term);
    if (/[\p{L}\p{N}]/u.test(key) && !terms.has(key)) terms.set(key, term);
  }
  return [...terms.values()];
}

export function containsTerm(normalizedText, term) {
  const escaped = normalize(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Boolean(escaped && new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, "u").test(normalizedText));
}

export function guessLanguage(value) {
  const tokens = normalize(value).split(/\W+/);
  const spanish = tokens.filter(word => /^(el|la|los|las|una|con|para|que|buscamos|experiencia|requisitos|gestionar|del|debe)$/.test(word)).length;
  const english = tokens.filter(word => /^(the|and|for|with|are|from|must|our|will|this|has|who|required)$/.test(word)).length;
  return spanish > english && spanish >= 2 ? "es" : "en";
}

export function generateCriteria(description, language = guessLanguage(description)) {
  const normalized = normalize(description);
  const matches = vocabulary.flatMap(([english, spanish, values]) => {
    const terms = termsFrom(values).filter(term => containsTerm(normalized, term));
    return terms.length ? [{ name: localText(language, english, spanish), terms: terms.join(", "), size: terms.length }] : [];
  });
  const includedTerms = new Set(matches.flatMap(criterion => termsFrom(criterion.terms).flatMap(term => normalize(term).split(" "))));
  const general = new Map();
  for (const token of normalized.match(/[\p{L}][\p{L}\p{N}+#-]{3,}/gu) ?? []) {
    if (!stopWords.has(token) && !includedTerms.has(token)) general.set(token, (general.get(token) ?? 0) + 1);
  }
  const keyTerms = [...general].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([term]) => term);
  if (keyTerms.length && matches.length < 5) {
    matches.push({ name: localText(language, "Role requirements", "Requisitos del puesto"), terms: keyTerms.join(", "), size: Math.min(keyTerms.length, 3) });
  }
  if (!matches.length) return [];
  const ranked = matches.sort((a, b) => b.size - a.size).slice(0, 5);
  const total = ranked.reduce((sum, item) => sum + item.size, 0);
  let remaining = 100;
  return ranked.map(({ name, terms, size }, index) => {
    const weight = index === ranked.length - 1 ? remaining : Math.round(size * 100 / total);
    remaining -= weight;
    return { name, terms, weight };
  });
}

export function weightTotal(criteria) {
  return criteria.reduce((total, criterion) => total + Number(criterion.weight), 0);
}

export function validateCriteria(criteria, language = "en") {
  const t = (en, es) => localText(language, en, es);
  if (!criteria.length || criteria.length > MAX_CRITERIA) return t("Use between 1 and 10 criteria.", "Usa entre 1 y 10 criterios.");
  const names = new Set();
  for (const criterion of criteria) {
    const name = normalize(criterion.name);
    if (!name || !termsFrom(criterion.terms).length) return t("Give every criterion a name and at least one evidence term.", "Añade un nombre y al menos un término de evidencia por criterio.");
    if (names.has(name)) return t("Give each criterion a unique name.", "Usa un nombre distinto para cada criterio.");
    names.add(name);
    const weight = Number(criterion.weight);
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) return t("Use whole-number weights between 1 and 100.", "Usa pesos enteros entre 1 y 100.");
  }
  return weightTotal(criteria) === 100 ? "" : t("Weights must add up to 100%.", "Los pesos deben sumar el 100%.");
}

export function validateFile(file, language = "en") {
  const t = (en, es) => localText(language, en, es);
  const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
  if (!SUPPORTED_FILES.split(",").includes(extension)) return t("Unsupported file type.", "Formato de archivo no compatible.");
  if (!file.size) return t("This file is empty.", "Este archivo está vacío.");
  if (file.size > MAX_FILE_BYTES) return t("The file exceeds 15 MB.", "El archivo supera los 15 MB.");
  return "";
}

export function findEvidence(text, term) {
  const segments = text.split(/(?<=[.!?])\s+|\n+/);
  const segment = segments.find(value => containsTerm(normalize(value), term)) ?? "";
  if (segment.length <= 220) return segment.trim();
  const words = segment.trim().split(/\s+/);
  const termLength = term.split(/\s+/).length;
  const index = words.findIndex((_, i) => containsTerm(normalize(words.slice(i, i + termLength).join(" ")), term));
  if (index < 0) return `${segment.slice(0, 219)}…`;
  const start = Math.max(0, index - 10);
  const end = Math.min(words.length, index + termLength + 14);
  return `${start ? "…" : ""}${words.slice(start, end).join(" ")}${end < words.length ? "…" : ""}`;
}

export function weightedCandidate({ id, name, filename, sample }, dimensions) {
  const score = dimensions.reduce((total, dimension) => total + dimension.score * dimension.weight / 100, 0);
  return { id, name, filename, sample: Boolean(sample), score: Math.round(score * 100) / 100, dimensions };
}

export function rankCandidates(candidates, language = "en") {
  return [...candidates].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, language) || a.id.localeCompare(b.id))
    .map((candidate, index) => ({ ...candidate, rank: index + 1 }));
}

export function evaluate(role, criteria, resumes) {
  const error = validateCriteria(criteria, role.language);
  if (error) throw new Error(error);
  if (!resumes.length || resumes.length > MAX_RESUMES) throw new Error(localText(role.language, "Add between 1 and 400 resumes.", "Añade entre 1 y 400 currículums."));
  const candidates = resumes.map(resume => {
    const normalized = normalize(resume.text);
    const dimensions = criteria.map(({ name, terms, weight }) => {
      const targets = termsFrom(terms);
      const found = targets.filter(term => containsTerm(normalized, term));
      return {
        name, weight: Number(weight), score: Math.round(500 * found.length / targets.length) / 100,
        found, missing: targets.filter(term => !found.includes(term)),
        evidence: [...new Set(found.map(term => findEvidence(resume.text, term)).filter(Boolean))].slice(0, 4),
      };
    });
    return weightedCandidate(resume, dimensions);
  });
  return rankCandidates(candidates, role.language || "en");
}

export function comparison(candidate, language = "en") {
  const dimensions = [...candidate.dimensions].sort((a, b) => b.score - a.score || b.weight - a.weight);
  const gaps = [...dimensions].filter(item => item.missing.length).sort((a, b) => a.score - b.score || b.weight - a.weight);
  return {
    strengths: dimensions.filter(item => item.found.length).slice(0, 2),
    gaps: gaps.slice(0, 2),
    questions: (gaps.length ? gaps : dimensions).slice(0, 3).map(item => {
      const topic = (item.missing.length ? item.missing : item.found).slice(0, 2).join(localText(language, " or ", " o "));
      return localText(language, `Describe a project where you used ${topic}. What did you own, and how did you measure the outcome?`, `Describe un proyecto en el que utilizaste ${topic}. ¿De qué fuiste responsable y cómo mediste el resultado?`);
    }),
  };
}

export function rankingCsv(criteria, results, language = "en") {
  const header = [localText(language, "Rank", "Posición"), localText(language, "Candidate", "Candidato"), localText(language, "Score out of 5", "Puntuación sobre 5"), ...criteria.map(item => item.name)];
  const rows = results.map(item => [item.rank, item.name, item.score.toFixed(2), ...item.dimensions.map(dimension => dimension.score.toFixed(2))]);
  return "\uFEFF" + [header, ...rows].map(row => row.map(value => {
    const text = String(value);
    const safe = /^[\t\r\n]|^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

export function candidateName(filename) {
  return filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/^(cv|resume|résumé)\s+|\s+(cv|resume|résumé)$/gi, "").replace(/\s+/g, " ").trim() || filename;
}
