# prime — التكامل والدمج

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد prime عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً بصمة الأساس والناتج وفروق العقود وحالة الترحيل والدمج. وجود الملف لا يعني أن الإيجنت انطلق.

## ملخص الاستئناف الحالي

- 2026-12-13T06:58:05Z · Supervised rehearsal checked · Prime / integration · W02-I6, W02 / NFR-09, S01–S02 (acceptance v1).
- checkpoint/w02-supervisor · Recovery correction 453a62a9783197fa552029be99edd75e8bd162f3 and independent review f97c77ae4e06c29cae00a20f7ed0cfa9b03f172b verified. Decision limited to the pinned local test harness.
- Next: Publish and fetch the scoped result, then prepare a local build rehearsal. Do not merge branches.

## W00-I-integration-01 · 2026-12-13T03:12:33Z · Accepted

1. Took over from Prime W00-P and reconciled git status, worktree list, actual tips, active handoff and current owner decisions.
2. Read AGENTS, status, PRDs and FR criteria, W00, S02, safety and verification. Require unchanged product baseline and first-failure reporting.
3. This role log only at intake; ownership per [queue](../../evidence/W00-backlog.md). No schema, runtime, deployment or real data.
4. Keep the two worker tips separate until evidence and scope checks pass. No self-approval of Prime work.
5. git switch -c checkpoint/w00-integrated yielded clean bbdac61. Original source and 258 hashes already restored. Worker runs not yet accepted.
6. No new test outcomes in this role. Native push credentials unavailable; connector attribution under review. Keep branch publication pending.
7. Independent review: Worker 1 on W00-P; Prime on W00-BE/FE; Worker 2 on integration.
8. No preview. Restore verified W00-P bundle separately and reconcile actual newer commits; no reset.
9. Separate public-safe evidence from private runtime logs. Hold release and any unsupported criteria.
10. Next: reconcile verified W00 author tips on a checkpoint branch, without changing main or integration. Confirm exact tree and rerun the relevant checks before handoff.

## W00-I-M1-integration · 2026-12-13T03:20:14Z · Interim merge; not wave closure

1. Accepted the W00-P handoff and independently inspected W00-BE, W00-P-R1 and the W00-FE interim checkpoint. Read AGENTS, latest status, acceptance and safety records.
2. FR-01…28 inventory v1, no production acceptance. A clean merge must preserve the original product tree, test files, dependency lock, protected inputs and all worker content.
3. Changes limited to assigned docs/autonomy records, S02 and the baseline-only diagnostic under evidence. Content is not a product change.
4. The remote canonical Prime commit and local snapshot have the same tree. Record both parent identities so a later reviewer can reproduce the result.
5. git merge-tree on each author tip showed no conflict. git merge --no-ff --no-commit of the backend and frontend checkpoint refs combined seven non-overlapping files. git diff --check passed; no source, fixture, asset or package differences.
6. Independent diagnostic reproduction retained six actual product gaps. The release decision remains NOT READY even if the inventory is accepted.
7. Worker 1 approved the baseline audit only. Worker 2 will review consolidated evidence separately; this interim merge is not self-approved.
8. Preserve the author references, canonical GitHub commits and private bundle. No runtime schema or preview to revert.
9. The active browser run is not yet an accepted suite. UI inventory acceptance excludes all pending execution claims.
10. Next: verify each checkpoint tree and role handoff; coordinate remaining evidence on the isolated integration checkpoint only.

## W00-I-M2-integration · 2026-12-13T03:26:23Z · Storage evidence integrated, browser run pending

1. Review resolved the tool audit at 6a3f02a. No additional Worker 1 reservation until baseline clearance.
2. W00-I only: reconcile the new role-index link, storage inventory, status and matching task evidence.
3. Selected Worker 1's two reviewed files, the role index, Prime logs and status. No product implementation or test expectation changes.
4. Use the published parent with the verified tree, retaining the original private working snapshot as an independent recovery point.
5. git merge-tree --write-tree and git merge --no-ff --no-commit 06b403e completed without a conflict, adding the expected two files only. Initial whitespace check passed.
6. No earlier service failure was reclassified as a working client path. The real browser run remains active; do not count launch errors as executed cases.
7. Prime independently repeated the storage audit. Worker 2 is reserved for final independent integration review after its own file handoff.
8. Restore the previous integrated checkpoint by its canonical SHA in a fresh isolated checkout. No migration, rollback of customer data or preview operation.
9. This is an interim evidence merge. W00 cannot close before the final browser evidence and independent reconciliation.
10. Complete public-scope, source-equality and build-manifest verification before recording a new checkpoint.

