import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { questions } from "../src/data/questions/index.ts";
import { slugify } from "../src/lib/filters.ts";
import { categoryNames } from "../src/types/question.ts";

const site = new URL("https://leo0331.github.io/cna-practice/");
export async function verifyPublicRelease(expected, request = fetch) {
  if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error("Expected build worker SHA-256 required");
  async function get(relative, mime) {
    const url = new URL(relative, site);
    if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) throw new Error("Outside public site scope");
    const res = await request(url.href, { redirect: "error", cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(10_000) });
    if (!res.ok || !mime.test(res.headers.get("content-type") ?? "")) throw new Error("Unexpected public response: " + url.pathname + " (" + res.status + ")");
    return Buffer.from(await res.arrayBuffer());
  }
  const workerBytes = await get("sw.js", /^(text|application)\/(javascript|x-javascript|ecmascript)\b/i);
  const worker = workerBytes.toString("utf8");
  if (createHash("sha256").update(workerBytes).digest("hex") !== expected) throw new Error("Public service worker does not match deployed build");
  if (!/^const OFFLINE_VERSION = "[a-f0-9]{20}";$/m.test(worker)) throw new Error("Missing worker release marker");
  const manifest = worker.match(/^const OFFLINE_FILES = (.+);$/m);
  if (!manifest) throw new Error("Missing worker manifest");
  const cached = new Set(JSON.parse(manifest[1]));
  const routes = ["", "questions/", "practice/", "topics/", "about/", ...questions.map(q => "questions/" + q.id + "/"), ...Object.keys(categoryNames).map(c => "categories/" + c + "/"), ...new Set(questions.map(q => "topics/" + slugify(q.topic) + "/"))];
  const xml = (await get("sitemap.xml", /^(text|application)\/xml\b/i)).toString("utf8");
  for (const route of routes) {
    if (!cached.has(route || "./") || !xml.includes("<loc>" + new URL(route, site).href + "</loc>")) throw new Error("Missing public route in release manifest or sitemap: " + route);
  }
  const checked = new Set();
  const integrityMatch = worker.match(/^const OFFLINE_INTEGRITY = (.+);$/m);
  if (!integrityMatch) throw new Error("Missing public integrity manifest");
  const integrity = JSON.parse(integrityMatch[1]);
  function verifyBody(relative, body) {
    const key = relative || "./";
    if (integrity[key]?.bytes !== Buffer.byteLength(body) || integrity[key]?.sha256 !== createHash("sha256").update(body).digest("hex")) throw new Error("Public release bytes mismatch: " + key);
  }
  for (const route of ["", "questions/", "practice/", "questions/" + questions[0].id + "/"]) {
    const htmlBytes = await get(route || "./", /^text\/html\b/i);
    verifyBody(route, htmlBytes);
    const html = htmlBytes.toString("utf8");
    if (!html.includes("<html") || !html.includes("CNA Practice")) throw new Error("Unexpected public HTML: " + route);
    for (const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi)) {
      const url = new URL(match[1].replaceAll("&amp;", "&"), site);
      if (!url.pathname.includes("/_next/static/") || !/\.(js|css)$/.test(url.pathname)) continue;
      if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) throw new Error("Invalid public asset scope");
      if (checked.has(url.href)) continue;
      checked.add(url.href);
      const body = await get(url.href, url.pathname.endsWith(".js") ? /^(text|application)\/(javascript|x-javascript|ecmascript)\b/i : /^text\/css\b/i);
      verifyBody(decodeURIComponent(url.pathname.slice(site.pathname.length)), body);
    }
  }
  if (!checked.size) throw new Error("No public assets verified");
  return { routes: routes.length, assets: checked.size, version: worker.match(/^const OFFLINE_VERSION = "([^"]+)";$/m)[1] };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { console.log("Public smoke passed:", await verifyPublicRelease(process.env.EXPECTED_WORKER_SHA256 ?? "")); lastError = undefined; break; }
    catch (error) { lastError = error; console.error("Public smoke attempt " + attempt + ": " + error.message); if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 10_000)); }
  }
  if (lastError) throw lastError;
}
