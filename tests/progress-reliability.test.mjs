import test from "node:test";
import assert from "node:assert/strict";
import { readProgress, updateProgress, clearProgress } from "../src/lib/progress.ts";
test("progress mutations re-read persisted data and survive blocked writes within the tab", () => {
  const oldWindow = globalThis.window;
  const oldStorage = globalThis.localStorage;
  const values = new Map();
  let blocked = false;
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) { if (blocked) throw new Error("full"); values.set(key, value); },
    removeItem(key) { if (blocked) throw new Error("blocked"); values.delete(key); },
  };
  const ids = ["a","b","c"];
  try {
    updateProgress(ids, "a", "reviewed");
    values.set("cna-practice-progress-v1", JSON.stringify({ reviewed: ["a","b"], bookmarked: ["c"] }));
    assert.deepEqual(updateProgress(ids, "a", "bookmarked").reviewed, ["a","b"]);
    blocked = true;
    updateProgress(ids, "b", "reviewed");
    assert.deepEqual(updateProgress(ids, "c").reviewed, ["a"]);
    assert.deepEqual(readProgress(ids).bookmarked, ["c","a"]);
    clearProgress();
    assert.deepEqual(readProgress(ids), { reviewed: [], bookmarked: [] });
    blocked = false;
    clearProgress();
  } finally { globalThis.window = oldWindow; globalThis.localStorage = oldStorage; }
});
