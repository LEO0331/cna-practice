import { filterQuestions, parseQuestionFilters } from "./filters.ts";
import { defaultPracticeSession, restorePracticeSession, type PracticeCount, type SavedPracticeSession } from "./practice-session.ts";
import type { Category, Question } from "../types/question.ts";

type Config = { year: string; category: Category | ""; topic: string; count: PracticeCount };
type Ready = { config: Config; lastViewed?: string };
export type PracticeState =
  | { phase: "restoring" }
  | ({ phase: "configuring" } & Ready)
  | ({ phase: "practising"; ids: [string, ...string[]]; index: number } & Ready);
export type PracticeAction =
  | { type: "restore"; saved: unknown; lastViewed?: string }
  | { type: "year" | "category" | "topic"; value: string }
  | { type: "count"; value: PracticeCount }
  | { type: "start" | "next" | "previous" | "reset" | "clear-progress" };
export const initialPracticeState: PracticeState = { phase: "restoring" };
const defaultConfig: Config = { year: "", category: "", topic: "", count: defaultPracticeSession.count };

function normalize(config: { year: string; category: string; topic: string; count: PracticeCount }, source: Question[]): Config {
  const { filters } = parseQuestionFilters(new URLSearchParams({ year: config.year, category: config.category, topic: config.topic }), source);
  return { year: filters.year ? String(filters.year) : "", category: filters.category ?? "", topic: filters.topic ?? "", count: config.count };
}
export function availablePracticeQuestions(config: Config, source: Question[]): Question[] {
  return filterQuestions({ year: config.year ? Number(config.year) : undefined, category: config.category || undefined, topic: config.topic || undefined }, source);
}
export function serializePractice(state: PracticeState): SavedPracticeSession | undefined {
  if (state.phase === "restoring") return undefined;
  return { ...state.config, sessionIds: state.phase === "practising" ? [...state.ids] : [], index: state.phase === "practising" ? state.index : 0 };
}
export function reducePractice(state: PracticeState, action: PracticeAction, source: Question[]): PracticeState {
  if (action.type === "restore") {
    if (state.phase !== "restoring") return state;
    const known = source.map(q => q.id);
    const saved = restorePracticeSession(action.saved, known);
    const config = normalize(saved ?? defaultConfig, source);
    const lastViewed = action.lastViewed && known.includes(action.lastViewed) ? action.lastViewed : undefined;
    if (saved) {
      const [first, ...rest] = saved.sessionIds;
      if (first !== undefined) return { phase: "practising", config, lastViewed, ids: [first, ...rest], index: saved.index };
    }
    return { phase: "configuring", config, lastViewed };
  }
  if (state.phase === "restoring") return state;
  if (action.type === "clear-progress") return { phase: "configuring", config: state.config };
  if (action.type === "reset") return { phase: "configuring", config: state.config, lastViewed: state.phase === "practising" ? state.ids[state.index] : state.lastViewed };
  if (state.phase === "practising") {
    if (action.type === "next" && state.index < state.ids.length - 1) return { ...state, index: state.index + 1 };
    if (action.type === "previous" && state.index > 0) return { ...state, index: state.index - 1 };
    return state;
  }
  switch (action.type) {
    case "year": return { ...state, config: normalize({ ...state.config, year: action.value }, source) };
    case "category": return { ...state, config: normalize({ ...state.config, category: action.value, topic: "" }, source) };
    case "topic": return { ...state, config: normalize({ ...state.config, topic: action.value }, source) };
    case "count": return { ...state, config: { ...state.config, count: action.value } };
    case "start": {
      const ids = [...new Set(availablePracticeQuestions(state.config, source).map(q => q.id))].slice(0, Number(state.config.count));
      const [first, ...rest] = ids;
      return first === undefined ? state : { phase: "practising", config: state.config, lastViewed: state.lastViewed, ids: [first, ...rest], index: 0 };
    }
    default: return state;
  }
}
