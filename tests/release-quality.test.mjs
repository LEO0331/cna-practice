import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkBundleBudget } from "../scripts/checkBundleBudget.mjs";
import { limits } from "../scripts/buildBudgets.mjs";
import { verifyPublicRelease } from "../scripts/smokePages.mjs";
import { questions } from "../src/data/questions/index.ts";
import { slugify } from "../src/lib/filters.ts";
import { categoryNames } from "../src/types/question.ts";

test("bundle budget measures unique exported chunks, route references and rejects regressions", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "cna-bundle-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, "_next/static"), { recursive: true });
  await writeFile(path.join(dir, "_next/static/a.js"), "const a = 1;");
  await writeFile(path.join(dir, "_next/static/b.js"), "const b = 2;");
  await writeFile(path.join(dir, "index.html"), '<script src="/cna-practice/_next/static/a.js"></script><link href="/cna-practice/_next/static/a.js" rel="preload">');
  const result = await checkBundleBudget(dir);
  assert.equal(result.chunks, 2);
  assert.equal(result.raw, 24);
  assert.equal(result.largestRoute, result.largest);
  await assert.rejects(checkBundleBudget(dir, "/cna-practice", { ...limits, javascriptBytes: 1 }), /Total JS bytes budget exceeded/);
  await assert.rejects(checkBundleBudget(dir, "/wrong"), /outside export scope/);
  await writeFile(path.join(dir, "index.html"), '<script src="/cna-practice/_next/static/missing.js"></script>');
  await assert.rejects(checkBundleBudget(dir), /Missing JavaScript bundle/);
});

const site = "https://leo0331.github.io/cna-practice/";
function publicFixture() {
  const routes = ["", "questions/", "practice/", "topics/", "about/", ...questions.map(q => "questions/" + q.id + "/"), ...Object.keys(categoryNames).map(c => "categories/" + c + "/"), ...new Set(questions.map(q => "topics/" + slugify(q.topic) + "/"))];
  const html = '<html><title>CNA Practice</title><script src="/cna-practice/_next/static/a.js"></script><link href="/cna-practice/_next/static/a.css" rel="stylesheet"></html>';
  const files = new Map(routes.map(route => [route || "./", [html, "text/html"]]));
  files.set("_next/static/a.js", ["const a = 1;", "text/javascript"]);
  files.set("_next/static/a.css", ["body{}", "text/css"]);
  const integrity = Object.fromEntries([...files].map(([name,[body]]) => [name,{ bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") }]));
  const worker = 'const OFFLINE_VERSION = "12345678901234567890";\nconst OFFLINE_FILES = ' + JSON.stringify([...files.keys()]) + ';\nconst OFFLINE_INTEGRITY = ' + JSON.stringify(integrity) + ';\n';
  files.set("sw.js", [worker, "text/javascript"]);
  files.set("sitemap.xml", ["<urlset>" + routes.map(route => "<url><loc>" + new URL(route,site).href + "</loc></url>").join("") + "</urlset>", "application/xml"]);
  const expected = createHash("sha256").update(worker).digest("hex");
  const fetch = async (url, options) => {
    assert.ok(url.startsWith(site));
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    const item = files.get(url.slice(site.length) || "./");
    return item ? new Response(item[0], { headers: { "Content-Type": item[1] } }) : new Response("missing", { status: 404 });
  };
  return { files, expected, fetch, routes };
}
test("public smoke checks exact worker and sampled release bytes plus all route declarations", async () => {
  const fixture = publicFixture();
  const result = await verifyPublicRelease(fixture.expected, fixture.fetch);
  assert.equal(result.routes, fixture.routes.length);
  assert.equal(result.assets, 2);
  await assert.rejects(verifyPublicRelease("0".repeat(64), fixture.fetch), /does not match deployed build/);
  fixture.files.set("_next/static/a.js", ["const b = 1;", "text/javascript"]);
  await assert.rejects(verifyPublicRelease(fixture.expected, fixture.fetch), /Public release bytes mismatch/);
  fixture.files.set("_next/static/a.js", ["const a = 1;", "text/html"]);
  await assert.rejects(verifyPublicRelease(fixture.expected, fixture.fetch), /Unexpected public response/);
});
