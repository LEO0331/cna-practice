import test from "node:test";
import assert from "node:assert/strict";
import { Linter } from "eslint";
import { architecture } from "../scripts/architectureRules.mjs";

const lint = (source, filename) => new Linter().verify(source, [{
  files: ["**/*.js", "**/*.ts"],
  languageOptions: { ecmaVersion: 2022, sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { cna: architecture }, rules: { "cna/boundaries": "error" },
}], { filename }).filter(item => item.ruleId === "cna/boundaries");

test("architecture rejects direct storage access and dependency bypasses", () => {
  for (const source of ["localStorage.getItem('a')", "window.localStorage.clear()", "window['localStorage'].clear()", "import { questions } from '@/data/questions'"]) assert.equal(lint(source, "src/components/example.js").length, 1, source);
  assert.equal(lint("import React from 'react'", "src/lib/example.js").length, 1);
  assert.equal(lint("import X from '../components/X'", "src/lib/example.js").length, 1);
  assert.equal(lint("import { questions } from '@/lib/questions'", "src/components/example.js").length, 0);
  assert.equal(lint("localStorage.getItem('a')", "src/lib/progress.ts").length, 0);
});
test("architecture rejects raw HTML rendering", () => {
  assert.equal(lint("const view = <p dangerouslySetInnerHTML={{__html: content}} />", "src/components/example.js").length, 1);
  assert.equal(lint("element.innerHTML = content", "src/components/example.js").length, 1);
});
