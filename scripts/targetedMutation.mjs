import ts from "typescript";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Curated behavior mutations, not a claim of exhaustive mutation coverage.
// Select one exact AST node; fail closed if a refactor invalidates a selector.
const mutants = [
  ["src/lib/validation.ts", "ids.has(q.id)", "false"],
  ["src/lib/filters.ts", "q.year === filters.year", "true"],
  ["src/lib/filters.ts", "terms.every((term) => haystack.includes(term))", "true"],
  ["src/lib/progress.ts", "known.has(id)", "true"],
  ["src/lib/practice-session.ts", "known.has(id)", "true"],
  ["src/lib/practice-session.ts", "currentIndex >= 0", "false"],
  ["src/lib/practice-state.ts", "state.index < state.ids.length - 1", "true"],
  ["src/lib/practice-state.ts", "state.index > 0", "true"],
];
const tests = ["dataset", "filters", "domain-contracts", "progress", "practice-session", "practice-state"].map(name => "tests/" + name + ".test.mjs");
const root = await mkdtemp(path.join(tmpdir(), "cna-mutation-"));
function run() {
  return spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...tests], { cwd: root, encoding: "utf8", timeout: 20_000, maxBuffer: 4 * 1024 * 1024 });
}
try {
  await cp("src", path.join(root, "src"), { recursive: true });
  await cp("tests", path.join(root, "tests"), { recursive: true });
  await writeFile(path.join(root, "package.json"), '{"type":"module"}\n');
  const baseline = run();
  if (baseline.status !== 0) throw new Error("Mutation baseline failed:\n" + baseline.stdout + baseline.stderr);
  let killed = 0;
  for (const [relative, before, after] of mutants) {
    const filename = path.join(root, relative);
    const original = await readFile(filename, "utf8");
    const ast = ts.createSourceFile(filename, original, ts.ScriptTarget.Latest, true);
    const matches = [];
    function visit(node) {
      if ((ts.isCallExpression(node) || ts.isBinaryExpression(node)) && node.getText(ast) === before) matches.push(node);
      ts.forEachChild(node, visit);
    }
    visit(ast);
    if (matches.length !== 1) throw new Error("Mutation selector must match exactly once: " + relative + " " + before + " (" + matches.length + ")");
    const node = matches[0];
    await writeFile(filename, original.slice(0, node.getStart(ast)) + after + original.slice(node.end));
    const result = run();
    await writeFile(filename, original);
    if (result.error || result.signal || ![0, 1].includes(result.status)) throw new Error("Mutation execution failed: " + relative + "\n" + result.stderr);
    if (result.status === 0) throw new Error("Surviving mutant: " + relative + " " + before);
    if (!/AssertionError|ERR_ASSERTION/.test(result.stdout) || /ERR_MODULE_NOT_FOUND|SyntaxError|ERR_INVALID_TYPESCRIPT_SYNTAX/.test(result.stdout + result.stderr)) throw new Error("Mutation failed for a non-assertion reason: " + relative + "\n" + result.stdout);
    killed++;
    console.log("KILLED:", relative, before, "=>", after);
  }
  console.log("Curated mutations killed:", killed + "/" + mutants.length);
} finally { await rm(root, { recursive: true, force: true }); }
