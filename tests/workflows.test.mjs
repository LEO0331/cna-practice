import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = file => readFileSync(new URL("../.github/workflows/" + file, import.meta.url), "utf8");
test("PR CI is read-only and verifies production-path exports and browsers", () => {
  const ci = read("ci.yml");
  assert.match(ci, /^permissions:\n  contents: read$/m);
  assert.match(ci, /PAGES_BASE_PATH: \/cna-practice/);
  assert.match(ci, /node scripts\/checkExport.mjs/);
  assert.match(ci, /npm run test:browser/);
  assert.doesNotMatch(ci, /pull_request_target|pages: write|id-token: write|secrets\.|deploy-pages/);
});
test("workflow action references are pinned and deployment permissions are job-scoped", () => {
  for (const workflow of ["ci.yml", "deploy.yml"]) {
    const refs = [...read(workflow).matchAll(/^\s*(?:-\s*)?uses:\s+([^\s#]+)/gm)];
    assert.ok(refs.length);
    for (const [, ref] of refs) assert.match(ref, /^[\w.-]+\/[\w./-]+@[a-f0-9]{40}$/);
  }
  const deploy = read("deploy.yml");
  assert.match(deploy, /^permissions: \{\}$/m);
  assert.match(deploy, /deploy:\n    permissions:\n      pages: write\n      id-token: write/);
});
