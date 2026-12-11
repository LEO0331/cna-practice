"use client";

import Link from "next/link";
import { useEffect, useReducer } from "react";
import { categoryNames, getAvailableYears, getTopics, questions, slugify } from "@/lib/questions";
import { readProgress } from "@/lib/progress";
import { readPracticeSession, savePracticeSession, parsePracticeCount, practiceCounts } from "@/lib/practice-session";
import { availablePracticeQuestions, initialPracticeState, reducePractice, serializePractice, type PracticeState, type PracticeAction } from "@/lib/practice-state";
import { QuestionPractice } from "./QuestionPractice";
import { QuestionPrompt } from "./QuestionPrompt";
import { ResetProgressButton } from "./ResetProgressButton";
import { useShortcuts } from "./useShortcuts";

const knownIds = questions.map(q => q.id);
const reducer = (state: PracticeState, action: PracticeAction) => reducePractice(state, action, questions);

export function PracticeSession() {
  const [state, dispatch] = useReducer(reducer, initialPracticeState);
  useEffect(() => {
    dispatch({ type: "restore", saved: readPracticeSession(knownIds), lastViewed: readProgress(knownIds).lastViewed });
  }, []);
  useEffect(() => {
    const saved = serializePractice(state);
    if (saved) savePracticeSession(saved);
  }, [state]);
  useShortcuts(shortcut => {
    if (state.phase !== "practising") return false;
    if (shortcut === "previous" && state.index > 0) dispatch({ type: "previous" });
    else if (shortcut === "next" && state.index < state.ids.length - 1) dispatch({ type: "next" });
    else return false;
    return true;
  });
  if (state.phase === "restoring") return <div className="panel practice-config" role="status">Loading saved practice session…</div>;
  if (state.phase === "practising") {
    const current = questions.find(q => q.id === state.ids[state.index]);
    if (!current) throw new Error("Practice state references an unavailable question");
    const { index, ids } = state;
    return <div>
    <div className="practice-top"><strong>Question {index + 1} / {ids.length}</strong><button className="button ghost" onClick={() => dispatch({ type: "reset" })}>Start new session</button></div>
    <article className="panel question-main"><QuestionPrompt question={current} label="reference" /><QuestionPractice key={current.id} question={current} /></article>
    <div className="actions" style={{justifyContent:"space-between", marginBottom:50}}><button className="button secondary" disabled={index === 0} onClick={() => dispatch({ type: "previous" })}>← Previous</button><button className="button" disabled={index >= ids.length - 1} onClick={() => dispatch({ type: "next" })}>Next →</button></div>
  </div>;
  }
  const { year, category, topic, count } = state.config;
  const { lastViewed } = state;
  const available = availablePracticeQuestions(state.config, questions);
  return <div className="panel practice-config"><h2>Set up a session</h2><p>Choose a focus, then work through questions one at a time. Your reviewed and bookmarked questions are saved on this device.</p>
    <div className="practice-config-grid">
      <label className="field"><span id="practice-year-label">Year</span><select aria-labelledby="practice-year-label" value={year} onChange={(e) => dispatch({ type: "year", value: e.target.value })}><option value="">All years</option>{getAvailableYears().map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="field"><span id="practice-category-label">Layer</span><select aria-labelledby="practice-category-label" value={category} onChange={(e) => dispatch({ type: "category", value: e.target.value })}><option value="">All layers</option>{Object.entries(categoryNames).map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label className="field"><span id="practice-topic-label">Topic</span><select aria-labelledby="practice-topic-label" value={topic} onChange={(e) => dispatch({ type: "topic", value: e.target.value })}><option value="">All topics</option>{getTopics(category || undefined).map((item) => <option value={slugify(item.name)} key={`${item.category}:${item.slug}`}>{item.name}</option>)}</select></label>
      <label className="field"><span id="practice-count-label">Number of questions</span><select aria-labelledby="practice-count-label" value={count} onChange={(e) => dispatch({ type: "count", value: parsePracticeCount(e.target.value) ?? "10" })}>{practiceCounts.map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
    </div><p><strong>{available.length}</strong> questions available with these settings.</p>
    <button className="button" disabled={!available.length} onClick={() => dispatch({ type: "start" })}>Start practice →</button>
    {lastViewed && <p style={{fontSize:".85rem",marginTop:22}}>Last viewed: <Link className="text-link" href={`/questions/${lastViewed}`}>return to question</Link></p>}
    <div className="actions"><ResetProgressButton onReset={() => dispatch({ type: "clear-progress" })} /></div>
  </div>;
}
