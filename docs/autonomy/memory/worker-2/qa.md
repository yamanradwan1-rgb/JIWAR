# worker-2 — الاختبارات

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد worker-2 عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً تتبع المتطلبات واختبارات الرفض والمكتشف والمنفذ والفشل الأول. وجود الملف لا يعني أن الإيجنت انطلق.

## Current handoff

- 2026-12-13T03:36:34Z • W00-FE • worker-2/qa • in progress. FR-01…28 baseline coverage only (S02, S04, S15, S23). No product acceptance.
- Branch `checkpoint/w00-frontend`, isolated worktree, base `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Last local WIP: `a783288fde1a849c9f4ea90a1589931502359335`. Prime holds integration and review; manual ownership until handoff, no automated lease.
- Next: Verify the run-02 and run-03 ledgers and traces separately, report remaining blockers to Prime, then run the production-format sample.

## W00-FE-QA-01 • 2026-12-13T03:04:36Z • accepted from Prime

1. Worker 2 / qa; rechecked the clean starting tree and HEAD against the owner brief.
2. W00-FE v1: Measure the untouched Playwright baseline, classify each non-pass, preserve first failure evidence and cross-check browser/viewport coverage. Inspected AGENTS.md, root README, autonomy 00–17, indices, all role templates, S01–23, brand text, package and test/build configs. No previous role handoff.
3. Writes restricted to this role record, assigned companion records, and the W00 frontend evidence report. Only role acceptance recorded. No application, test, data or configuration changes.
4. Use synthetic local fixtures only. Keep raw artifacts outside Git; absent private photos are a baseline dependency, not proof of a regression or license. Preserve test criteria.
5. `git worktree add -b checkpoint/w00-frontend … f3ab5182`, `git status --short --branch`, `git rev-parse HEAD`: clean and matched. Node 24.24.0 / npm 11.21.3, cloud Linux. No tests run yet.
6. No failed attempt in this role. Environment compatibility and counts pending fresh execution.
7. Independent reviewer: Prime. No approval or CI result assumed.
8. No Preview or deployment. Recovery: reconcile this worktree, its diff and private evidence against the base before resuming.
9. Originals and asset checks pending. No server-backed proof inferred from demo flows. Cloud retention across recreation unverified.
10. Finish originals review, inspect test side effects and local browser availability, then run isolated npm ci and the unmodified full suite. Send results to Prime; retain assignment until review.

## W00-FE-QA-02 • 2026-12-13T03:09:27Z • baseline evidence

1. Worker 2 / QA, W00-FE v1, FR-01…28, S02/04/15/23. Prime review pending, same branch and original audited source SHA as above.
2. Inspected package and lock, test config, all spec inventory and write sites; excluded unrelated standalone utilities targeting external URLs.
3. Only this role record changed. Isolated exported Git tree and raw run evidence outside Git. No tracked test or config changes.
4. Use the exact archive to keep legacy docs screenshot writes isolated. Reject unknown servers with CI=1. Select an explicitly identified fallback browser; preserve exact discovery, fixture code, assertions, timeouts and trace policies.
5. Verified 258/258 archive files by Git blob ID after finding two expected role-log differences in a working-tree comparison. npm ci with a private writable cache installed 182 packages. Playwright 1.65.1 test --list: 270 cases in 16 files; launch-only wrapper produced the identical list SHA-256 bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d.
6. Initial npm cache unavailable (ENOENT); isolated cache recovered. System launcher has no binary; standard Playwright Chromium 159 download failed on the initial and bounded permissioned attempts (403/reset). External integrity-checked @sparticuz/chromium 158.0.1 supplies Chromium 158.0.8127.0. Launch and Arabic DOM smoke passed. Alternate browser is not evidence for 159.
7. npm run test:e2e with external launcher, 3 processes, strict loopback-only Vite and list + JSON reporters began at 03:08:05Z. Initial cold locator failures retained in run-01; completion and attribution pending.
8. No Preview. Preserve first-run artifacts privately. Recreate archive at source SHA, recheck blobs and bind only loopback before reproducing.
9. No real-device or non-Chromium proof yet. No changes to owner acceptance criteria.
10. Analyze trace-supported outcomes, recheck non-asset failures separately and hand both ledgers to Prime. Manual claim retained.

## W00-FE-QA-03 • 2026-12-13T03:14:03Z • WIP-1

1. Worker 2 / qa, W00-FE v1, FR-01…28, on `checkpoint/w00-frontend` at `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Prime assigned and reviews.
2. Reconciled the source, mandates and references above with the [frontend inventory](../../evidence/W00-frontend.md).
3. This role record and the assigned frontend inventory are the only deliverables for this step; no source or fixture changes.
4. Recorded the isolated runner, runtime limitations and exact 270-case discovery. Full suite still running. Initial failure traces retained. Firefox 159.0 launched with private writable profile directories; the WebKit 27.2 headless WPE launcher passed the Arabic DOM smoke test despite missing GTK4 for the separate GTK backend.
5. Verified all 30 relative links across the three changed files, checked for private paths and unintended sensitive strings, and ran `git diff --check`. Checked the integrated build manifest in a read-only location via `sha256sum --check --quiet` (112 files).
6. QA run-01 remains open; timing and photo failures require separate classification. Do not infer a green run.
7. Handoff for preliminary review only. No independent approval assumed.
8. WIP-1 is local for Prime to synchronize. No Preview, no database and no deployment; use the unmodified source fingerprint above for recovery.
9. A working browser smoke test does not prove application acceptance, physical device behavior or long-term artifact retention.
10. Reconcile the 270 outcomes, traces, and isolated repeats. Collect the separate three-engine UI sample against the verified 112-file build. Keep the task assigned until final review.

