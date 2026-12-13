# G2-W04-FE-R · integrated browser outcomes

Prime, 2026-12-13 UTC. Base 213efdf9 plus Worker 2 frontend 2ee9ebbc. The candidate application and test blobs are byte-identical to the protected inputs checked separately before merge. [Owner-approved scope](../RECOVERY.md) · [worker characterization](W04-frontend.md) · [unmodified W00 controls](W00-frontend.md).

**First run: 277 discovered, 255 passed, 10 failed on unavailable imagery, 12 blocked at browser launch, 0 skipped, 0 retries, 0 flaky. Exit 1.** The seven additional tests passed. The 270 old cases passed 248, failed 10 and were blocked 12. Not a green gate.

- Clean install from the hydrated npm cache on this isolated Linux runner, Node 24.24.0, npm 11.21.3. Root typecheck, lint, build, 18 contract cases and 34 boundary cases passed. Dist contained 112 files with sorted path/content SHA-256 012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c, independently matching Worker 2. The [hosted scope](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49111189886) at 213efdf9 was successful but predates the language correction.
- Launch-only external configuration on the inherited Playwright 1.65.1 default: substitute the same verified Chromium 158.0.8127.0 as W00, refuse server reuse, disallow outside DNS, Vite development loopback 4173, CI=1, three runner processes, retries=0. Execute the existing npm run test:e2e with --reporter=list,json and the isolated config. No production endpoint, changes to the historical specs, image substitutes or altered expectations. Elapsed 344.136 s. Raw report retained privately, SHA-256 31b00b3111d7ee2527668fd24f46b8e6c287f27de9efcdcafc4d5e0dd493e55a.
- Original discovery SHA-256 bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d matches W00; new c4424136274674cc5b6a74c7d16c3ae82ce7b3645dbdb202385f9566cae1f064 includes exactly seven additive entries. Compared each remaining location and title in order. No historical assertion removed. Both alternative languages were inspected on the 390 × 844 dark towel page after reload. The old Arabic path visibly reverted to English; the new one retained Arabic, RTL and the explicit no-send disclosure. No operational submission is asserted.
- The two local-photo tests timed out awaiting unavailable artwork. The homepage failed the broken-image check in EN and AR desktop, five responsive widths and reduced motion. The 21 private references are excluded by policy. Keep licensed replacement and review separate; no degraded test or simulated load.
- The scrollbar file replaces launch options to ensure native scrollbars are visible, overriding the alternate executable. All twelve stopped at missing pinned Chromium shell, before assertions. A launchServer replay against 158 with exactly that flag removed is a separate diagnostic, not part of the first outcome. Keep the pinned 159 gap open.

Rollback: isolate the frontend branch, rebuild 213efdf9, and retain the failing cases and corrected source. No database rollback is involved.

## Separate launch diagnostic

2026-12-13 12:50 UTC. Used Playwright launchServer bound only to loopback, verified the same SHA-pinned Chromium 158.0.8127.0 and actual absence of the hide-scrollbars switch before connecting the test runner. The original guest-scrollbar spec ran with one test worker and zero retries. Compared the 12 IDs, paths, lines and titles with the blocked rows. All 12 matched and **12/12 passed** in 75.673 s. Report digest 9c5a95078225b2315ed216b65d50131af3f6b42cdd310e5a7de19114e229d2a6. Test browser and listener closed. This does not change the first 255/277 verdict or verify 159.

## Typed submission boundary · 2026-12-13 12:55 UTC

[Client 58ab6353](https://github.com/yamanradwan1-rgb/JIWAR/commit/58ab6353a3e47885731f02c9e8a8baf257a96fc9) from Worker 2, reviewed by Prime. The real API client and server intent handler were joined through JSON serialization with an isolated in-memory test store. A frozen two-towel command survived later edits; three simultaneous calls resulted in one send and one stored test request, all three saw unknown on an interrupted reply. Explicit retry returned the original 250 minor units despite a changed offer. Reauthorization after revocation denied the next call. Five malformed receipts (version, amount, currency, quantity, additional field) were not accepted. Independent script SHA-256 56f7c6dfdbd57acc542a75c37e13e0f0b06719d3a004368f7d0d971d8a0ee7ec.

Prime verified clean offline install, 27 contract tests, 34 guard tests, root typecheck, lint and build on the integrated candidate. All 112 output files matched the frontend manifest above and the same 277 test locations were discovered byte-for-byte. No replay of the same 277 cases is asserted: the client is not wired into the legacy demonstration. A real HTTP transport, identity, audited persistence and cross-property operational browser journey are still required. The separate [FE CI run](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49111913765) on f2f213d5 also passed its configured scope.

## G2-W04-ROUTES · independent measurements · 2026-12-13 UTC

Worker 2 verified the 112-file manifests for 1d6ab0d and the 2ee9ebb build, also unchanged by the new client. Chromium 158, private local production artifact interception, 390×844 touch and 1440×900 desktop, three fresh contexts per route, two revisions: 48 runs plus two 320×640 controls. Direct EN navigation then actual Arabic switch. No page errors or horizontal overflow. Script + CSS response body bytes and gzip level 9 estimate, **not** network transfer or field timings:

| Route | Before, B / gzip | After, B / gzip | After FCP medians, touch / desktop (ms) |
|---|---:|---:|---:|
| / | 495652 / 154446 | 496216 / 154649 | 92 / 92 |
| /guest/services | 700464 / 208113 | 701028 / 208309 | 72 / 132 |
| /guest/services/extra-towels | 700464 / 208113 | 701028 / 208309 | 96 / 104 |
| /hotel | 750272 / 222058 | 750836 / 222254 | 100 / 96 |

All 43 reconstructed chunks matched emitted bytes. No server, domain, database or new client modules in the demo. Existing demo stores still load. No new JS or CSS on language switch. Three known photo misses on each of home and services, none on the other two routes. Existing 320-wide English city label breaks mid-word; Arabic on one line. Keep this issue separate from the reload fix. Private result digest 7ec64106cc107f2d863bfd4a03d0ec65febc07072a23c984593e0217b4ef8ecd.
