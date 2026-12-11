import { answerStatuses, categoryNames, questionTypes, examYears } from "../types/question.ts";
import { slugify } from "./filters.ts";

export { examYears };
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const strings = (value: unknown, min = 0, max = Infinity): boolean =>
  Array.isArray(value) && value.length >= min && value.length <= max && Array.from(value).every(text);

// Accept unknown input and report problems rather than coercing or rewriting source data.
export function validateQuestions(input: unknown): string[] {
  if (!Array.isArray(input)) return ["dataset must be an array"];
  const errors: string[] = [];
  const ids = new Set<string>();
  const refs = new Set<string>();
  const topics = new Map<string, { name: string; category: string }>();
  for (const [index, q] of Array.from(input).entries()) {
    if (!record(q)) { errors.push("record " + index + ": expected object"); continue; }
    const at = text(q.id) ? q.id : "(missing id at " + index + ")";
    const error = (message: string) => errors.push(at + ": " + message);
    for (const field of ["id", "topic", "question", "answer"] as const) {
      if (!text(q[field])) error("missing " + field);
    }
    if (text(q.id)) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(q.id)) error("invalid route-safe id");
      if (ids.has(q.id)) error("duplicate id");
      ids.add(q.id);
    }
    const category = typeof q.category === "string" && Object.hasOwn(categoryNames, q.category) ? q.category : undefined;
    if (!category) error("unknown category");
    if (!questionTypes.some(value => value === q.type)) error("invalid type");
    if (!answerStatuses.some(value => value === q.answerStatus)) error("invalid answerStatus");
    if (!strings(q.keyConcepts, 3, 8)) error("keyConcepts must have 3–8 nonempty strings");
    if (!strings(q.answerApproach, 3, 6)) error("answerApproach must have 3–6 nonempty strings");
    for (const field of ["subtopics", "formulas", "tags"] as const) {
      if (q[field] !== undefined && !strings(q[field])) error(field + " must contain nonempty strings");
    }
    if (q.marks !== undefined && (typeof q.marks !== "number" || !Number.isFinite(q.marks) || q.marks < 0)) error("invalid marks");
    if (q.requiresFigure !== undefined && typeof q.requiresFigure !== "boolean") error("invalid requiresFigure");
    if (q.requiresFigure === true && !text(q.figureDescription)) error("requiresFigure without figureDescription");
    if (q.requiresFigure !== true && q.figureDescription !== undefined) error("figureDescription without requiresFigure");

    if (text(q.topic) && category) {
      const slug = slugify(q.topic);
      const known = topics.get(slug);
      if (!slug) error("empty topic slug");
      if (known && (known.name !== q.topic || known.category !== category)) error("topic slug collision or conflicting category");
      topics.set(slug, { name: q.topic, category });
    }
    if (record(q.source) && q.source.type === "past-exam") {
      const s = q.source;
      if (s.institution !== "University of Adelaide" || s.course !== "Computer Networks and Applications" ||
          s.courseCode !== "COMPSCI 3001 / 7039" || !text(s.file)) error("incomplete or invalid past-exam source");
      if (typeof s.page !== "number" || !Number.isSafeInteger(s.page) || s.page < 1) error("invalid source page");
      if (!examYears.some(year => year === q.year)) error("year must be one of " + examYears.join(", "));
      if (s.year !== q.year) error("source year does not match year");
      if (!text(q.exam)) error("missing exam");
      if (!text(q.questionNumber)) error("missing questionNumber");
      else {
        const number = q.questionNumber;
        if (!/^Q[1-9]\d*(?:\([a-z0-9]+\))*$/.test(number)) error("invalid questionNumber");
        const expectedId = String(q.year) + "-" + number.toLowerCase().replace(/\(([^)]+)\)/g, "-$1");
        if (q.id !== expectedId) error("id does not match exam reference");
        const expectedParent = String(q.year) + " " + number.replace(/\([^)]*\)$/, "");
        if (q.parentQuestion !== undefined && q.parentQuestion !== expectedParent) error("parentQuestion does not match exam reference");
        if (q.part !== undefined && (!text(q.part) || !number.endsWith("(" + q.part + ")") || q.parentQuestion !== expectedParent)) error("part does not match exam reference");
        const ref = String(q.year) + " " + number;
        if (refs.has(ref)) error("duplicate question reference " + ref);
        refs.add(ref);
      }
    } else if (record(q.source) && q.source.type === "study") {
      for (const field of ["year", "exam", "questionNumber", "parentQuestion", "part"]) if (q[field] !== undefined) error("study question must not claim " + field);
      if (q.source.note !== undefined && !text(q.source.note)) error("invalid study source note");
    } else error("missing source");
  }
  return errors;
}
