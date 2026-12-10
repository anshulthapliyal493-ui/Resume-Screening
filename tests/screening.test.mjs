import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_FILE_BYTES, MAX_RESUME_CHARS, candidateName, comparison, containsTerm, evaluate, generateCriteria, guessLanguage, normalize,
  rankingCsv, sampleCriteria, sampleResumes, sampleRole, termsFrom, validateCriteria, validateFile,
} from "../src/screening.js";
import { parseLegacyDoc } from "../src/legacy-doc.js";
import { reviewCandidateWithGemini, screenCandidateWithGemini } from "../src/gemini.js";
import { legacyDoc } from "./fixtures.mjs";

const singleton = [{ name: "Skills", weight: 100, terms: "React, Python" }];
const resume = (id, name, text) => ({ id, name, text, filename: `${id}.txt` });

test("extracts unique terms and handles accents, punctuation, and complete words", () => {
  assert.deepEqual(termsFrom(" Gestión; gestion, C++\nNode.js"), ["Gestión", "C++", "Node.js"]);
  assert.ok(containsTerm(normalize("GestiÓn, C++, Node.js. PostgreSQL"), "gestion"));
  assert.ok(containsTerm(normalize("GestiÓn, C++, Node.js."), "C++"));
  assert.ok(containsTerm(normalize("GestiÓn, C++, Node.js."), "Node.js"));
  assert.ok(!containsTerm(normalize("Reactive and PostgreSQL"), "React"));
  assert.ok(!containsTerm(normalize("Reactive and PostgreSQL"), "SQL"));
});

test("generates role-specific criteria in English and Spanish with valid weights", () => {
  for (const description of [sampleRole.description, "Buscamos una persona con experiencia en ventas, prospección, comunicación y análisis de datos."]) {
    const language = guessLanguage(description);
    assert.equal(language, description.startsWith("Buscamos") ? "es" : "en");
    const criteria = generateCriteria(description, language);
    assert.equal(validateCriteria(criteria, language), "");
    assert.ok(criteria.some(item => language === "es" ? item.terms.includes("prospección") : item.terms.includes("figma")));
  }
});

test("validates weight totals, integer range, duplicate names and missing terms", () => {
  assert.match(validateCriteria([]), /between/);
  assert.match(validateCriteria([{ ...singleton[0], terms: "" }]), /term/);
  assert.match(validateCriteria([{ ...singleton[0], weight: 0 }]), /between/);
  assert.match(validateCriteria([{ ...singleton[0], weight: 99.1 }]), /whole/);
  assert.match(validateCriteria([{ ...singleton[0], weight: 99 }]), /add up/);
  assert.match(validateCriteria([singleton[0], { ...singleton[0], name: " skílls " }]), /unique/);
});

test("validates supported file extensions, empty content, and maximum size", () => {
  for (const extension of ["PDF", "docx", "doc", "jpg", "jpeg", "png", "txt"]) {
    assert.equal(validateFile({ name: `Resume.${extension}`, size: MAX_FILE_BYTES }), "");
  }
  assert.match(validateFile({ name: "Resume.exe", size: 10 }), /Unsupported/);
  assert.match(validateFile({ name: "Resume.txt", size: 0 }), /empty/);
  assert.match(validateFile({ name: "Resume.txt", size: MAX_FILE_BYTES + 1 }), /exceeds/);
  assert.equal(candidateName("CV-Charlotte_Perez.docx"), "Charlotte Perez");
});

test("ranks by weighted score, breaks ties consistently, keeps evidence from source", () => {
  const criteria = [{ name: "Research", weight: 70, terms: "interviews, synthesis" }, { name: "Design", weight: 30, terms: "Figma" }];
  const items = [resume("b", "Bob", "Skilled in Figma."), resume("a", "Ari", "Led interviews and synthesis."), resume("c", "Cory", "Led interviews and synthesis.")];
  const results = evaluate(sampleRole, criteria, items);
  assert.deepEqual(results.map(item => [item.name, item.rank, item.score]), [["Ari", 1, 3.5], ["Cory", 2, 3.5], ["Bob", 3, 1.5]]);
  assert.deepEqual(results[0].dimensions[0].evidence, ["Led interviews and synthesis."]);
  assert.deepEqual(results[0].dimensions[1].missing, ["Figma"]);
  assert.equal(evaluate(sampleRole, singleton, [resume("a", "Ari", "No matches.")])[0].score, 0);
});

test("accepts 400 resumes and rejects zero or 401", () => {
  const items = Array.from({ length: 400 }, (_, index) => resume(String(index), `Candidate ${index}`, "React and Python development."));
  assert.equal(evaluate(sampleRole, singleton, items).length, 400);
  assert.throws(() => evaluate(sampleRole, singleton, []), /1 and 400/);
  assert.throws(() => evaluate(sampleRole, singleton, [...items, items[0]]), /1 and 400/);
});

test("generates an interview guide from strengths and gaps in the report language", () => {
  const top = evaluate(sampleRole, sampleCriteria, sampleResumes)[0];
  const guide = comparison(top, "es");
  assert.equal(top.score, 4.8);
  assert.equal(guide.gaps.length, 1);
  assert.equal(guide.strengths.length, 2);
  assert.match(guide.questions[0], /Describe un proyecto/);
});

