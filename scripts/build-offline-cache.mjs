import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { limits, enforceBudget } from "./buildBudgets.mjs";

export async function buildOfflineCache(outputDirectory) {
  const template = await readFile(new URL("./offline-worker.js", import.meta.url), "utf8");
  const files = [];
  async function walk(directory, prefix = "") {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = `${prefix}${entry.name}`;
      if (entry.isDirectory()) await walk(path.join(directory, entry.name), `${relative}/`);
      else if (/\.(html|txt|js|css|svg|png|jpg|jpeg|webp|ico|woff2?)$/.test(entry.name) && relative !== "sw.js") files.push(relative);
    }
  }
  await walk(outputDirectory);
  files.sort();
  const hash = createHash("sha256").update(template);
  enforceBudget("Offline files", files.length, limits.offlineFiles);
  let bytes = 0;
  const integrity = {};
  const urlFor = file => file === "index.html" ? "./" : file.endsWith("/index.html") ? file.slice(0, -10) : file;
  for (const file of files) {
    const content = await readFile(path.join(outputDirectory, file));
    enforceBudget("Offline file " + file, content.length, limits.offlineFileBytes);
    const sha256 = createHash("sha256").update(content).digest("hex");
    hash.update(JSON.stringify([file, content.length, sha256]));
    integrity[urlFor(file)] = { bytes: content.length, sha256 };
    bytes += content.length;
    enforceBudget("Offline bytes", bytes, limits.offlineBytes);
  }
  const version = hash.digest("hex").slice(0, 20);
  // Directory URLs are the URLs used by Next links and the exported site.
  const urls = files.map(urlFor);
  const manifest = `const OFFLINE_VERSION = ${JSON.stringify(version)};\nconst OFFLINE_FILES = ${JSON.stringify(urls)};\nconst OFFLINE_INTEGRITY = ${JSON.stringify(integrity)};`;
  await writeFile(path.join(outputDirectory, "sw.js"), template.replace("/* OFFLINE_MANIFEST */", manifest));
  return { version, files: urls, bytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildOfflineCache(path.resolve("out"));
  console.log(`Offline cache: ${result.files.length} files, ${(result.bytes / 1024 / 1024).toFixed(1)} MB (uncompressed), version ${result.version}`);
}
