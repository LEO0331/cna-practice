import test from "node:test";
import assert from "node:assert/strict";
import { questions } from "../src/data/questions/index.ts";
import { validateQuestions } from "../src/lib/validation.ts";
import { parseQuestionFilters, filterQuestions, filterByProgress, adjacentQuestions, slugify } from "../src/lib/filters.ts";
import { parseProgress, progressSummary } from "../src/lib/progress.ts";
import { restorePracticeSession, defaultPracticeSession } from "../src/lib/practice-session.ts";
import { categoryNames, answerStatuses, questionTypes, examYears } from "../src/types/question.ts";

test("dataset contracts preserve all historical IDs, statuses and figure descriptions", () => {
  assert.deepEqual(validateQuestions(questions), []);
  assert.equal(questions.length, 101);
  assert.deepEqual(answerStatuses.map(status => questions.filter(q => q.answerStatus === status).length), [37,64,0]);
  assert.equal(questions.filter(q => q.requiresFigure).length, 5);
  const slugs = new Map();
  for (const q of questions) {
    const slug = slugify(q.topic);
    assert.equal(slugs.get(slug) ?? q.topic, q.topic);
    slugs.set(slug, q.topic);
  }
});
test("unknown and malformed dataset inputs return diagnostics, including prototype categories and slug collisions", () => {
  const q = questions[0];
  for (const input of [null, 42, {}, [null], [undefined], [{ ...q, category: "constructor" }], [{ ...q, category: "__proto__" }],
    [{ ...q, keyConcepts: ["", 12, null] }], [{ ...q, answerApproach: [null, {}, "valid"] }],
    [{ ...q, source: { ...q.source, page: 1.5 } }], [{ ...q, source: { ...q.source, institution: "other" } }],
    [{ ...q, marks: NaN }], [{ ...q, marks: -1 }], [{ ...q, requiresFigure: true, figureDescription: {} }],
    [{ ...q, parentQuestion: "wrong" }], [{ ...q, id: "../wrong" }], [{ ...q, source: { type: "study" } }]]) {
    assert.ok(validateQuestions(input).length, JSON.stringify(input));
  }
  const study = { ...q, id: "study-dns", year: undefined, exam: undefined, questionNumber: undefined, parentQuestion: undefined, part: undefined, source: { type: "study" }, topic: "DNS" };
  assert.deepEqual(validateQuestions([study]), []);
  assert.ok(validateQuestions([study, { ...study, id: "study-other", topic: "D.N.S" }, { ...study, id: "study-collision", topic: "dns" }]).some(e => e.includes("slug collision")));
});
test("URL filter contracts accept known values and ignore invalid or conflicting values", () => {
  const invalid = parseQuestionFilters(new URLSearchParams("year=0x7df&category=constructor&topic=unknown&type=essay&status=official&progress=bad&search=TCP+window"), questions);
  assert.deepEqual(invalid, { filters: { year: undefined, category: undefined, topic: undefined, type: undefined, status: undefined, search: "TCP window" }, progress: undefined });
  const q = questions[0];
  const query = new URLSearchParams({ year: String(q.year), category: q.category, topic: slugify(q.topic), type: q.type, status: q.answerStatus, progress: "reviewed" });
  const parsed = parseQuestionFilters(query, questions);
  assert.ok(filterQuestions(parsed.filters, questions).includes(q));
  assert.equal(parsed.progress, "reviewed");
  query.set("category", Object.keys(categoryNames).find(c => c !== q.category));
  assert.equal(parseQuestionFilters(query, questions).filters.topic, undefined);
});
test("generated filter combinations narrow results and preserve order; adjacency is reciprocal", () => {
  for (const year of [undefined, ...examYears]) for (const category of [undefined, ...Object.keys(categoryNames)]) {
    const base = filterQuestions({ year, category }, questions);
    for (const status of answerStatuses) for (const type of questionTypes) {
      const result = filterQuestions({ year, category, status, type }, questions);
      assert.deepEqual(result, base.filter(q => q.answerStatus === status && q.type === type));
    }
  }
  const p = { reviewed: questions.filter((_, i) => i % 2 === 0).map(q => q.id), bookmarked: [] };
  assert.equal(filterByProgress(questions, "reviewed", p).length + filterByProgress(questions, "not-reviewed", p).length, questions.length);
  for (const q of questions) {
    const { previous, next } = adjacentQuestions(q.id, questions);
    if (previous) assert.equal(adjacentQuestions(previous.id, questions).next, q);
    if (next) assert.equal(adjacentQuestions(next.id, questions).previous, q);
  }
});
test("progress recovery keeps valid unique IDs, never fabricates completion or returns an unsafe link", () => {
  for (const input of [null, [], false, "invalid", {}, { reviewed: 1, bookmarked: {} }]) assert.deepEqual(parseProgress(input, ["a"]), { reviewed: [], bookmarked: [] });
  const value = { reviewed: ["a",null,{},12,"gone","a"], bookmarked: ["b",true,"b"], lastViewed: { id: "a" } };
  assert.deepEqual(parseProgress(value, ["a","b"]), { reviewed: ["a"], bookmarked: ["b"] });
  assert.deepEqual(progressSummary(value, ["a","b","b"]), { reviewed: 1, bookmarked: 1, total: 2, lastViewed: undefined });
  assert.equal(parseProgress({ ...value, lastViewed: "../unknown" }, ["a","b"]).lastViewed, undefined);
});
test("exhaustive small-session restoration preserves current ID when retained and always bounds index", () => {
  const original = ["a","b","c","d"];
  for (let mask = 0; mask < 16; mask++) {
    const known = original.filter((_, i) => mask & (1 << i));
    for (let index = 0; index < 8; index++) {
      const sessionIds = ["a","b","a","c","gone","d"];
      const result = restorePracticeSession({ ...defaultPracticeSession, sessionIds, index }, known);
      assert.ok(result);
      assert.equal(result.sessionIds.length, new Set(result.sessionIds).size);
      assert.ok(result.sessionIds.every(id => known.includes(id)));
      assert.ok(result.index >= 0 && result.index <= Math.max(0, result.sessionIds.length - 1));
      if (known.includes(sessionIds[index])) assert.equal(result.sessionIds[result.index], sessionIds[index]);
      assert.deepEqual(restorePracticeSession(result, known), result);
    }
  }
  for (const index of [NaN, Infinity, -1, 0.1, Number.MAX_SAFE_INTEGER + 1]) assert.equal(restorePracticeSession({ ...defaultPracticeSession, index }, original), undefined);
});
