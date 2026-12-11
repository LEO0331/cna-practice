import { clearPracticeSession } from "./practice-session.ts";

export type Progress = { reviewed: string[]; bookmarked: string[]; lastViewed?: string };
const key = "cna-practice-progress-v1";
const empty = (): Progress => ({ reviewed: [], bookmarked: [] });

/** Salvage valid IDs without changing the v1 storage format or inventing progress. */
export function parseProgress(value: unknown, knownIds: readonly string[]): Progress {
  if (!value || typeof value !== "object" || Array.isArray(value)) return empty();
  const candidate = value as Record<string, unknown>;
  const known = new Set(knownIds);
  const valid = (id: unknown): id is string => typeof id === "string" && known.has(id);
  const list = (input: unknown): string[] => Array.isArray(input) ? [...new Set(input.filter(valid))] : [];
  return { reviewed: list(candidate.reviewed), bookmarked: list(candidate.bookmarked),
    ...(valid(candidate.lastViewed) ? { lastViewed: candidate.lastViewed } : {}) };
}
export function readProgress(knownIds: readonly string[]): Progress {
  if (typeof window === "undefined") return empty();
  try { return parseProgress(JSON.parse(localStorage.getItem(key) ?? "null"), knownIds); }
  catch { return empty(); }
}
export function saveProgress(value: Progress): void {
  try {
    if (typeof window !== "undefined") localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Practice remains usable when device storage is unavailable. */ }
}
export function clearProgress(): void {
  clearPracticeSession();
  try {
    if (typeof window !== "undefined") localStorage.removeItem(key);
  } catch { /* Device storage may be unavailable. */ }
}
export function progressSummary(progress: Progress, ids: string[]): { reviewed: number; bookmarked: number; total: number; lastViewed?: string } {
  const normalized = parseProgress(progress, ids);
  return { reviewed: normalized.reviewed.length, bookmarked: normalized.bookmarked.length, total: new Set(ids).size, lastViewed: normalized.lastViewed };
}
