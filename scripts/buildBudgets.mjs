// Conservative initial release ceilings: baseline PR B was 665 files / 7.2 MiB.
export const limits = Object.freeze({
  offlineFiles: 900,
  offlineBytes: 10 * 1024 * 1024,
  offlineFileBytes: 2 * 1024 * 1024,
  javascriptBytes: 4 * 1024 * 1024,
  javascriptGzipBytes: 1536 * 1024,
  largestJavascriptGzipBytes: 512 * 1024,
  routeJavascriptGzipBytes: 1024 * 1024,
});
export function enforceBudget(name, actual, maximum) {
  if (!Number.isSafeInteger(actual) || actual < 0 || actual > maximum) throw new Error(name + " budget exceeded: " + actual + " > " + maximum);
}
