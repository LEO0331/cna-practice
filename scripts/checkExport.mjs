import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { questions } from "../src/data/questions/index.ts";
import { slugify } from "../src/lib/filters.ts";
import { categoryNames } from "../src/types/question.ts";

export async function verifyExport(directory = "out", base = "/cna-practice") {
  if (!/^(?:\/[A-Za-z0-9_-]+)*$/.test(base)) throw new Error("Invalid static export base");
  const root = path.resolve(directory);
  const site = new URL(base + "/", "https://export.invalid");
  async function file(relative) {
    const target = path.resolve(root, relative);
    if (path.relative(root, target).startsWith("..") || path.isAbsolute(path.relative(root, target))) throw new Error("Asset escapes export");
    if (!(await stat(target)).isFile()) throw new Error("Missing exported file: " + relative);
    return readFile(target, "utf8");
  }
  const routes = ["", "questions/", "practice/", "topics/", "about/",
    ...questions.map(q => "questions/" + q.id + "/"),
    ...Object.keys(categoryNames).map(category => "categories/" + category + "/"),
    ...new Set(questions.map(q => "topics/" + slugify(q.topic) + "/"))];
  let assetReferences = 0;
  for (const route of routes) {
    const html = await file(route + "index.html");
    if (!html.includes("<html")) throw new Error("Invalid exported document: " + route);
    for (const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi)) {
      const raw = match[1].replaceAll("&amp;", "&");
      const url = new URL(raw, site);
      if (!url.pathname.includes("/_next/static/")) continue;
      if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) throw new Error("Asset outside deployment base: " + raw);
      await file(decodeURIComponent(url.pathname.slice(site.pathname.length)));
      assetReferences++;
    }
  }
  if (!assetReferences) throw new Error("No exported static asset references found");
  const worker = await file("sw.js");
  const match = worker.match(/^const OFFLINE_FILES = (.+);$/m);
  if (!match || !/^const OFFLINE_VERSION = "[a-f0-9]{20}";$/m.test(worker)) throw new Error("Missing content-versioned offline manifest");
  const cached = new Set(JSON.parse(match[1]));
  const integrityMatch = worker.match(/^const OFFLINE_INTEGRITY = (.+);$/m);
  if (!integrityMatch) throw new Error("Missing offline integrity manifest");
  const integrity = JSON.parse(integrityMatch[1]);
  if (Object.keys(integrity).length !== cached.size) throw new Error("Offline manifest entry mismatch");
  for (const route of cached) {
    if (typeof route !== "string" || !route || /[?#\\]/.test(route) || route.split("/").includes("..") || route.startsWith("/") || /^[a-z]+:/i.test(route)) throw new Error("Invalid offline route: " + route);
    const relative = route === "./" ? "index.html" : route.endsWith("/") ? route + "index.html" : route;
    const absolute = path.resolve(root, relative);
    if (path.relative(root, absolute).startsWith("..") || path.isAbsolute(path.relative(root, absolute))) throw new Error("Offline entry escapes export");
    const bytes = await readFile(absolute);
    if (integrity[route]?.bytes !== bytes.length || integrity[route]?.sha256 !== createHash("sha256").update(bytes).digest("hex")) throw new Error("Offline integrity mismatch: " + route);
  }
  for (const route of routes) if (!cached.has(route || "./")) throw new Error("Missing offline route: " + route);
  await file("sitemap.xml");
  return { routes: routes.length, assetReferences, offlineFiles: cached.size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log("Static export verified:", await verifyExport(process.argv[2], process.env.PAGES_BASE_PATH ?? "/cna-practice"));
}
