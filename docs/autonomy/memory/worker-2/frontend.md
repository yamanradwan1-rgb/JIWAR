# worker-2 — تجربة المستخدم

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد worker-2 عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً المسارات والحالات واللغات والأجهزة وأدلة المقارنة البصرية. وجود الملف لا يعني أن الإيجنت انطلق.

## Current handoff

- 2026-12-13T03:14:03Z • W00-FE • worker-2/frontend • in progress. FR-01…28 baseline coverage only (S02, S03, S08, S10, S14, S15, S19). No product acceptance.
- Branch `checkpoint/w00-frontend`, isolated worktree, base `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Prime holds integration and review; manual ownership until handoff, no automated lease.
- Next: Verify actual visuals, accessibility and the towel/locale behavior on the canonical production-format build.

## W00-FE-FRONTEND-01 • 2026-12-13T03:04:36Z • accepted from Prime

1. Worker 2 / frontend; rechecked the clean starting tree and HEAD against the owner brief.
2. W00-FE v1: Inventory screens, source of truth, gaps, brand, assets, responsive behavior and RTL/LTR + light/dark rendering for all five experiences. Inspected AGENTS.md, root README, autonomy 00–17, indices, all role templates, S01–23, brand text, package and test/build configs. No previous role handoff.
3. Writes restricted to this role record, assigned companion records, and the W00 frontend evidence report. Only role acceptance recorded. No application, test, data or configuration changes.
4. Use synthetic local fixtures only. Keep raw artifacts outside Git; absent private photos are a baseline dependency, not proof of a regression or license. Preserve test criteria.
5. `git worktree add -b checkpoint/w00-frontend … f3ab5182`, `git status --short --branch`, `git rev-parse HEAD`: clean and matched. Node 24.24.0 / npm 11.21.3, cloud Linux. No tests run yet.
6. No failed attempt in this role. Environment compatibility and counts pending fresh execution.
7. Independent reviewer: Prime. No approval or CI result assumed.
8. No Preview or deployment. Recovery: reconcile this worktree, its diff and private evidence against the base before resuming.
9. Originals and asset checks pending. No server-backed proof inferred from demo flows. Cloud retention across recreation unverified.
10. Read both original PRDs, visual references and image-use constraints; trace route ownership before browser comparisons. Send results to Prime; retain assignment until review.

## W00-FE-FRONTEND-02 • 2026-12-13T03:09:27Z • baseline evidence

1. Worker 2 / frontend, W00-FE v1, FR-01…28, S02/03/08/10/14/15/19. Prime review pending. Same branch and exact audited base as above.
2. Read both PRD DOCX originals (22 sections, 10 tables and all 28 IDs per language), rendered the 14-page source guide, reviewed docs/ui and the three archived image references; inspected router, providers, feature indices, services, commerce, cashier, merchant, brand SVGs/tokens, manifest and related tests.
3. Only this role record changed. Extraction and comparisons retained privately, no imported photos.
4. Count explicit nested routes including index/aliases but not catch-alls. Preserve demo semantics; add separate operational contracts, especially for actual requests and partner-disabled core.
5. OOXML extraction via zipfile and ElementTree; pdftotext and pdftoppm; route inventory and manifest comparison via Node. Guest 31, hotel 20, restaurant incl. cashier 14, merchant 12. All 33 artwork hashes and original guide hash matched.
6. Hash match does not resolve current SVG size/colour differences from the historic brand spec. All 21 private presentation variants absent; approved manifest empty. This is a known baseline dependency, not a new regression.
7. Prime to review brand divergence and W00 report; browser results pending in QA record.
8. No Preview; recovery unchanged, no runtime source edits.
9. No licensed hotel originals or new rights established. Fixture status/quantities do not prove persistence or correct cross-session state.
10. Use the browser results for an independent layout/interaction matrix; retain ownership through handoff to Prime.

## W00-FE-FRONTEND-03 • 2026-12-13T03:14:03Z • WIP-1

1. Worker 2 / frontend, W00-FE v1, FR-01…28, on `checkpoint/w00-frontend` at `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Prime assigned and reviews.
2. Reconciled the source, mandates and references above with the [frontend inventory](../../evidence/W00-frontend.md).
3. This role record and the assigned frontend inventory are the only deliverables for this step; no source or fixture changes.
4. Recorded 77 non-wildcard nested routes, fixture boundaries, product gaps, brand/asset deviations and an original-or-licensed fallback plan. No product change.
5. Verified all 30 relative links across the three changed files, checked for private paths and unintended sensitive strings, and ran `git diff --check`. Checked the integrated build manifest in a read-only location via `sha256sum --check --quiet` (112 files).
6. QA run-01 remains open; timing and photo failures require separate classification. Do not infer a green run.
7. Handoff for preliminary review only. No independent approval assumed.
8. WIP-1 is local for Prime to synchronize. No Preview, no database and no deployment; use the unmodified source fingerprint above for recovery.
9. A working browser smoke test does not prove application acceptance, physical device behavior or long-term artifact retention.
10. Verify actual visuals, accessibility and the towel/locale behavior on the canonical production-format build. Keep the task assigned until final review.
