"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { answerStatusLabels, answerStatuses, filterByProgress, filterQuestions, getAvailableYears, getTopics, progressFilters, slugify, questions } from "@/lib/questions";
import { readProgress, type Progress } from "@/lib/progress";
import { categoryNames, type QuestionType } from "@/types/question";
import { QuestionCard } from "./QuestionCard";
import { parseQuestionFilters } from "@/lib/filters";

const types: { value: QuestionType; label: string }[] = [
  { value:"concept", label:"Concept" }, { value:"why", label:"Explain / Why" }, { value:"comparison", label:"Comparison" },
  { value:"calculation", label:"Calculation" }, { value:"true-false", label:"True / False" }, { value:"scenario", label:"Scenario" },
  { value:"protocol-flow", label:"Protocol Flow" }, { value:"algorithm", label:"Algorithm" },
];
export function QuestionBrowser() {
  const params = useSearchParams();
  const router = useRouter();
  const { filters, progress: mine } = parseQuestionFilters(params, questions);
  const { year, category, topic, type, status, search } = filters;
  // Progress lives in localStorage, so it is read after mount.
  const [progress, setProgress] = useState<Progress>({ reviewed: [], bookmarked: [] });
  useEffect(() => { setProgress(readProgress(questions.map(q => q.id))); }, []);
  const results = filterByProgress(filterQuestions(filters), mine, progress);
  const topics = getTopics(category);
  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    if (key === "category") next.delete("topic");
    router.replace(`/questions${next.size ? `?${next.toString()}` : ""}`, { scroll:false });
  }
  return <div className="browser-layout">
    <aside className="panel filters" aria-label="Question filters"><div className="filter-title">Filter questions</div>
      <label className="field"><span id="browse-search-label">Search</span><input aria-labelledby="browse-search-label" type="search" value={search ?? ""} onChange={(e) => update("search", e.target.value)} placeholder="e.g. TCP window" /></label>
      <label className="field"><span id="browse-year-label">Year</span><select aria-labelledby="browse-year-label" value={year ?? ""} onChange={(e) => update("year", e.target.value)}><option value="">All years</option>{getAvailableYears().map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="field"><span id="browse-category-label">Category / Layer</span><select aria-labelledby="browse-category-label" value={category ?? ""} onChange={(e) => update("category", e.target.value)}><option value="">All categories</option>{Object.entries(categoryNames).map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label className="field"><span id="browse-topic-label">Topic</span><select aria-labelledby="browse-topic-label" value={topic ?? ""} onChange={(e) => update("topic", e.target.value)}><option value="">All topics</option>{topics.map((item) => <option value={slugify(item.name)} key={`${item.category}:${item.slug}`}>{item.name}</option>)}</select></label>
      <label className="field"><span id="browse-type-label">Question type</span><select aria-labelledby="browse-type-label" value={type ?? ""} onChange={(e) => update("type", e.target.value)}><option value="">All types</option>{types.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
      <label className="field"><span id="browse-status-label">Answer status</span><select aria-labelledby="browse-status-label" value={status ?? ""} onChange={(e) => update("status", e.target.value)}><option value="">All statuses</option>{answerStatuses.map((item) => <option value={item} key={item}>{answerStatusLabels[item]}</option>)}</select></label>
      <label className="field"><span id="browse-progress-label">My progress</span><select aria-labelledby="browse-progress-label" value={mine ?? ""} onChange={(e) => update("progress", e.target.value)}><option value="">All questions</option>{progressFilters.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
      <button className="button ghost" onClick={() => router.replace("/questions", { scroll:false })}>Clear filters</button>
    </aside>
    <div><div className="results-head"><strong>{results.length} {results.length === 1 ? "question" : "questions"}</strong><span>Answers hidden until opened</span></div>
      {results.length ? <div className="question-list">{results.map((q) => <QuestionCard question={q} key={q.id} />)}</div> : <div className="panel empty">No questions match these filters. Try a broader search.</div>}
    </div>
  </div>;
}
