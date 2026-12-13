# worker-2 — الاختبارات

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد worker-2 عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً تتبع المتطلبات واختبارات الرفض والمكتشف والمنفذ والفشل الأول. وجود الملف لا يعني أن الإيجنت انطلق.

## Current handoff

- 2026-12-13T03:14:03Z • W00-FE • worker-2/qa • in progress. FR-01…28 baseline coverage only (S02, S04, S15, S23). No product acceptance.
- Branch `checkpoint/w00-frontend`, isolated worktree, base `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Prime holds integration and review; manual ownership until handoff, no automated lease.
- Next: Reconcile the 270 outcomes, traces, and isolated repeats. Collect the separate three-engine UI sample against the verified 112-file build.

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