## W00-I-M2V-integration · 2026-12-13T03:30:08Z · Verified interim evidence and clean rebuild

1. Resumed verified W00-I-M2 input after reading the current task boundaries. The only post-test delta authorized for this checkpoint is this record.
2. Require unchanged 258-file baseline outside designated documentation and no change to the first-run 270-case discovery; compare the actual build outputs.
3. Kept all generated npm files and browser outputs in a disposable clean Git export. Only seven reviewed paths differ from the previous working snapshot.
4. Working-tree hooks and caches are not proof of reproducibility. Built from the staged Git tree with the preserved lock, not a shared node_modules directory.
5. npm ci --offline --no-audit --no-fund added 182 packages. npm run typecheck, lint and build passed, with 112/112 baseline file hashes matched. npm run test:e2e -- --list found 270 cases in 16 files.
6. Whole log hashes differed only because one npm warning went to stderr. The full raw Playwright listing hashes to bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d in all three comparisons.
7. ESLint --no-ignore passed on the diagnostic; the independent node run returned the intended red status 1 and ac0f5ca6efdf1ae10d8e1798d2232ccaa10f0a6aa92620f721af2fe29a7e98b0. Worker 2 integration review is still pending.
8. Recovery is the previous verified tree and private baseline bundle. No preview or application state changes.
9. This rebuild overlapped the initial browser run from 03:26:35–03:29:55 UTC. Do not infer timing causes or rewrite first failures. Serialize any supplemental route crawl after targeted repeats.
10. Next: publish only the reviewed documents with an exact parent and tree comparison. Retain W00-I; classify the five standalone scripts separately from test discovery.

## W00-I-M3-integration · 2026-12-13T03:40:45Z · First-run report integrated, supplemental review open

1. W00-I, reread the current baseline, acceptance and review handoffs. Reconciled both new canonical heads against the first combined tree.
2. Prime owns the shared baseline/status and S02 only, plus its own logs and static dependency audit. No post-baseline product work yet.
3. Integrated Worker 1’s independent source review, Worker 2’s first-run audit, and the matching role memories without touching either author’s files.
4. Preserve the failed historical suite. Reserved S24 to separate its explicit no-write fixture contract from a real stored-receipt contract in future migration work.
5. git merge-tree on both tips followed by git merge --no-ff --no-commit succeeded. Source changes relative to f3ab518: none. Reconciled 270 unique test identities and dispositions; verified all 33 traces and five representative mobile screenshots.
6. First-run 237 pass, 10 photo assertion failures, 11 other timeouts, 12 environment blocks. No skipped or auto-retried tests. Supplemental results have their own denominator.
7. Independent review 754be5e, canonical f7d4675, matched 506 expanded references. A ninth glob target was detected, original analyzer rejected drift, and the separate reviewer distinguished type-only and runtime cycle controls.
8. Canonical 1ceb91c is the previous checkpoint. Test inputs, production-format output, formal configuration and lockfile are unchanged. No preview or schema.
9. No proof of device behavior, live availability, authenticated workflows, multi-client PostgreSQL or release readiness. The empty media manifest does not establish a license.
10. Next: finish the independent production-format check of remaining timing cases, inspect the standalone surface census and obtain the integrated review.

## W00-I-D4-integration · 2026-12-13T03:56:37Z · Linked supplemental report; no new merge

1. Re-read current W00-I obligations, gate S02 and application inputs. Prime reviews the measurements; Worker 2 will review this report, not their own implementation.
2. Preserve each original outcome and hash, ensure the two repeat sets are disjoint and compiled comparison unchanged, and distinguish storage flags from actual writes.
3. Only shared status, queue, W00-reconciliation, S02 and the four active Prime records. No branch merge, application, publication change or schema migration.
4. Keep integrated first-run history as it stands. Later independent studies point to their exact public commits rather than mutating another lane’s evidence.
5. Independent report checks verified 270 original identities, same 21 and remaining 12 distinct diagnostic identities. Surface record checks reproduced 229 flags from 231 visits and rejected three invalid copies.
6. Original full suite and supplementary audit remain red. A compiled single-case pass does not erase the earlier two failures or prove the development-server cause.
7. Static SHA and evidence inputs linked from W00-reconciliation. Hash-check the six raw outputs plus helper source, lock and 112 build outputs again before handoff.
8. Keep 1f6c52f as the preceding canonical checkpoint. Create a private local recovery bundle and require matching canonical tree and remote SHA. No reset of newer work.
9. Remaining browser visuals, test scope and independent W00 review are external to this report. No final branch integration, protected CI or preview proof.
10. Review both remaining specialist reports against raw outputs and absent browser capabilities. No formal W01 admission yet.