test("exports escaped CSV and neutralizes spreadsheet formulas", () => {
  const candidate = evaluate(sampleRole, singleton, [resume("x", '=SUM("A1", 2)', "React")])[0];
  const csv = rankingCsv(singleton, [candidate], "es");
  assert.match(csv, /Posición/);
  assert.ok(csv.includes('"\'=SUM(""A1"", 2)"'));
  assert.match(csv, /"2.50"/);
});

test("Gemini review uses the supported model and returns verified evidence in scorecard order", async () => {
  const criteria = [{ name: "Design & accessibility", terms: "Figma, accessibility" }, { name: "Research", terms: "interviews" }];
  let request;
  const review = await reviewCandidateWithGemini({
    apiKey: "test-key",
    role: { description: "Design role", language: "es" },
    criteria,
    resumeText: "Built accessible interfaces in Figma.",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        json: async () => ({
          candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, text: "Internal reasoning" }, { text: JSON.stringify({
            summary: "Direct evidence found.",
            criteria: [
              { criterionId: 1, evidence: [], verify: [] },
              { criterionId: 0, evidence: [
                { quote: "", explanation: "An empty quote is not evidence." },
                { quote: "Built accessible interfaces in Figma.", explanation: "Names the tool and accessibility work." },
                { quote: "Led a team of 10.", explanation: "This quote was not in the resume." },
              ], verify: [] },
            ],
          }) }] } }],
        }),
      };
    },
  });
  assert.equal(request.options.headers["x-goog-api-key"], "test-key");
  assert.equal(request.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
  const body = JSON.parse(request.options.body);
  assert.match(body.systemInstruction.parts[0].text, /Do not score, rank, recommend, select, or reject/);
  assert.match(body.systemInstruction.parts[0].text, /Write notes in Spanish/);
  assert.equal(body.generationConfig.responseJsonSchema.properties.criteria.minItems, criteria.length);
  assert.deepEqual(review.criteria.map(item => item.name), criteria.map(item => item.name));
  assert.deepEqual(review.criteria[0].evidence[0].quote, "Built accessible interfaces in Figma.");
  assert.equal(review.criteria[0].evidence.length, 1);
});

test("Gemini review rejects failed requests, malformed responses, and oversized resumes", async () => {
  const input = { apiKey: "test-key", role: {}, criteria: [{ name: "Design", terms: "Figma" }], resumeText: "A resume" };
  const respond = (status, json) => async () => Response.json(json, { status });
  await assert.rejects(() => reviewCandidateWithGemini({ ...input, fetchImpl: respond(429, {}) }), /quota limit.*HTTP 429/);
  await assert.rejects(() => reviewCandidateWithGemini({
    ...input,
    fetchImpl: respond(400, { error: { details: [{ reason: "API_KEY_INVALID" }] } }),
  }), /rejected the API key.*HTTP 400/);
  await assert.rejects(() => reviewCandidateWithGemini({
    ...input,
    fetchImpl: respond(200, { promptFeedback: { blockReason: "SAFETY" } }),
  }), /blocked this review/);
  await assert.rejects(() => reviewCandidateWithGemini({ ...input, resumeText: "x".repeat(MAX_RESUME_CHARS + 1) }), /up to 200,000 characters/);
  await assert.rejects(() => reviewCandidateWithGemini({
    ...input,
    resumeText: "x".repeat(MAX_RESUME_CHARS),
    fetchImpl: respond(200, { candidates: [{ content: { parts: [{ text: "{}" }] } }] }),
  }), /invalid evidence review/);
});

test("weights Gemini's criterion scores and rejects positive scores backed by invented quotes", async () => {
  const candidate = resume("1", "Synthetic candidate", "Built a clickable prototype.");
  const criteria = [
    { name: "Design", weight: 75, terms: "Prototyping" },
    { name: "Research", weight: 25, terms: "Interviews" },
  ];
  const entry = { criterionId: 0, score: 3, matchedTermIds: [0], verify: [], evidence: [
    { quote: candidate.text, explanation: "Describes prototyping." },
  ] };
  const input = { apiKey: "test-key", role: { description: "Design role" }, criteria, resumeText: candidate.text };
  const response = async (_, options) => {
    const body = JSON.parse(options.body);
    const schema = body.generationConfig.responseJsonSchema.properties.criteria.items;
    assert.ok(schema.required.includes("score"));
    assert.ok(schema.required.includes("matchedTermIds"));
    return Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({
        summary: "Prototype evidence found.",
        criteria: [{ criterionId: 1, score: 0, matchedTermIds: [], evidence: [], verify: [] }, entry],
      }) }] } }],
    });
  };
  const reviewed = await screenCandidateWithGemini({ ...input, fetchImpl: response }, candidate);
  assert.equal(reviewed.score, 2.25);
  assert.deepEqual(reviewed.dimensions.map(item => item.score), [3, 0]);
  assert.deepEqual(reviewed.dimensions[0].evidence, [candidate.text]);
  assert.equal(reviewed.text, undefined);
  entry.evidence[0].quote = "Led five interviews.";
  await assert.rejects(() => screenCandidateWithGemini({ ...input, fetchImpl: response }, candidate), /invalid evidence review/);
});

test("reads compressed and UTF-16 text from a Word 97–2003 piece table", () => {
  assert.equal(parseLegacyDoc(legacyDoc("R&D résumé in Word", true)), "R&D résumé in Word\n");
  assert.equal(parseLegacyDoc(legacyDoc("Résumé and trabajo de investigación")), "Résumé and trabajo de investigación\n");
  assert.throws(() => parseLegacyDoc(Buffer.from("invalid file")));
});
