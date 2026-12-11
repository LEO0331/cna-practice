export const practiceCounts = ["5", "10", "15", "20", "30"] as const;
export type PracticeCount = typeof practiceCounts[number];
export type SavedPracticeSession = {
  year: string;
  category: string;
  topic: string;
  count: PracticeCount;
  sessionIds: string[];
  index: number;
};
const key = "cna-practice-session-v1";
export const defaultPracticeSession: SavedPracticeSession = {
  year: "", category: "", topic: "", count: "10", sessionIds: [], index: 0,
};
export function parsePracticeCount(value: unknown): PracticeCount | undefined {
  return practiceCounts.find(count => count === value);
}

// Preserve the current question when earlier questions have been removed.
export function restorePracticeSession(value: unknown, knownIds: string[]): SavedPracticeSession | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const saved = value as Record<string, unknown>;
  const count = parsePracticeCount(saved.count);
  const { year, category, topic, index, sessionIds: rawIds } = saved;
  if (typeof year !== "string" || typeof category !== "string" || typeof topic !== "string" || !count ||
      !Array.isArray(rawIds) || !Array.from(rawIds).every((id): id is string => typeof id === "string") ||
      typeof index !== "number" || !Number.isSafeInteger(index) || index < 0) return undefined;
  const known = new Set(knownIds);
  const sessionIds = [...new Set(rawIds.filter((id): id is string => typeof id === "string" && known.has(id)))];
  const currentIndex = sessionIds.indexOf(rawIds[index]);
  return { year, category, topic, count, sessionIds,
    index: currentIndex >= 0 ? currentIndex : Math.min(index, Math.max(0, sessionIds.length - 1)) };
}
export function readPracticeSession(knownIds: string[]): SavedPracticeSession | undefined {
  try { return restorePracticeSession(JSON.parse(localStorage.getItem(key) ?? "null"), knownIds); }
  catch { return undefined; }
}
export function savePracticeSession(value: SavedPracticeSession): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep the active session usable. */ }
}
export function clearPracticeSession(): void {
  try { localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
}
