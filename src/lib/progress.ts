import { clearPracticeSession } from "./practice-session.ts";

export type Progress = { reviewed: string[]; bookmarked: string[]; lastViewed?: string };
const key = "cna-practice-progress-v1";
const empty = (): Progress => ({ reviewed: [], bookmarked: [] });
// Tab-local fallback only when storage fails; never shared between server requests.
let volatileProgress: Progress | undefined;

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
  if (volatileProgress) return parseProgress(volatileProgress, knownIds);
  try { return parseProgress(JSON.parse(localStorage.getItem(key) ?? "null"), knownIds); }
  catch { return empty(); }
}
export function saveProgress(value: Progress): void {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(key, JSON.stringify(value)); volatileProgress = undefined; }
  catch { volatileProgress = { ...value, reviewed: [...value.reviewed], bookmarked: [...value.bookmarked] }; }
}
export function clearProgress(): void {
  clearPracticeSession();
  if (typeof window === "undefined") return;
  try { localStorage.removeItem(key); volatileProgress = undefined; }
  catch { volatileProgress = empty(); }
}
// Read before each mutation so sequential changes from other tabs are not overwritten by stale component state.
// localStorage is not transactional across tabs; simultaneous writes can still race.
export function updateProgress(knownIds: readonly string[], id: string, field?: "reviewed" | "bookmarked"): Progress {
  const current = readProgress(knownIds);
  if (!knownIds.includes(id)) return current;
  const next = { ...current, lastViewed: id };
  if (field) next[field] = current[field].includes(id) ? current[field].filter(value => value !== id) : [...current[field], id];
  saveProgress(next);
  return next;
}
export function progressSummary(progress: Progress, ids: string[]): { reviewed: number; bookmarked: number; total: number; lastViewed?: string } {
  const normalized = parseProgress(progress, ids);
  return { reviewed: normalized.reviewed.length, bookmarked: normalized.bookmarked.length, total: new Set(ids).size, lastViewed: normalized.lastViewed };
}
