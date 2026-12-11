import { chromium, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const basePath = "/cna-practice/";
const root = path.resolve("out");
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".xml": "application/xml" };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (!url.pathname.startsWith(basePath)) { res.writeHead(404).end(); return; }
    const relative = decodeURIComponent(url.pathname.slice(basePath.length));
    let filename = path.resolve(root, relative);
    if (path.relative(root, filename).startsWith("..") || path.isAbsolute(path.relative(root, filename))) { res.writeHead(403).end(); return; }
    if ((await stat(filename)).isDirectory()) {
      if (!url.pathname.endsWith("/")) { res.writeHead(308, { Location: url.pathname + "/" + url.search }).end(); return; }
      filename = path.join(filename, "index.html");
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(filename)] || "application/octet-stream", "Cache-Control": "no-store" }).end(await readFile(filename));
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const site = origin + basePath;
let browser;
try {
  browser = await chromium.launch({ headless: true, chromiumSandbox: true });
  async function context(options = {}) {
    const value = await browser.newContext(options);
    await value.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    return value;
  }
  const online = await context({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const page = await online.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(site + "questions/");
  await expect(page.getByRole("heading", { name: "Browse questions" })).toBeVisible();
  await expect(page.locator(".question-card")).toHaveCount(101);
  const yearFilter = page.getByRole("combobox", { name: "Year", exact: true });
  await expect(yearFilter).toBeVisible();
  for (const name of ["Category / Layer", "Topic", "Question type", "Answer status", "My progress"]) {
    await expect(page.getByRole("combobox", { name, exact: true })).toBeVisible();
  }
  await yearFilter.selectOption("2015");
  await expect(page.locator(".question-card")).toHaveCount(35);
  await expect(page).toHaveURL(/year=2015/);
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  await search.fill("TCP");
  await expect(page).toHaveURL(/search=TCP/);
  await expect(page.locator(".question-card").first()).toBeVisible();
  await search.press("f");
  await expect(search).toHaveValue("TCPf");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".question-card")).toHaveCount(101);
  await page.locator(".question-card").first().click();
  await expect(page.getByRole("button", { name: "Show Answer", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Full Answer" })).toBeHidden();
  await page.keyboard.press("f");
  await expect(page.getByRole("heading", { name: "Full Answer" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as Reviewed" }).click();
  await page.getByRole("button", { name: "☆ Bookmark" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "✓ Reviewed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "★ Bookmarked" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Full Answer" })).toBeHidden();
  console.log("PASS: search, URL filters, shortcuts, answer reveal and progress persistence");
  await page.goto(site + "practice/");
  await expect(page.getByRole("button", { name: "Start practice" })).toBeVisible();
  for (const name of ["Year", "Layer", "Topic"]) {
    await expect(page.getByRole("combobox", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("combobox", { name: "Number of questions", exact: true }).selectOption("5");
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByText("Question 1 / 5", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Previous/ })).toBeDisabled();
  await page.getByRole("button", { name: /Next/ }).click();
  await expect(page.getByText("Question 2 / 5", { exact: true })).toBeVisible();
  const prompt = await page.locator(".prompt").textContent();
  await page.reload();
  await expect(page.getByText("Question 2 / 5", { exact: true })).toBeVisible();
  await expect(page.locator(".prompt")).toHaveText(prompt);
  await page.getByRole("button", { name: "Start new session" }).click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.goto(site);
  await expect(page.getByText(/0 \/ 101.*reviewed/)).toBeVisible();
  // Exercise stale shared URLs and corrupt but recoverable v1 storage on the actual exported app.
  await page.goto(site + "questions/?year=bogus&category=constructor&topic=unknown&type=essay&status=official&progress=bad");
  await expect(page.locator(".question-card")).toHaveCount(101);
  await expect(page.getByRole("combobox", { name: "Year", exact: true })).toHaveValue("");
  await page.evaluate(() => {
    localStorage.setItem("cna-practice-progress-v1", JSON.stringify({ reviewed: ["2013-q3-b", "2013-q3-b", null, 123], bookmarked: ["gone", true], lastViewed: "../gone" }));
    localStorage.setItem("cna-practice-session-v1", JSON.stringify({ year: "2013", category: "constructor", topic: "unknown", count: "5", sessionIds: ["gone", "2013-q3-b", "2013-q3-b"], index: 1 }));
  });
  await page.goto(site + "practice/");
  await expect(page.getByText("Question 1 / 1", { exact: true })).toBeVisible();
  const figure = await page.locator(".figure-note").textContent();
  assert.ok(figure && figure.includes("Figure required:"));
  await page.goto(site + "questions/2013-q3-b/");
  await expect(page.locator(".figure-note")).toHaveText(figure);
  await expect(page.getByRole("button", { name: "✓ Reviewed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "☆ Bookmark" })).toBeVisible();
  assert.deepEqual(errors, []);
  await online.close();
  console.log("PASS: practice navigation, restore and progress reset");

  for (const colorScheme of ["light", "dark"]) {
    const mobile = await context({ viewport: { width: 390, height: 844 }, colorScheme, serviceWorkers: "block" });
    const p = await mobile.newPage();
    for (const route of ["", "questions/", "questions/2013-q3-b/", "practice/"]) {
      await p.goto(site + route);
      await expect(p.getByRole("main")).toBeVisible();
      if (route === "questions/") await expect(p.locator(".question-card").first()).toBeVisible();
      if (route === "practice/") await expect(p.getByRole("button", { name: "Start practice" })).toBeVisible();
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "Horizontal overflow: " + route);
      await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      const violations = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => ({ target: n.target, details: n.failureSummary })) })));
      assert.deepEqual(violations, [], colorScheme + " " + route);
    }
    await mobile.close();
    console.log("PASS: 390px " + colorScheme + " layout and axe WCAG checks");
  }

  const offline = await context();
  const o = await offline.newPage();
  await o.goto(site);
  await expect(o.getByText("Available offline", { exact: true })).toBeVisible({ timeout: 120_000 });
  await o.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 30_000 });
  await offline.setOffline(true);
  await o.goto(site + "practice/");
  await expect(o.getByRole("button", { name: "Start practice" })).toBeVisible();
  await o.getByRole("button", { name: "Start practice" }).click();
  await expect(o.getByText("Question 1 / 10", { exact: true })).toBeVisible();
  await o.getByRole("button", { name: /Next/ }).click();
  await expect(o.getByText("Question 2 / 10", { exact: true })).toBeVisible();
  await o.reload();
  await expect(o.getByText("Question 2 / 10", { exact: true })).toBeVisible();
  await o.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Questions" }).click();
  await expect(o.locator(".question-card").first()).toBeVisible();
  await o.evaluate(async () => {
    const names = await caches.keys();
    const name = names.find(value => value.startsWith("cna-offline-"));
    if (!name) throw new Error("Missing active cache");
    const cache = await caches.open(name);
    if (!await cache.delete(new URL("/cna-practice/practice/", location.origin).href)) throw new Error("Missing cached practice route");
    window.dispatchEvent(new Event("focus"));
  });
  await expect(o.getByText("Offline saving unavailable", { exact: true })).toBeVisible();
  await offline.close();
  console.log("PASS: real service worker, offline reload and navigation");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
