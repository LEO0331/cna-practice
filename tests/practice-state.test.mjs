import test from "node:test";
import assert from "node:assert/strict";
import { questions } from "../src/data/questions/index.ts";
import { initialPracticeState, reducePractice, serializePractice } from "../src/lib/practice-state.ts";
const dispatch = (state, action, source = questions) => reducePractice(state, action, source);

test("restore, configure, start, bounded navigation and reset preserve v1 persistence", () => {
  assert.equal(serializePractice(initialPracticeState), undefined);
  assert.equal(dispatch(initialPracticeState, { type: "start" }), initialPracticeState);
  let state = dispatch(initialPracticeState, { type: "restore", saved: null });
  assert.equal(state.phase, "configuring");
  state = dispatch(state, { type: "year", value: "2015" });
  state = dispatch(state, { type: "count", value: "5" });
  state = dispatch(state, { type: "start" });
  assert.equal(state.phase, "practising");
  assert.equal(state.ids.length, 5);
  assert.ok(state.ids.every(id => id.startsWith("2015-")));
  assert.equal(dispatch(state, { type: "previous" }), state);
  for (let i = 0; i < 10; i++) state = dispatch(state, { type: "next" });
  assert.equal(state.index, 4);
  assert.equal(dispatch(state, { type: "next" }), state);
  const persisted = serializePractice(state);
  assert.equal(persisted.index, 4);
  assert.deepEqual(serializePractice(dispatch(initialPracticeState, { type: "restore", saved: persisted })), persisted);
  const reset = dispatch(state, { type: "reset" });
  assert.equal(reset.phase, "configuring");
  assert.equal(reset.lastViewed, state.ids[4]);
  assert.equal(reset.config.year, "2015");
  assert.deepEqual(serializePractice(reset).sessionIds, []);
  assert.equal(dispatch(reset, { type: "clear-progress" }).lastViewed, undefined);
});
test("configuration normalizes invalid input and empty results cannot start a session", () => {
  let state = dispatch(initialPracticeState, { type: "restore", saved: null }, []);
  state = dispatch(state, { type: "category", value: "constructor" }, []);
  assert.equal(state.config.category, "");
  assert.equal(dispatch(state, { type: "start" }, []), state);
});
test("generated action sequences cannot leave active session bounds or duplicate IDs", () => {
  for (let seed = 0; seed < 64; seed++) {
    let state = dispatch(initialPracticeState, { type: "restore", saved: null });
    for (let step = 0; step < 40; step++) {
      const type = ["start", "next", "previous", "reset", "clear-progress"][(seed * 17 + step * 13) % 5];
      state = dispatch(state, { type });
      if (state.phase === "practising") {
        assert.ok(state.ids.length > 0 && state.index >= 0 && state.index < state.ids.length);
        assert.equal(state.ids.length, new Set(state.ids).size);
      }
    }
  }
});