## W00-I-D5-integration · 2026-12-13T04:14:07Z · Inventory evidence reconciled; no additional branch merge

1. Reconciled W00-FE-04, W00-QA-01 and the two independent reviewer tips. Compared every implementation input with f3ab518. Linked final report versions instead of presenting the earlier in-tree copy as current.
2. Gate W00 is recoverable source, asset and secret inventory, original tests and documented limits. It is not green regression, operational acceptance, infrastructure readiness or the release candidate.
3. Updated shared status, S02, queue, supplement and Prime handoffs. No changes to product, test corpus, configuration, lock, data or either worker’s records.
4. Accept S02 for a reproducible documentation and planning baseline. Keep the absent licensed-product inputs and extended helper diagnostics visible. Preserve the original media assertions.
5. The provisional closure scope contained 269 files; 246 of 258 originals remained byte-identical. All 12 edited originals and 11 additional files under docs/autonomy. Validated 185 relative links and 12 pinned references to six distinct targets.
6. Independent checks did not turn the original suite green. Preserve the first outcome, recovery boundaries, store diagnostic failures and non-resolved policy decisions.
7. Re-derived all 424 tuples and rejected 12 reviewer controls. The supplemental crawl recheck rejected all three counterexamples. Rechecked the supplement fingerprint, original hashes and screened publication scope.
8. No merge or movement of main or integration. Use the previous Prime canonical c4f1219 plus the linked lane evidence to recover if this report needs correction.
9. Nothing here enables unlicensed assets, real identities, customer domains, operating workflows or live money. No private preview has been created.
10. Run the same scope checks on the final tree and begin the next planning wave from the explicitly recorded verified tips.

## W02-I-integration · 2026-12-13T06:13:24Z · Reconciliation intake, not a branch merge

1. Read AGENTS, latest owner restrictions, decisions, status, role records, S01, roadmap, NFR-09 and verification and handoff rules. Main and integration remain at the initial baseline.
2. Prior W00 handoff was inventory only; W01 covered planning, not product. W02 requires a bounded local recovery decision, not a claim of cloud continuity.
3. Active documents only: 14-status, plans/S01, evidence/W02-result, Prime transition and integration records. No product, deployment, worker or acceptance test edits.
4. No Git merge. Use direct comparisons between frozen local objects and GitHub canonical trees, then separately export each subject or probe. Other branches remain independent.
5. Manual handoff after the W02-H pilot, with its operator lock closed. Only this role edits the result. Worker 1 and Worker 2 evaluate independent components.
6. Retain prior refusals and timing misses. A new immutable input must not inherit the earlier result.
7. Check counts, event ordering, first failure, fresh storage and recovery runs, role ownership and untested dimensions before deciding readiness.
8. Restore by making a separate verified export of the H-01, S-08 and R-03 roles. Do not copy an old ledger over live work.
9. Do not imply protected CI, external hosted preview, a working hotel transaction or release suitability. The original browser result is still red.
10. Proceed to independent validation and summarize verified scope and remaining gates.

## W02-I2-integration · 2026-12-13T06:23:30Z · Independent gate results, recovery review open

