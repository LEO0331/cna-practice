# CNA Practice repository instructions

- Keep the site a static, local-first educational application. Do not introduce accounts, a database, telemetry or external AI services without explicit approval.
- Preserve printed historical exam wording, typos, source references and question IDs. Revision guidance is unofficial. Verified means supported by the supplied student notes, not an official marking scheme. Do not automatically promote answer status or resolve ambiguous assumptions. Review docs/dataset-review.md.
- Keep domain and persistence logic in src/lib, question data in src/data/questions, and UI in src/app and src/components. Access storage through the persistence modules and use shared query/slug helpers. Render educational content as text, never raw HTML.
- Preserve keyboard shortcuts, accessible reveal controls, printing, progress and session restoration, and service-worker activation without a forced reload.
- Use Node 24 and npm ci. Run npm run check:fast, npm run audit:exports, and build with PAGES_BASE_PATH=/cna-practice SITE_URL=https://leo0331.github.io/cna-practice. Run node scripts/checkExport.mjs and npm run test:browser after installing Playwright Chromium.
- Require CI / check and CI / browser plus review before merge. Never disable tests, lint or Chromium sandboxing to pass checks. Do not merge or deploy without owner approval. Changes to production configuration, educational content or persistent schemas require explicit review.
- Do not commit agent state, local logs, build output or browser artifacts. See docs/engineering-quality.md.
