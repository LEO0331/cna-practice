"use client";

import { useEffect, useState } from "react";
import { updateProgress, type Progress } from "@/lib/progress";
import { questions } from "@/lib/questions";
import { shortcutHint } from "@/lib/shortcuts";
import { answerStatusLabels, type Question } from "@/types/question";
import { useShortcuts } from "./useShortcuts";

const knownIds = questions.map(item => item.id);

export function QuestionPractice({ question: q }: { question: Question }) {
  const [concepts, setConcepts] = useState(false);
  const [approach, setApproach] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [progress, setProgress] = useState<Progress>({ reviewed: [], bookmarked: [] });
  useEffect(() => {
    setProgress(updateProgress(knownIds, q.id));
    setConcepts(false); setApproach(false); setAnswer(false);
  }, [q.id]);
  function toggle(field: "reviewed" | "bookmarked") {
    setProgress(updateProgress(knownIds, q.id, field));
  }
  useShortcuts((shortcut) => {
    if (shortcut === "concepts") setConcepts(value => !value);
    else if (shortcut === "approach") setApproach(value => !value);
    else if (shortcut === "answer") setAnswer(value => !value);
    else if (shortcut === "reviewed" || shortcut === "bookmarked") toggle(shortcut);
    else return false;
    return true;
  });
  // Unrevealed sections stay in the page (hidden) so print styles can show them.
  return <>
    <div className="actions"><button className="button secondary" aria-expanded={concepts} onClick={() => setConcepts(value => !value)}>{concepts ? "Hide" : "Show"} Key Concepts</button><button className="button secondary" aria-expanded={approach} onClick={() => setApproach(value => !value)}>{approach ? "Hide" : "Show"} Answer Approach</button><button className="button" aria-expanded={answer} onClick={() => setAnswer(value => !value)}>{answer ? "Hide" : "Show"} Answer</button></div>
    <section className="reveal" hidden={!concepts}><h3>Key Concepts</h3><ul>{q.keyConcepts.map((item) => <li key={item}>{item}</li>)}</ul></section>
    <section className="reveal" hidden={!approach}><h3>Answer Approach</h3><ol>{q.answerApproach.map((item) => <li key={item}>{item}</li>)}</ol></section>
    <section className="reveal" hidden={!answer}><h3>Full Answer</h3><p className="answer-status">Answer status: {answerStatusLabels[q.answerStatus]}. Revision notes, not an official marking scheme.</p><p>{q.answer}</p>{q.formulas?.map((formula) => <code className="formula" key={formula}>{formula}</code>)}</section>
    <hr className="divider" />
    <div className="actions"><button className="button ghost" aria-pressed={progress.reviewed.includes(q.id)} onClick={() => toggle("reviewed")}>{progress.reviewed.includes(q.id) ? "✓ Reviewed" : "Mark as Reviewed"}</button><button className="button ghost" aria-pressed={progress.bookmarked.includes(q.id)} onClick={() => toggle("bookmarked")}>{progress.bookmarked.includes(q.id) ? "★ Bookmarked" : "☆ Bookmark"}</button></div>
    <p className="shortcut-hint">{shortcutHint}</p>
  </>;
}