1. Checked H-01 and O-01 against P-06. Supervised operator handoff only. No Git merge; candidate consists of separate exports of identical tooling.
2. Worker 2 S-R2 public e6927a244e7ec95e7155baa01470767a0f28ae17, Worker 1 P-R2 public a0c0735ac6179ce2031dd3dd4048652ab65fcfa6. Re-read exact canonical objects after publication.
3. S-08 on P-06: 40 of 40 for reviewer and 40 of 40 for Prime. Retained 39 of 40 on the previous suite. A missed overlap is not accepted or silently retried.
4. Two separate trace audits compared 62 history reads each with their stored event sequence and 120 contention writes with restored data. Two changed links in the deliberate damage case explained, not normalized away.
5. P-R2: 39 author, 7 order, 26 independent. Seven indexes rebound 2672 files. An initial private audit stopped at a directory alias; verified the specific synthetic link target and excluded the link itself, without following it.
6. Read back W2 candidate-04 summary 451018504e006b4210be152a738eda71e33062f0166880fd5b640dc41764cfc2 and 1437 paired calls. Confirmed 70 repeated identical receipts and 41 content-bound proofs. Review pending.
7. Raw comparison with the prior policy reported a difference, retained. Checked 67 case 09 status projections: only the final eight next-action texts differed across policies. Both current-policy runs match in all ten compared fields.
8. The third interrupted confirmation leaves QUARANTINED, no ready task or live lease and 22 events. The new text requests manual reconciliation rather than another attempt.
9. Restoration: re-read independent canonical and local trees before archiving. Never reuse a prior pass or move the live register back in time.
10. Keep the desk and private evidence separate. Review only a public-safe, bounded decision after the recovery probe handoffs.

## W02-I3-integration · 2026-12-13T06:30:33Z · Return checkpoint before correction

1. Read the role and reviewer materials and the exact branch heads; original integration and main remain unchanged. This is a public-safe report only.
2. Selected 14-status, S01, W02-result and the three Prime transition logs. A first insertion guard stopped at repeated W01 headings; a full timestamp identified the correct boundary and all prior dated entries remain.
3. Read completed synthetic SQLite copies without writes. In each of three runs: 35 databases, 356 events, 101 references including four intentional damage fixtures. Event-chain integrity, tip and all observed history prefixes matched.
4. Checked 623 status heads, 357 history views, 214 unique writes with request receipts, 70 replays, 23 approvals, one reviewer rejection, four confirmations and four confirmation interruptions in each run.
5. The observed behavior is not the same as test sensitivity. The reviewer reproduced false passes on changed approval counts, wrong refusal types, race causes and confirm / interrupted proof binding.
6. Checked 130 operation and denial-reason pairs per run against explicit case multisets. A STORAGE substitution in each slot failed this separate check. No claim about ordering within a multiset.
7. The probe author must capture the actual winning request rather than pin a race slot. Distinct prior outcomes in the strict comparator remain red and documented.
8. No changes to supervisor, desk, application or baseline tests. Check all verified GitHub object links, content scope, acceptance-v1 integrity and exact committed tree before publication.
9. Rollback is a separate export from H-01 and the corresponding worker checkpoints, never a destructive reset. Do not recover an operator lease from a public record.
10. Keep the gate open. Reconstruct the corrected source from the reviewed worker checkpoint, rerun the entire suite and compare both traces and stored results before a new disposition.

## W02-I4-integration · 2026-12-13T06:37:31Z · Preserved RETURN and began first correction recheck

1. Re-fetched both canonical releases. Scope limited to reports and role evidence. The archived review blob and 791 items in each of three indexes match; no product files changed.
2. Validated all 63 local release receipts across ten fetched branches. Rebuilt seven references (three source pairs plus main) in a private empty repository without remotes, recovered 1048 objects and compared all trees. Strict Git checks passed.
3. Worker 1 replayed the recovery section independently. Clarified outer timing, incorrect reviewer in event history, premature ACTIVE response and inactive token for C. Earlier report remains linked.
4. Worker 2 froze three files at tree 02b43cf168d461aa629f90fc3712187e72c7bea8. Rechecked the changed scope, public scanner and Git blob IDs; no runtime changes.
5. The candidate list 8eb1d7707d5ce0db22dc0fe2235b6279cd6898dfa363a0b2f24e91c3d865beb3 matched the independent export. Started a fresh 31-case run against the same P-06 at 06:33:48 UTC.
6. The original reviewer panel now rejects all 38 alterations. A new independent 20-case panel reports nine false passes around availability, expiration and conflicting ownership; no corresponding live grant observed.
7. Added a read-only, independent eligibility comparison for old status traces. First diagnostic rejected an unrelated reconstruction trace row with no end index; preserved that version and limited this audit to complete direct CLI status calls.
8. Per run: 1522 task views, 131 final-head observations, 519 ACTIVE, four SEALED, 92 HOLD and eight QUARANTINED snapshots. For the quarantine case the separate audit rejects 44 ready, 44 expiry and 44 manual clock substitutions.
9. Never treat that supplemental audit as proof the original command itself rejects an invalid response. Worker 2 will fix the observed false accepts separately from the immutable first run. Worker 1 reviews, not authors.
10. Rebuild application bytes from the independently restored bundle without external actions or app edits. Retain the first incorrect and incomplete candidates; no branch update outside scoped checkpoints.

