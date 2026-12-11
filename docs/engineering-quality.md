# Engineering quality gates

PR CI builds the actual project-site path /cna-practice using the public site URL, with read-only contents permission. Node 24 and npm ci use the committed lock. CI/check runs lint (zero warnings), strict TypeScript, Node tests, advisory unused-export inventory, static export and route/asset/offline manifest validation. CI/browser builds separately and runs real sandboxed Chromium against a local static file server at the production base path. It tests search/filter URLs, answer reveals, keyboard shortcuts, review/bookmark persistence, practice restore and reset, 390px light/dark layouts, axe WCAG 2/2.1 A/AA checks and real offline navigation. Browser runs block third-party requests and use synthetic local progress only. The AppArmor exception on Ubuntu is scoped to Playwright headless Chromium; the browser sandbox remains enabled.

Run locally:

```sh
npm ci
npm run check:fast
npm run audit:exports
PAGES_BASE_PATH=/cna-practice SITE_URL=https://leo0331.github.io/cna-practice npm run build
node scripts/checkExport.mjs
npx --no-install playwright install chromium
npm run test:browser
```

The architecture lint rule detects direct storage access, domain-to-UI imports, dataset bypasses and raw HTML sinks; regression tests use ESLint's Linter. This is a syntactic guardrail, not a security sandbox. The TypeScript symbol-based export inventory is advisory (may miss .mjs tests, dynamic consumers and aliases); review candidates before removal. Next convention exports and dataset modules are excluded.

Playwright 1.65.0 dependency entries were copied from the existing verified taipei-faith-map lock at 62dc9b3ac5916fede0e1f204d188db83fa1238e2; axe-core 4.13.0 was already locked and is now explicit. Existing ESLint 9 and Next 15 lint config remain pending a compatible major upgrade with a regenerated npm lock; ESLint 9's deprecation warning is not suppressed. No runtime dependency changes.

Action pins are the exact SHAs observed in successful CNA deployment 48679923135; privileged Pages permissions belong only to the deploy job. Require CI/check and CI/browser in a main branch protection rule or ruleset through repository settings after the checks appear; this PR does not itself enforce protected merges. No production deployment or live browser test is implied. PR B owns domain contracts, calculation checks and shared question presentation; PR C owns practice reducers, cache bounds and public smoke checks.

## PR B — domain and educational contracts

The existing v1 progress and practice-session keys remain unchanged. Progress reads accept unknown JSON, salvage only known unique IDs and omit invalid last-viewed links. Session restoration validates safe indices/counts, deduplicates and preserves the current question when possible. The same filter parser handles URL selections and restored preferences; unrecognized or conflicting selections are ignored, search text is preserved. No tracking or storage migration is introduced.

Question types require historical source metadata and figure descriptions when applicable. The prebuild validator accepts unknown input, reports invalid field contents, identity/reference mismatches, source metadata, slug collisions and figure dependencies without changing data. All 101 historical records and their statuses are preserved. QuestionPrompt provides the same figure context in detail and session views. Generated tests cover filter combinations, adjacency, malformed data, progress and exhaustive small-session restore cases. Browser verification checks malformed URL/storage recovery and figure parity.

Test-only independent calculation fixtures check CRC (2013 Q4(c)), IPv4 fragmentation (2013 Q3(g), 20-byte header), subnet capacity and allocation (2013 Q3(e), 2015 Q4(c)), and shortest-path costs (2015 Q3(a), transcribed figure). Differential checks compare XOR division/register and Dijkstra/Bellman–Ford. These tests cover selected numerical claims, not full answers, all calculations, official marking schemes or original PDF fidelity. Keep the source wording, assumptions and verification statuses unchanged; investigate a failing fixture rather than silently revising educational content. PR C still owns the practice reducer, cache bounds and public smoke checks.
