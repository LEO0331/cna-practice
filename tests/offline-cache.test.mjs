import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import vm from "node:vm";
import { createHash, webcrypto } from "node:crypto";
import { limits } from "../scripts/buildBudgets.mjs";
import { buildOfflineCache } from "../scripts/build-offline-cache.mjs";

async function fixture(t, entries) {
  const directory = await mkdtemp(path.join(tmpdir(), "cna-offline-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(entries)) {
    await mkdir(path.dirname(path.join(directory, name)), { recursive: true });
    await writeFile(path.join(directory, name), content);
  }
  return directory;
}

test("manifest is deterministic and covers directory HTML, RSC payloads, and assets", async (t) => {
  const directory = await fixture(t, {
    "index.html": "home", "practice/index.html": "practice",
    "practice/index.txt": "RSC", "practice/__next.tree.txt": "tree",
    "_next/static/app.js": "app", "_next/static/app.js.map": "map",
    "styles.css": "style", "sw.js": "old worker",
  });
  const first = await buildOfflineCache(directory);
  const worker = await readFile(path.join(directory, "sw.js"), "utf8");
  const second = await buildOfflineCache(directory);
  assert.deepEqual(second, first);
  assert.equal(await readFile(path.join(directory, "sw.js"), "utf8"), worker);
  assert.deepEqual(first.files, ["_next/static/app.js", "./", "practice/__next.tree.txt", "practice/", "practice/index.txt", "styles.css"]);
  assert.match(worker, new RegExp(`const OFFLINE_VERSION = "${first.version}";`));
  assert.ok(!worker.includes("/* OFFLINE_MANIFEST */"));
  const integrity = JSON.parse(worker.match(/^const OFFLINE_INTEGRITY = (.+);$/m)[1]);
  assert.deepEqual(integrity["./"], { bytes: 4, sha256: createHash("sha256").update("home").digest("hex") });
  await writeFile(path.join(directory, "practice/index.txt"), "updated RSC");
  assert.notEqual((await buildOfflineCache(directory)).version, first.version);
});

test("build rejects oversized offline entries rather than emitting an incomplete manifest", async t => {
  const directory = await fixture(t, { "index.html": "home", "large.js": Buffer.alloc(limits.offlineFileBytes + 1) });
  await assert.rejects(buildOfflineCache(directory), /Offline file large.js budget exceeded/);
  await assert.rejects(readFile(path.join(directory, "sw.js")), /ENOENT/);
});

async function workerHarness(files = ["./", "practice/", "practice/index.txt"], options = {}) {
  const template = await readFile(new URL("../scripts/offline-worker.js", import.meta.url), "utf8");
  const handlers = new Map(), deleted = [], matches = [], network = [], downloads = [];
  const cached = new Map();
  let claims = 0, skips = 0, active = 0, maxActive = 0, present = true;
  const scope = "https://example.com/app/";
  const cacheName = "cna-offline-%2Fapp%2F-test-version";
  const body = url => "content:" + new URL(url).pathname;
  const integrity = Object.fromEntries(files.map(file => {
    const text = body(new URL(file, scope).href);
    return [file, { bytes: Buffer.byteLength(text), sha256: createHash("sha256").update(text).digest("hex") }];
  }));
  const cache = {
    async put(url, response) { cached.set(url, response); },
    async keys() { return [...cached.keys()].map(url => new Request(url)); },
    async match(url, matchOptions) {
      matches.push({ url, options: matchOptions });
      if (options.failRead) throw new Error("storage unavailable");
      return cached.get(url);
    },
  };
  const self = {
    registration: { scope },
    addEventListener(name, handler) { handlers.set(name, handler); },
    clients: { async claim() { claims++; } },
    skipWaiting() { skips++; },
  };
  vm.runInNewContext(template.replace("/* OFFLINE_MANIFEST */", "const OFFLINE_VERSION = \"test-version\"; const OFFLINE_FILES = " + JSON.stringify(files) + "; const OFFLINE_INTEGRITY = " + JSON.stringify(integrity) + ";"), {
    self, URL, Request, crypto: webcrypto, Uint8Array, AbortController, setTimeout, clearTimeout,
    caches: {
      async open(name) { assert.equal(name, cacheName); if (options.failOpen) throw new Error("storage unavailable"); return cache; },
      async has(name) { assert.equal(name, cacheName); return present; },
      async keys() { if (options.failCleanup) throw new Error("storage unavailable"); return options.cacheNames ?? []; },
      async delete(name) { deleted.push(name); if (name === cacheName) { present = false; cached.clear(); } return true; },
    },
    async fetch(request) {
      if (request.cache !== "reload") { network.push(request); return { source: "network" }; }
      const index = downloads.push(request);
      active++; maxActive = Math.max(maxActive, active);
      try {
        await new Promise(resolve => setImmediate(resolve));
        if (options.failAt === index) throw new Error("download failed");
        if (request.signal.aborted) throw new Error("download aborted");
        const pathname = new URL(request.url).pathname;
        const type = pathname.endsWith("/") ? "text/html" : pathname.endsWith(".txt") ? "text/plain" : "text/javascript";
        const text = body(request.url);
        return new Response(options.badHashAt === index ? "x" + text.slice(1) : options.badLengthAt === index ? text + "x" : text,
          { status: options.badStatusAt === index ? 404 : 200, headers: { "Content-Type": options.badMimeAt === index ? "text/html" : type } });
      } finally { active--; }
    },
  });
  return {
    deleted, matches, network, cached, downloads, cacheName,
    get claims() { return claims; }, get skips() { return skips; }, get maxActive() { return maxActive; },
    lifecycle(name) {
      let pending;
      handlers.get(name)({ waitUntil(promise) { pending = promise; } });
      return pending;
    },
    async status() {
      let pending, reply;
      handlers.get("message")({ data: { type: "CNA_OFFLINE_STATUS" }, ports: [{ postMessage(value) { reply = value; } }], waitUntil(promise) { pending = promise; } });
      await pending;
      return JSON.parse(JSON.stringify(reply));
    },
    request(url, method = "GET", headers) {
      const request = new Request(url, { method, headers });
      let response;
      handlers.get("fetch")({ request, respondWith(promise) { response = promise; } });
      return { request, response };
    },
  };
}
test("install verifies bytes and hashes in bounded batches without forced activation", async () => {
  const worker = await workerHarness(Array.from({ length: 19 }, (_, i) => "asset-" + i + ".js"));
  await worker.lifecycle("install");
  assert.equal(worker.downloads.length, 19);
  assert.equal(worker.maxActive, 8);
  assert.equal(worker.cached.size, 19);
  assert.ok(worker.downloads.every(request => request.cache === "reload" && request.redirect === "error"));
  assert.deepEqual(worker.deleted, []);
  assert.equal(worker.skips, 0);
  assert.equal((await worker.status()).complete, true);
});
test("failed, wrong-MIME, wrong-length, mixed-release and error responses delete only incomplete version", async () => {
  for (const options of [{ failAt: 10 }, { badMimeAt: 10 }, { badLengthAt: 10 }, { badHashAt: 10 }, { badStatusAt: 10 }]) {
    const worker = await workerHarness(Array.from({ length: 19 }, (_, i) => "asset-" + i + ".js"), options);
    await assert.rejects(worker.lifecycle("install"));
    assert.deepEqual(worker.deleted, [worker.cacheName]);
    assert.equal(worker.cached.size, 0);
    assert.equal(worker.downloads.length, 16);
    assert.equal(worker.skips, 0);
    assert.equal((await worker.status()).complete, false);
  }
});
test("activation removes only older caches in scope and tolerates cleanup failures", async () => {
  const worker = await workerHarness(undefined, { cacheNames: ["cna-offline-%2Fapp%2F-old", "cna-offline-%2Fapp%2F-test-version", "cna-offline-%2Fother%2F-old", "unrelated-cache"] });
  await worker.lifecycle("activate");
  assert.deepEqual(worker.deleted, ["cna-offline-%2Fapp%2F-old"]);
  assert.equal(worker.claims, 1);
  assert.equal(worker.skips, 0);
  const unavailable = await workerHarness(undefined, { failCleanup: true });
  await unavailable.lifecycle("activate");
  assert.equal(unavailable.claims, 1);
});
test("offline status detects missing entries even after successful installation", async () => {
  const worker = await workerHarness();
  await worker.lifecycle("install");
  assert.deepEqual(await worker.status(), { type: "CNA_OFFLINE_STATUS", complete: true, version: "test-version" });
  worker.cached.delete("https://example.com/app/practice/");
  assert.equal((await worker.status()).complete, false);
});
test("document queries use cached HTML while RSC payload paths remain distinct", async () => {
  const worker = await workerHarness();
  const html = { source: "HTML" }, rsc = { source: "RSC" };
  worker.cached.set("https://example.com/app/practice/", html);
  worker.cached.set("https://example.com/app/practice/index.txt", rsc);
  assert.equal(await worker.request("https://example.com/app/practice/?year=2025").response, html);
  assert.equal(await worker.request("https://example.com/app/practice/index.txt?_rsc=abc").response, rsc);
  assert.equal(worker.network.length, 0);
  assert.ok(worker.matches.every(match => match.options.ignoreVary === true));
});
test("foreign, outside-scope, non-GET, unknown, asset-query and range requests pass through", async () => {
  const worker = await workerHarness(["./", "practice/", "app.js"]);
  for (const [url, method, headers] of [
    ["https://other.com/app/practice/", "GET"],
    ["https://example.com/elsewhere/", "GET"],
    ["https://example.com/application/practice/", "GET"],
    ["https://example.com/app/practice/", "POST"],
    ["https://example.com/app/unknown/", "GET"],
    ["https://example.com/app/app.js?v=other", "GET"],
    ["https://example.com/app/app.js", "GET", { Range: "bytes=0-10" }],
  ]) assert.equal(worker.request(url, method, headers).response, undefined);
  assert.equal(worker.matches.length, 0);
  assert.equal(worker.network.length, 0);
});
test("missing entries and unavailable Cache Storage fall back to the original network request", async () => {
  for (const options of [{}, { failRead: true }, { failOpen: true }]) {
    const worker = await workerHarness(undefined, options);
    const result = worker.request("https://example.com/app/practice/?year=2025");
    assert.deepEqual(await result.response, { source: "network" });
    assert.equal(worker.network[0], result.request);
    if (!options.failOpen) assert.equal(worker.matches[0].url, "https://example.com/app/practice/");
  }
});