## W02-I5-integration · 2026-12-13T06:47:14Z · Second negative gate preserved

1. Reconstructed the 258 source files from a separately verified seven-ref bundle. Every regular file matched the Git blob, total 8114118 bytes; the original app tree did not change.
2. Private offline npm install added 182 dependencies, followed by typecheck, lint, build and list-only discovery. The ESLint warning remains. Output matched 112 files totalling 4562825 bytes and 270 tests in 16 files. Elapsed 143.503 s. No e2e pass inferred.
3. Compared all three R-05 runs: 31 recorded cases, 1447 direct CLI calls, 362 history views and 628 successful status replies each. Ten new reads, no new mutation. Prime timing 438.607 s and 16812 KiB peak child memory.
4. Rebound 791 private output files in each review set, verified the published author and reviewer scopes and the three frozen blobs. Prime summary 3185143a5834bcf5fad1592181882dbe1751c293d9f3fd11cdded2ac46bfea01.
5. The command rejected all earlier alterations but failed nine of twenty new authority cases. Preserve the first independent RETURN on R-05 and the successful unmodified run separately.
6. A second private status reader rejected all 184 projected errors per run, including stale transfers and overlapping paths. This separate check does not turn the instrumented candidate into a passing one.
7. Worker 1 and Worker 2 released R-R2 and R-05 respectively before their next reservations. W02-R-R3 covers independent review; W02-R-06 covers only one assertion file, QA archive, QA record and recovery report.
8. Prime is checking the private revision 4d3a27ab1778d759faa3da49fde0ceec01bebcb63bd8028baa178ff4b5767217. All three input blobs matched worktree candidate 32d0eefc6ee3e99c1fb87b1089da7bc5d226718e. No outcome yet.
9. Source-only restoration starts from I-01 plus R-R2 and R-05. A stale private receipt cannot serve as operator authority. No repository rules, hosted preview, app, customer data or production changes.
10. Keep S01 open and baseline browser findings red. This manual report advances no protected branch or automated deployment.

## W02-I6-integration · 2026-12-13T06:58:05Z · Supervised rehearsal checked

1. Resumed from I-02 ea57d17fb538656c9a099a29387edfef47faee4d with AGENTS, role log, amended assertion review and all three clean-room output sets.
2. Scoped test command: python3 -I -B recovery_probes.py CLI PRIVATE_OUTPUT on the unchanged approved P-06. Executed 31/31, 371.753 s, no skips. Prime summary digest 5e1dc396eeafee2f7b8ec613c31a4876b50b022a5ee54dda2e7a381f8a6158c6.
3. Bound the author, independent review and integration sets to three identical code blobs. Each run had 1447 direct calls, 70 receipt replays, 35 direct or restored databases and 356 persisted events. All three fresh readbacks passed.
4. The reviewer rejected 38 prior cases, five final-read alterations, 20 authorization errors and early eligibility of a dependent after test success but before approval. No actual unsupported grant appeared.
5. Preserve the two earlier returns as well as the timing draft error. Evidence files are not trusted merely for returning zero or carrying the right case count.
6. Verified all 78 reviewer items and 2699 nested references, including every byte of the three sets of 791 files. Author indexes of 89, 105 and 178 entries also matched.
7. The new documented export block matched all 18 inputs; all compiled. Its independent manifest guard refused an extra file. Existing scoped reviewer decisions apply only to identical executable inputs.
8. Recreated seven source refs independently and checked strict Git integrity. No transfer of the active task ledger, clock or privileges. Stop and reconcile before any handoff if the current independent head is unknown.
9. The operator read passed on a fresh invocation. A stale read remained a conflict without mutating state. This is supervised evidence only, not independent infrastructure or automatic cloud recovery.
10. Release the old read-only roles. No production, hosted Preview, branch setting or integration change. The next scope is build, provenance and private in-process inspection only.
