# G2-W04-FE · demo locale continuity · 2026-12-13 UTC

**Worker 2 → Prime for independent review.** New candidate from `45d95b193089a09f83bb698d6ea3d04a26545f10` plus the frontend preparation log on `781122a94de259aa4a296bea349f8ebc8b4ec64a`. This is a narrow correction to the [W03 observation](W03-preview.md), not a new hosted Preview, W04 acceptance, or an operational stay. The frozen W03 test still characterizes `f3ab5182` unchanged.

## Change and tests

The [demo provider](../../../src/app/providers.tsx) used to initialize to English even when reloading its current Arabic entry. It now records just the Arabic display preference in the current default property's history entry. It preserves the router's key, index, payload, URL and history length. English or a temporary hotel clears the marker. A fresh visit starts in English. No new web storage, guest data, permissions or form persistence. If the history or navigation signal is unavailable, the live controls still work; restoration is best effort. Real session authority and expiry remain [separate work](../plans/S15.md).

- [Regression spec](../../../tests/e2e/locale-reload.spec.ts): native 390×844 and 1440×900, framed desktop, dark theme, removal of unsent drafts, explicit return to English, fresh/tab entry, hotel switch, Back/Forward with review state, and fixed-time reload. The original 270 cases and their expectations are unchanged. The original listing SHA-256 was `bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d`; the new 277/17-file listing is `c4424136274674cc5b6a74c7d16c3ae82ce7b3645dbdb202385f9566cae1f064`. Removing only the new test lines and count left the original names and positions byte-identical.
- Baseline: four language assertions failed, two isolation controls passed. First correction: 6/6 in dev and compiled, plus 33/33 unchanged dev cases from the [PREP selection](../memory/worker-2/frontend.md). These 33 were **before** the final fallback, not a combined run.
- Then a fixed-clock screenshot exposed a remaining failure. At the same URL Chromium reported a reload, but Playwright's fixed clock omitted Navigation Timing entries. The new seventh test failed (`Extra towels` instead of `مناشف إضافية`). The provider now uses standard document activation when no timing entry is exposed. Without a positive reload signal it does not restore.
- Final local verification: dev **7/7** in 23.5 s, compiled **7/7** in 16.1 s. No skips, retries or flaky cases. Private JSON SHA-256: second failure `446bd2c3915396e910178e2fd27c53ca757c9b7d71d0bf90d10290abde2f25ae`; dev `42ef32528029239d8cfd16198346603108d18740f5c35bd3bbcaa24a306bbdb9`; compiled `77186bde84fbf4de4e1618d1959271bd4e439fcd92f834cd3219363b9ced6982`.

## Reproduction

Clean export plus the two changed runtime/test files, Node 24.24.0, npm 11.21.3, Linux cloud, Playwright 1.65.1. Recorded W00 substitute Chromium 158.0.8127.0, not packaged Chromium 159. Run:

```sh
npm ci --ignore-scripts --offline --no-fund --no-audit
npm run typecheck && npm run lint && npm run build
npm run test:e2e -- --list
npm run test:e2e -- tests/e2e/locale-reload.spec.ts --workers=1 --retries=0
```

Use a hydrated cache for offline installation. For the evidence runs an isolated config extended the tracked one, selected the pinned alternative executable, disabled outside DNS, refused server reuse and bound only loopback (4272 for new cases; 4173 for the original subset). Repeat against `npm run preview` instead of `npm run dev` with the same base URL, strict port and flags. Both listeners closed. A separate `tsc` check extending `tsconfig.app.json` with Node/Vite types and all 17 spec files passed. Lock unchanged, 182 installed packages, existing ESLint deprecation warning. SHA-256 of the sorted `sha256sum` lines for all 112 `dist/` files: `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`.

## Browser evidence and limits

- Local intercepted, manifest-checked GETs only; synthetic data, 2026-11-30 16:30 Amman, DPR 1, reduced motion. For the towel detail, capture before/after reload in EN/AR × light/dark at 320×640, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080, 844×390 and 640×320. All **44** pairs retained language, direction and theme; Alexandria ready, zero horizontal overflow, review action focusable and reachable after scrolling. 21 identical pixel pairs; 23 differed only within top controls (at most 63×44 pixels, no changes below row 75). Difference summary SHA-256 `ef7a03c1281a94fdabf1352ec8f88fd20d81d728b86d9cf1b80c4c87030e6681`. Raw captures and logs kept private.
- The old 390 and 1440 builds lost Arabic in both themes. On the new compiled catalog → towels → reload path, both retained AR/RTL dark with the same history length and only the existing theme storage key. Visually sampled mobile and desktop RTL, scrolled mobile focus and 320 English. Existing small-screen issue: English location wraps mid-word at 320. Old and new English dark images there were byte-identical. Do not conflate that layout issue with the language fix.
- Missing catalog images (`room`, `suite`, `lobby`) were still observed; the 21 excluded private assets and original negative tests were not changed. No physical phone, other browser, screen reader, field performance or universal accessibility claim. Full integrated run and review remain with Prime. If needed, withhold this runtime change and compare against the first parent; no data migration or server change is involved.
