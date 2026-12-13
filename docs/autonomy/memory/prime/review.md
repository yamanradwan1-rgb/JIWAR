# prime — المراجعة المستقلة

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد prime عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً هوية المؤلف وفرق الكود وحالات مضادة وملاحظات مصنفة وقرار إعادة التحقق. وجود الملف لا يعني أن الإيجنت انطلق.

## ملخص الاستئناف الحالي

- 2026-12-13T03:55:15Z · Targeted rechecks reproduced; original remains red · Prime / review · W00-I-R4, FR-01–28 / S02 (inventory v1).
- checkpoint/w00-integrated · Clean 4638d97; W00-FE-WIP3 canonical a1c7670 reviewed separately.
- Next: Retain original failures. Reconcile supplemental browser matrix and the test-boundary review.

## W00-I-review-01 · 2026-12-13T03:12:33Z · Accepted

1. Took over from Prime W00-P and reconciled git status, worktree list, actual tips, active handoff and current owner decisions.
2. Read AGENTS, status, PRDs and FR criteria, W00, S02, safety and verification. Require unchanged product baseline and first-failure reporting.
3. This role log only at intake; ownership per [queue](../../evidence/W00-backlog.md). No schema, runtime, deployment or real data.
4. Keep the two worker tips separate until evidence and scope checks pass. No self-approval of Prime work.
5. git switch -c checkpoint/w00-integrated yielded clean bbdac61. Original source and 258 hashes already restored. Worker runs not yet accepted.
6. No new test outcomes in this role. Native push credentials unavailable; connector attribution under review. Keep branch publication pending.
7. Independent review: Worker 1 on W00-P; Prime on W00-BE/FE; Worker 2 on integration.
8. No preview. Restore verified W00-P bundle separately and reconcile actual newer commits; no reset.
9. Separate public-safe evidence from private runtime logs. Hold release and any unsupported criteria.
10. Next: audit Worker 1 domain evidence, then Worker 2 browser results against actual baseline. Confirm exact tree and rerun the relevant checks before handoff.

## W00-I-R1-review · 2026-12-13T03:17:29Z · Audit accepted; browser execution open

1. Reviewed Worker 1 backend and Worker 2 UI inventory against PRD 1.0, FR-01–28, S02, and original f3ab518. Prime is not accepting its own baseline.
2. Inspected commerce/store, pricing, presentation routes, legal asset credits and the existing towel journey. Re-read test and handoff rules before executing a separate check.
3. Wrote this role record only. No product, fixture, acceptance test or dependency changed in the project.
4. Accept the backend inventory, not the product criteria. Accept only the frontend route/asset inventory for now; the controlled run must finish.
5. Exported 07d9220 with git archive; npm ci --offline --no-audit --no-fund and eslint --no-ignore on the diagnostic passed. Running node docs/autonomy/evidence/W00-backend-probes.mjs independently returned exit 1 with 15 PASS, 6 FAIL and 3 OPEN_POLICY; byte-identical ac0f5ca6efdf1ae10d8e1798d2232ccaa10f0a6aa92620f721af2fe29a7e98b0.
6. In the disposable export only, appended a comment to pricing.ts. The guard correctly exited 2 and identified a changed input; restored the original and compared bytes. No weakened criteria.
7. W00-FE interim review: non-wildcard route declarations independently counted 31 + 20 + 14 + 12. Chromium 158 executable and both 270-case discovery hashes matched the report. Launch override changed paths and executable only.
8. No preview, no deploy, no durable application writes. Recovery: recreate the export at the exact reviewed SHA, not a newer head.
9. Open: six business gaps, three policy questions, browser timing, 21 private photo derivatives and device coverage. No field or performance claims.
10. Keep W00-I reservation. Next compare Worker 2 final JSON with all discovered IDs, confirm classifications and preserve first failures before reviewer handoff.

## W00-I-R2-review · 2026-12-13T03:26:23Z · Storage audit verified; client proof blocked

