import { categoryNames, questionLabel } from "@/lib/questions";
import type { Question } from "@/types/question";

export function QuestionPrompt({ question: q, label }: { question: Question; label: "reference" | "source" }) {
  return <>
    <div className="meta"><span className="pill">{label === "reference" ? questionLabel(q) : q.source.type === "past-exam" ? "Past Exam Question" : "Study Question"}</span><span>{categoryNames[q.category]}</span><span>· {q.topic}</span>{q.marks !== undefined && <span>· {q.marks} marks</span>}</div>
    <p className="prompt">{q.question}</p>
    {q.requiresFigure && <p className="figure-note"><strong>Figure required:</strong> {q.figureDescription}</p>}
  </>;
}
