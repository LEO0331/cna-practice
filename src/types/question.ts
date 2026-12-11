export const categoryNames = {
  "application-layer": "Application Layer",
  "transport-layer": "Transport Layer",
  "network-layer": "Network Layer / IP",
  "link-layer": "Link Layer",
  "security-management": "ICMP / SNMP / Security",
} as const;

export type Category = keyof typeof categoryNames;
export type QuestionType = "concept" | "why" | "comparison" | "calculation" | "true-false" | "scenario" | "protocol-flow" | "algorithm";
export const questionTypes: QuestionType[] = ["concept", "why", "comparison", "calculation", "true-false", "scenario", "protocol-flow", "algorithm"];

// verified: directly supported by the supplied CNA answer notes.
// draft: written from the notes and networking principles; no historical marking answer available.
// needs-review: source, figure, or interpretation is uncertain; the answer text says what to check.
export type AnswerStatus = "verified" | "draft" | "needs-review";
export const answerStatuses: AnswerStatus[] = ["verified", "draft", "needs-review"];
export const answerStatusLabels: Record<AnswerStatus, string> = {
  verified: "Verified against study notes",
  draft: "Draft answer (unofficial)",
  "needs-review": "Needs review",
};

export const examYears = [2013, 2014, 2015] as const;
export type ExamYear = typeof examYears[number];

export type PastExamSource = {
  type: "past-exam";
  institution: "University of Adelaide";
  course: "Computer Networks and Applications";
  courseCode: "COMPSCI 3001 / 7039";
  year: ExamYear;
  file: string;
  page: number;
};
// Reserved for original prompts without verified historical wording; labeled "Study Question".
export type StudySource = { type: "study"; note?: string };
export type QuestionSource = PastExamSource | StudySource;

type QuestionContent = {
  id: string;
  category: Category;
  topic: string;
  subtopics?: string[];
  type: QuestionType;
  marks?: number;
  question: string;
  keyConcepts: string[];
  answerApproach: string[];
  answer: string;
  formulas?: string[];
  tags?: string[];
  answerStatus: AnswerStatus;
};

type QuestionOrigin =
  | { source: PastExamSource; year: ExamYear; exam: string; questionNumber: string; parentQuestion?: string; part?: string }
  | { source: StudySource; year?: never; exam?: never; questionNumber?: never; parentQuestion?: never; part?: never };

type FigureRequirement =
  | { requiresFigure: true; figureDescription: string }
  | { requiresFigure?: false; figureDescription?: never };

export type Question = QuestionContent & QuestionOrigin & FigureRequirement;