1. Resumed the W00 audit against the original acceptance rules and Worker 1 operational record. Reconciled the diagnostics with the final submitted report.
2. Storage smoke only. Reject the claim if signed provenance, marker recovery, rollback, original value restoration, listener isolation or clean shutdown are missing.
3. Read the two W00-TOOLS additions and separately extracted official packages into a fresh private workspace. No changes to source, local service policy, schemas or business records.
4. Do not retry the blocked Unix socket or substitute a new network listener. Separate the permissible offline engine exercise from actual client and transaction-isolation coverage.
5. sqv verified three and two signatures. Both authenticated indexes matched expected hashes, byte counts and three amd64 package payloads. dpkg-deb -x, then a reviewed PostgreSQL 17.12 single-user script with both listener settings empty.
6. Independent isolated run: 19/19 in 6.936s over three clean opens, no sockets or user tables. SHA-256 0a2cd615326e5cbbc03e900a7ee7863e57b90c68c016b31967dfade3fb63de31 also matches both author runs.
7. Accepted the availability report and preserved two earlier service start failures, not a PostgreSQL client, workload or resilience gate. Git diff contains only the operations role record and sanitized evidence.
8. No preview. Restore from the archived source and newly authenticated packages, never by attaching to retained service state.
9. Independent PostgreSQL clients, session checkout, privilege separation, contention and crash recovery still need a permitted test service. Do not treat standalone mode as equivalent.
10. Return to Worker 2 browser evidence while retaining W00-I. Verify the 270-case inventory and distinguish first outcomes from all supplemental attempts.

## W00-I-R3-review · 2026-12-13T03:39:49Z · First browser inventory verified, not a passing suite

1. Resumed W00-I review after the source inventory. Read actual test definitions, previous evidence, the browser launcher and raw results for f3ab518, not just the author summary.
2. Verify 270 test identities, one outcome per case, original artifacts and causes. No author judgment accepted in place of trace and screenshot checks.
3. Read Worker 2 W00-FE-WIP2, private JSON and 33 trace archives. Reconciliation code and screenshots remain private. No modifications to tests, timeouts, media or project settings.
4. Group launch blocks separately from failures after entering the test body. Preserve single-process repeats as diagnostics, not retroactive baseline passes.
5. Independent tuple check of case ID, source path, line, column and title against the original discovery. Exactly 270 attempts, 237 passed, 29 failed and 4 timedOut overall, no skips/retries. Preserved 33 traces, 21 failure screenshots and 377 legacy PNG files.
6. Of 33 unexpected outcomes, 12 did not launch, 10 failed image requirements, 11 timed out or exceeded assertion deadlines. Initial private classifier missed the 390px mobile pool candidate; checked the actual srcSet, source line 34 and trace, then included both variants. All dispositions match the author.
7. Raw report 71483937e3dd69c649cbe1fc501a5d63ba22c6b981e645847740b8cf667a38e1. Reviewed the 320px showcase and Arabic menu, 390px Arabic cashier and English towel confirmation, and Arabic dark hotel request view. Confirmed missing hero, split English word, sample-only success and wrapped property name.
8. Keep the original media requirement red. Test artifacts do not belong in public Git. No preview or deploy. Recreate the source from f3ab518 and use an independent build/output directory for any diagnostic.
9. The historical photo references returned status 200 with an HTML payload, not WebP. A passing empty manifest check supplies no evidence of photo rights. A fixed bar in a full-page screenshot does not establish a live obstruction.
10. Retain W00-I. Compare any repeated non-photo failures against the exact build with a separate single worker, then verify the static surface and browser matrix.

## W00-I-R4-review · 2026-12-13T03:55:15Z · Targeted rechecks reproduced; original remains red

1. Resumed W00-I after 1f6c52f. Re-read AGENTS, current project decisions, activity, role handoffs and first evidence. Checked all three worktree heads and role owners.
2. Match the original IDs, input sources and runner settings. No changing thresholds or suppressing first-run failures. Worker 2 owns W00-FE; Prime reviews.
3. No tracked source, runner or test edits. Used an external controller, fresh loopback port for surface cases and private evidence. Reviewed reporting changes at a1c7670.
4. Keep tests blocked before launch separate from assertion failures. Use a static build comparison only for the single remaining non-photo timeout.
5. Reconciled 270 distinct cases with discovery. Targeted repeats executed original 21 (10 passed, 10 photo failures, one timing failure) and remaining 12 (12 passed on alternate Chromium). My independent single-case built-output repeat passed in 25,535 ms against 30,000 ms.
6. The same brand case previously exceeded the whole-test limit and then failed waiting for a heading. Passing in a different server configuration is not evidence of a single cause. Original image failures did not improve.
7. Compared same identity 2be5f82513aeb59a5477-2fa8a3e75df754a81bd8 in all three reports. Static report fingerprint 3d1e58c360aa7380ebce81b941f0863742e19c654dbe38b64f54bf0adfd71ea6.
8. Compiled input matched all 112 entries. Restore f3ab518 for any clean rerun, do not overwrite historical evidence. No preview or release.
9. Pinned Chromium 159 still unavailable. This is not a pass on a supported device, a browser-stability claim or a new aggregate regression score.
10. Keep W00-I assigned. Verify the surface report independently, then request review of the W00 evidence after remaining scope checks.