## W00-FE-QA-04 • 2026-12-13T03:19:07Z • resume and review

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend`; resumed at clean WIP-1 above. Base unchanged. Prime retained responsibility for review.
2. Re-read AGENTS.md, decisions, status, handoff, role records, roadmap, requirements, verification, safety and relevant study cards. Rechecked full-suite activity and failure artifacts. Distinguish explicit missing image assertions from unrelated timeouts.
3. Only assigned role notes at this step. The WIP report and tracked application, config and test sources remain unchanged.
4. W00-FE remains the sole reservation. Prime permits private read-only study research while tests run; this does not open W01 or authorize any hosting.
5. `git status --short --branch`, `git rev-parse HEAD` and a relative link check passed. Correction to entry 03: WIP-1 has **32**, not 30, relative link occurrences: 24 in the report and 4 in each role record. All resolve.
6. The original 270-case run remains active. No new run, final totals or first-run reclassification yet.
7. Prime independently checked the route inventory, fallback browser hash and discovery digest and flagged the count above. This is preliminary review only.
8. No shared Preview, publication or mutable server data. Recover at WIP-1; retain first-run evidence privately.
9. Remote synchronization is Prime's responsibility. No assumptions about CI, durable storage, licensing, device validation or operational behavior.
10. Wait for the original suite to finish, reconcile every result and retain all first-run failures before an isolated repeat. Return the result to Prime; keep this reservation until review.

## W00-FE-QA-05 • 2026-12-13T03:31:50Z • characterization in progress

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend`, after WIP-1, same audited base.
2. Rechecked the 16-spec inventory including test.use and the five standalone utilities. Confirmed both archived comparator inputs and Edge are unavailable. The reference recorder is out of scope.
3. Updated [the report](../../evidence/W00-frontend.md) and both role records, still uncommitted. Research notes for future study assignments remain private and non-authoritative.
4. Each repeat gets a separate clean export from the same SHA. The scrollbar spec replaces launchOptions rather than merging them. Preserve its removal of --hide-scrollbars using one explicit loopback launchServer with the documented 158 executable, not a false 159 installation.
5. `npm ci --offline --no-audit --no-fund` in two new disposable exports installed 182 packages each. Both matched 258/258 source blob IDs and the previous 270-case list digest. JSON discovery supplied 270 unique name/ID pairs. Loopback browser smoke verified Chromium 158.0.8127.0 without the hide-scrollbars flag.
6. As of 03:31:15Z, 235 runner results: 203 passed; of 32 non-passes, 9 image/decode assertions had matching preview WebP requests returning HTML, 11 had timeout signals and 12 never reached test bodies due to the missing pinned browser. Provisional only.
7. Prime reserved the separate link census and reported unchanged build and discovery hashes on the combined docs tree. This is neither suite acceptance nor an independent review of the final report.
8. No shared Preview or operational data. Recover at WIP-1, verify the original run has finished before another launch on the same port.
9. Shared host load varies. Do not merge or discard first-run failures after a repeat; no real-device, historical or cloud CI acceptance.
10. Finish run-01; compare IDs and names, then recheck all executed failures in run-02 and the launch-blocked group in run-03 with one process each. Prime reviews. Keep assignment until handoff.

## W00-FE-QA-06 • 2026-12-13T03:36:34Z • WIP-2

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend`. WIP-1 anchor above; original application SHA unchanged.
2. Reconciled all 16 specs and 270 unique names, IDs and line numbers with the original discovery, including direct reads of the three photo failure locations and the scrollbar launch override.
3. Updated [the report](../../evidence/W00-frontend.md) and role records only. The original exported application still matches 258/258 source blobs.
4. Separate runner dispositions from failure causes. The reduced-motion case fails on the initial showcase image assertion, so is a photo failure, not proof that reduced motion is broken.
5. Run-01, command in report, 03:08:05–03:35:50Z, 1,661.7 s runner duration, exit 1. **270 attempted, 237 passed, 33 unexpected, 0 skipped, 0 retried.** Of these 258 entered test bodies, with 21 failures; 12 blocked at launch.
6. Inspected all 33 original failure traces. Ten image/decode failures matched HTML responses for absent private media; six test and five assertion deadlines are separate. Preserved 21 runner screenshots and 377 legacy PNGs privately. Raw report SHA-256 `71483937e3dd69c649cbe1fc501a5d63ba22c6b981e645847740b8cf667a38e1`.
7. Sent classification and evidence references for Prime's verification. No new regression inferred and no independent sign-off yet.
8. WIP-2 is for Prime to synchronize. No changes to Preview, deployment or product. Recover from the original SHA with separate clean exports and verify IDs before comparing.
9. Run-02 started at 03:36:04Z with one process; run-03 and supplemental coverage pending. Do not add a repeat to the discovery denominator or represent the original as passing.
10. Verify the run-02 and run-03 ledgers and traces separately, report remaining blockers to Prime, then run the production-format sample. Keep manual reservation until handoff.
