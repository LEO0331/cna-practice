import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { limits, enforceBudget } from "./buildBudgets.mjs";

export async function checkBundleBudget(directory = "out", base = "/cna-practice", budget = limits) {
  const root = path.resolve(directory);
  const files = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(target);
      else files.push(path.relative(root, target).split(path.sep).join("/"));
    }
  }
  await walk(root);
  const sizes = new Map();
  let raw = 0, gzip = 0, largest = 0, largestRoute = 0;
  for (const file of files.filter(file => file.startsWith("_next/static/") && file.endsWith(".js"))) {
    const bytes = await readFile(path.join(root, file));
    const compressed = gzipSync(bytes).length;
    sizes.set(file, compressed);
    raw += bytes.length; gzip += compressed; largest = Math.max(largest, compressed);
  }
  if (!sizes.size) throw new Error("No exported JavaScript bundles");
  const prefix = base + "/";
  for (const file of files.filter(file => file.endsWith(".html"))) {
    const html = await readFile(path.join(root, file), "utf8");
    const refs = new Set();
    for (const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi)) {
      const url = new URL(match[1].replaceAll("&amp;", "&"), "https://export.invalid" + prefix);
      if (!url.pathname.includes("/_next/static/") || !url.pathname.endsWith(".js")) continue;
      if (url.origin !== "https://export.invalid" || !url.pathname.startsWith(prefix)) throw new Error("JavaScript outside export scope");
      const asset = decodeURIComponent(url.pathname.slice(prefix.length));
      if (!sizes.has(asset)) throw new Error("Missing JavaScript bundle: " + asset);
      refs.add(asset);
    }
    largestRoute = Math.max(largestRoute, [...refs].reduce((sum, asset) => sum + sizes.get(asset), 0));
  }
  if (!largestRoute) throw new Error("No initial JavaScript references");
  for (const [name, actual, max] of [["Total JS bytes", raw, budget.javascriptBytes], ["Total JS gzip", gzip, budget.javascriptGzipBytes], ["Largest JS gzip", largest, budget.largestJavascriptGzipBytes], ["Largest route JS gzip", largestRoute, budget.routeJavascriptGzipBytes]]) enforceBudget(name, actual, max);
  return { chunks: sizes.size, raw, gzip, largest, largestRoute };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log("JavaScript budgets:", await checkBundleBudget(process.argv[2], process.env.PAGES_BASE_PATH ?? "/cna-practice"));
