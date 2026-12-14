# prime — المعمارية

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد prime عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً حدود الوحدات وتوافق العقود وقرارات التصميم وخطة التراجع. وجود الملف لا يعني أن الإيجنت انطلق.

## ملخص الاستئناف الحالي

- Generation 2: see [the active reservations](../../RECOVERY.md) and the dated entry below. Earlier records are historical.

- 2026-12-13T05:01:35Z · Summary guard retested · Prime / architecture · W01-P-A11, W01 / FR-01–28, NFR-01–12 (acceptance v1).
- checkpoint/w01-prime · Only acceptance/check-v1.py changed after 88a5cb58 apart from Prime logs.
- Next: Submit to independent review; preserve first result.

## مدخلة زمنية تضاف لكل نقطة حفظ

انسخ هذه الفقرة لكل حدث. لا تحذف تاريخ العمل. اختر معرّفاً فريداً وسجّل روابط نسبية سليمة أو مراجع أدلة خاصة منقّحة.

1. متى وما سبب التحديث، ومن أي ملف أو دور استلمت؟ ما الذي أعدت التحقق منه؟
2. الهدف والملفات المسموحة وما قرأته من متطلبات وتبعيات ومعايير النجاح والفشل.
3. الملفات والمسارات التي تغيرت، الواجهات أو الترحيلات أو البيانات المتأثرة، التغييرات غير المدمجة ومكان حفظها.
4. القرار ومبرره المختصر والبدائل المستبعدة والافتراضات والدراسات المفتوحة.
5. أوامر إعادة الإنتاج والإعداد والإصدارات وبيئة الاختبار والبذرة، الحالة قبل وبعد، أعداد النجاح والفشل والتخطي والمدة.
6. ما فشل، المحاولات وأسبابها ونتائجها، قياسات الأداء والموارد أو المخرجات البصرية حسب الدور.
7. المراجع المستقل وملاحظاته وتصنيفها وإعادة الاختبار وSHA المختبر ودليل CI أو سبب عدم توفره.
8. حالة المعاينة الفعلية إن تأثرت، وبصمة نقطة الاستعادة وطريقة التراجع وأثرها على البيانات.
9. العوائق والمخاطر وما لا يزال غير متحقق، وصاحب القرار ومتى يمكن الاستئناف.
10. المهمة التالية وأول أمر أو خطوة والنتيجة المتوقعة، ملف المستلم، وحالة تحرير الحجز أو تمديده.

[فهرس التشغيل](../../README.md)

## W00-I-A1-architecture · 2026-12-13T03:33:59Z · Accepted current architecture inventory

1. Accepted the W00-I handoff from lead after rereading AGENTS, authorization, baseline evidence, verification, S05 and the modular monolith guidance.
2. W00 inventory v1. Distinguish existing display dependencies from future service boundaries. No new abstraction or product code; no migration decision.
3. Allowed changes: this role log and reviewed W00 evidence. Run any read-only analyzer and synthetic analyzer controls in private storage.
4. Use the existing locked TypeScript AST and the repository alias map, including literal lazy imports. Keep runtime and type-only edges distinguishable. Do not treat line counts as defects on their own.
5. Verify the original source file set and independent checksums first. Reject unresolved local imports and test cycle detection on an in-memory synthetic graph.
6. No source graph or complexity conclusions before running the analyzer. Existing TypeScript success does not prove module direction or test typechecking.
7. Independent W00-I reviewer is Worker 2. No claim of automated branch protection, CI or end-user acceptance.
8. Rollback by omitting the assessment or re-running on a clean export. No changes to product, database or preview.
9. Potential risks include hidden fixture coupling, re-exports and dynamic imports, as well as external environment differences. Report any unsupported patterns.
10. Next: compare the file import graph with the current role boundaries, then preserve a reproducible method and limitations.

## W00-I-A2-architecture · 2026-12-13T03:38:24Z · Measured and independently reproduced

1. Inspected current application source and the two strict TypeScript project configurations. Rechecked the original 83-file source manifest.
2. Prime W00-I source inventory, S02 and S05; no product edits. Worker 1 accepted the separate W00-I-A-R reservation for a review record only.
3. Added [read-only analyzer](../../evidence/W00-architecture.mjs) and [scope/limitations](../../evidence/W00-architecture.md). Source and lock unchanged.
4. Count references and directed file pairs separately. Use protected input checksums plus manual router review rather than treating parser defaults as exhaustive.
5. In a disposable clean export, node docs/autonomy/evidence/W00-architecture.mjs analyzed 65 typed files within 83 source files: 506 expanded references, 285 distinct local runtime pairs, 334 including types; 33 direct non-fixture fixture consumers and ten commerce-store consumers, eight in common.
6. Initial parser missed import.meta.glob and counted 279 runtime pairs. Explicitly expanded the single observed eight-target glob; two literal lazy edges overlap. First ESLint check flagged an undeclared console; imported node:console and reran --no-ignore successfully.
7. Two graph controls passed. Worker 1 independently matched JSON via a different parser and cycle algorithm. Source manifest 1244b1fb27a7dd913de20920b547481755413fcd90000915df7c46d7fd5384cb. Output ec11a9662e16a166941dd31373f1514542259f18d218a92e2929a3795ac70e91.
8. Do not apply this fixed-input diagnostic to later product trees as a deployment check. Recovery at canonical 1ceb91c; no migration or preview effect.
9. Static reachability is not runtime delivery, stay isolation or a no-dead-code guarantee. CSS/JSON are leaves. The existing typecheck does not cover tests.
10. Return to integration and independent review of W00-FE-WIP2. Pending supplemental browser results cannot replace the original failures.

## W01-P-A1-architecture · 2026-12-13T04:16:59Z · Designing the acceptance and migration boundary

1. Reconciled W00 architecture handoff: Worker 1 and Worker 2 reproduced the 506-reference, 285-runtime-pair analysis. Read current S02 decision, prior study cards and original DOCX requirements before using the private working maps.
2. Acceptance model must distinguish planning from execution, requirements from tests, and optional activation from core denial checks. S24 must preserve the historical no-write test while requiring real server effects in the operating project.
3. Only acceptance documents, locally runnable verification, S24 and the assigned planning records. Do not add a runtime dependency, another application or an alternate preview.
4. Keep fixed bilingual sources, four case families per card, eighteen towel checks, eighteen dining checks and five end-to-end journey descriptions. Include metric denominators, unavailable states and anti-double-count controls.
5. Private preparation re-read the Word document tables and compared original English and Arabic IDs to the matrix. Initial extraction count corrected from an assumed 270 to 269 body entries per document; 270 is the distinct browser discovery total, not a document length.
6. Cold timing, missing photo rights and ambiguous shared state remain known evidence limits. Preserve task results in a separate ledger, never populate a card with a pass inferred from documentation.
7. Prepare reviewer inputs for Worker 1 from a checked snapshot. Reviewers must use their own source derivations and fresh negative cases.
8. Rollback is to the prior versioned contract and an explicit reconsideration if either input digest changes. Do not rewrite issued requirements silently.
9. New S24 resolves an acceptance design gap, not the implementation. S05 will own package and module alternatives; S10 owns service transitions; S11 the future event transport choice.
10. Check document hashes, all configured profiles and the absence of product diffs. Open the next studies only in the assigned ownership boundaries.

## W01-P-A2-architecture · 2026-12-13T04:19:13Z · Acceptance structure checked, product unverified

1. Compared the 28 bilingual FR texts and all eight trust bullets to the two pinned Word originals, the 31-wave roadmap and the 24-entry study index. Rechecked the explicit 18-step service milestone and the 18 mandatory dining cases.
2. Contract v1 separates four synthetic profiles, mandatory capabilities and disabled integrations. Keep the external flag independent from hotel dining and the entire internal surface separate from public actor scopes.
3. Five JSON files, a guide, a check-only Python 3.11+ program and a migration study. The long declarative files keep each document-derived row and its case groups readable; they contain no generated executable code or runtime configuration.
4. Reusable service, dining and recovery rules must not silently join the old no-write assertions to the operating project. S24 compares three paths and requires separate test compositions with no implicit business fallback.
5. python3 docs/autonomy/acceptance/check-v1.py and python3 -O both accepted the document-derived structure, all 40 scoped cards and 160 distinct expectations and rejected 25 in-memory changes. 41 scenarios include unactivated add-ons. There are 13 operational and eight commercial measurement plans.
6. Ten independent CLI failure checks in a disposable export rejected a duplicate key, changed original, matrix and study drift, changed criterion, self-review, missing observable, missing denominator, premature acceptance and removed room-posting prohibition.
7. Restored the 81-file documentation and PRD export byte-for-byte and reran the isolated optimized CLI successfully. Private log digest bee2f93f3bfad1619479c76ab0113ac1d62ccc02ae13e025c32191b2c7310082. No implementation tests were credited.
8. Rollback by restoring the original planning snapshot without touching source or product records. A new source digest or changed acceptance criteria require review and an explicit new version.
9. These tests verify traceability, not adequacy of a policy, a real phone, server enforcement, database isolation or delivery. Independent review remains a separate step.
10. Cross-reference S03, S08 and the other assigned studies. Keep the proposed role assignments distinct from supervisor leases, actual reviewers and evidence.

## W01-P-A3-architecture · 2026-12-13T04:22:29Z · Resumed source and scope reconciliation

1. Read the startup guidance, latest decision and status, scope, role history, worktrees, study cards and current reservations after resumption. Same three roles; neither worker has a competing reservation here.
2. Revalidate traceability before deriving narrower operating decisions. W01-P-01 is a draft, never a product sign-off.
3. Assigned only the architecture record and Prime’s S01, S03 and S08 studies in this group. Keep other lanes separate and preserve the original policy questions.
4. Use the original four acceptance profiles. Separate commercial permission, technical rollout and authorization. Reserve engineering state for a tightly scoped single-host W02 experiment, not the product database.
5. At 04:21:51 UTC the authorized GitHub ref matched the fetched commit 1eb03944d09948737528a49e3a07157ef604b628 and the local tree 9f6c68eb0cdec65bb7277a44ca8d168a095d335d. Re-ran python3 -I -O docs/autonomy/acceptance/check-v1.py: 25 rejected changes, 40 cards, product unverified.
6. Known limits persist: no verified cross-host recovery, unknown image licence chains, no operational data path and no authority to change protection settings.
7. Worker 1 to review the complete immutable assignment after W01 authorship. No self-approval.
8. Return to the checked W01-P-01 tree for comparison. Do not erase other work or discard later branch updates.
9. Local clean status is not proof of durable infrastructure. W02 must simulate process loss in isolated fixtures only.
10. Map existing routes against actor and property types; classify existing media evidence without fetching or publishing any new image.

## W01-P-A4-architecture · 2026-12-13T04:29:20Z · Three planning studies and the public-asset baseline checked

1. Mapped the mandatory S01, S03 and S08 questions to actual recovery evidence, PRD sections 4–5 and 14–16, source routes, ten actor groups, scope settings, original asset files and documented approval limitations.
2. Each study retains the original question and adds eighteen independently checkable sections. No new use of media is authorized. The local supervision design must demonstrate nine independent recovery groups with process interruption.
3. Changed the three study files, this role record and a non-executable asset inventory in acceptance. No source, tests, build configuration, media or credentials changed.
4. Compare a single-host transactional ledger to native coordination and distributed history, project hotel policy separately from authorization, and keep purpose-specific copy accounting distinct from legal approval.
5. Python 3.12.16 isolated study checks: 54 fields, 18 retrieved primary references and rejection of 15 altered structures. The public S08 inventory replay matched 68 files and two runs of the same private derivation matched 3,339,290 bytes and 21 excluded references. The optimized acceptance verifier still rejected 25 mutations.
6. Corrected a possible misinterpretation: the guide identifies the brand font hash as a reference TTF, not the served WOFF2. Four embedded poster payloads differ from the standalone files. Rejected all six negative inventory controls including an invented grant.
7. Inventory SHA-256 08e24feea477e6a1480b4459705db0a3a88183ce4afea191c1608f2ab7470a2c. Worker 1 must verify independently; these checks do not grant approval to use photos.
8. Compare only these files against W01-P-01. Conditional proposals are reversible, no operator, account, service, schema or runtime changes.
9. Unknown storage durability, controlled test isolation, provider choice, actual guest-data processing and property media remain unverified or blocked. A W02 trial is not hotel capacity evidence.
10. Finish the remaining five assigned studies with the same rejection standard, keep S18 deferred and request independent review of the bounded final snapshot.

## W01-P-A5-architecture · 2026-12-13T04:33:11Z · Recovered the second publication check and reviewed the workspace boundary

1. Reconciled W01-P-02 against the live branch and the checked recovery bundle. Worker 1 and Worker 2 continue their separate study assignments.
2. Require original public-content and deployment checks even when a previous planning snapshot was safe. Do not merge independent branches.
3. W01-P-02 local 6f0c521b0338cbeaf79677d998081119b56e76a1; published 2d2fce682a2f1e11baab7245c9b568705f447237, same tree 359d57962c6e88208f0c0f5bee8c00b27d65e7ba. Added the S05 plan after the snapshot.
4. Separate the maintained import gate from the W00 historical graph. Compare workspaces at one seam before changing lockfiles. Evaluate replacement of end-of-life ESLint independently, preserving rule and test coverage.
5. Read-only recheck at 04:30:54 UTC found no workflow, deployment or environment. A fresh fetch at 04:31:37 UTC matched the canonical commit and all file contents. S05 verified seven primary links and rejected five structural controls.
6. At 04:30:19 UTC public preflight failed during a read. Recorded PUSH_PENDING, retained the local bundle and issued no write until a bounded read retry succeeded. No duplicate ref action.
7. The initial S05 check concerns planning structure only. No package updates, browser tests, hosted build, live integration or architecture migration occurred.
8. For rollback, inspect the preceding immutable tree or checked bundle in an empty location. No changed coordinates in main or integration. Do not use a stale ref for future synchronization.
9. Package lifecycle information is time-sensitive. Recheck the support table and plugin matrix before any upgrade. Comparisons and new boundary controls remain unexecuted.
10. Verify the approved pricing-only boundary and internal permission lifecycle against the PRD and current S03 and S08 studies.

## W01-P-A6-architecture · 2026-12-13T04:36:49Z · Workspace, inactive settlement and administration studies checked

1. Compared the application package, provider, router, pricing and order labels to PRD sections 9.3, 14 and 17–20 and the four synthetic profiles. Rechecked the source graph, original diagnostic totals and the latest independent lane delivery.
2. Keep core and internal hotel capability distinct, and allow correct review of a price without inferring paid status, provider confirmation, collection, posting, commission or incremental revenue.
3. Three assigned study files and this role record. No new package, privileged application surface, financial processing, hosted view or configuration changes.
4. Preserve the npm lock during comparisons. Trial supportable lint tooling separately. Use a revocable scoped support decision distinct from purchase or employment. No dormant billing or speculative payment integration.
5. Python study verification matched 54 required fields, 16 retrieved primary links and all 11 direct acceptance references across S05, S18 and S20. Rejected 15 modified study structures. Both financial capabilities are disabled for all four planning profiles.
6. Cross-review found strict inequality and background-renewal inconsistencies in the separate S06 and S21 plans. Compared those lines to the current reliability basis, requested narrow corrections from their author and independent retest.
7. Independent architecture review still required. W01-FE final author snapshot d39dde9c76f4122afba6ec08df34f2f21d23a891 is available for separate Prime review. W01-BE remains under author and reviewer control.
8. Compare to 2d2fce682a2f1e11baab7245c9b568705f447237 without changing branch history. No data or configuration reversal is needed for this planning group.
9. Counts describe document checks only. No approved budget, provider, product behavior, support session, capacity or price commitment.
10. Prepare S22 and S23, include the complete W01 cross-reference and recheck all twenty-four studies before releasing the relevant gate.

## W01-P-A7-architecture · 2026-12-13T04:43:06Z · Prime authoring scope prepared for independent review

1. Reconciled current role history, the complete reliability schedule, independent W00 limitations and the acceptance matrix. The W01-P-03 remote fetch at 04:37:58 UTC matched 6547e635887e7f87f7b3c864f3a270e028b2b019 and tree 97c52374881dccc342718a5ea99aaa06d80199be.
2. Supply scoped recovery signals, failure handling, measurement and an authorized field rehearsal plan, without assuming a pilot, service level, approved assessor or tested controls.
3. Completed S22 and S23 and added clarifying direct references to S01, S08 and S24. The reverse study lookup links 24 studies to the acceptance cards; it includes the eighteen review areas for the existing narrative S02 and S24 records.
4. Zero confirmed-order loss is separate from measured backup lag. The recovery clock ends at verified service and reconciled delivery, not process start. The reference standard version and provisional scope must be independently confirmed at review.
5. Python isolated structural check over eight numbered Prime cards: 144 fields, 46 technical and engineering-case links, 40 rejected mutations. Full lookup: 142 unique study-to-card associations (Prime including S02 44, Worker 1 62, Worker 2 36), four additional mismatches rejected.
6. Counts are based on immutable separate study bodies, not a merged checkout. W01-BE R1–R3 need corrections; verified R3 against data and service guidance and authorized exact scope wording across S06 and S13.
7. Rechecked the S08 source inventory, all 68 files, 21 absent references and six altered records. Re-ran optimized acceptance checks: 25 rejected contract mutations. No implementation or actual field credit.
8. Rollback by comparing only reviewed planning files with the prior canonical snapshot. Preserve the original PRDs, old demonstration expectations, pilot hold and inactive financial scope.
9. These scope checks do not settle substantive disagreements. Await Worker 1 independent technical review before accepting this lane. Future integration, physical devices and independent operational evidence remain outstanding.
10. Deliver the immutable tree and original requirement bindings, then author no further changes to this scope except reviewer-requested fixes. Prime will review Worker 2 independently.

## W01-P-A8-architecture · 2026-12-13T04:54:23Z · Review corrections reserved; acceptance remains UNVERIFIED

1. Resumed from clean a0914c2 on checkpoint/w01-prime; canonical W01-FE-R e106c491f3403c8a60ee7528cf7444062f6dfd74 fetched at 04:53:33 UTC. Its tree matches the local review, with no change to the authoring target f262e07.
2. Require exact source, study, wave and evidence associations and a coherent reading of the two optional scopes. Recheck with optimized, isolated Python and a second reader.
3. Reserved S03, S20, S22, acceptance/check-v1.py, contract-v1.json, scenarios-v1.json and acceptance/README.md. The two role files hold author and lead checkpoints. No product change or write to worker records.
4. Keep the two providers of gifts distinct from external dining. Split early recovery from the service milestone and later full-load rehearsals. Preserve mandatory wave minima without fixing supplemental waves.
5. Worker 1 checked original bilingual bindings, mappings and inventory independently and found 16 permissive results among 36 isolated CLI mutations. Additional scope, event and destination wording changes requested.
6. Current false positives include non-existent references, incomplete fields, wrong aggregations, missing direct gift assignments, stale reverse coverage, scalar collections and loss of mandatory waves. Do not treat the prior green structure report as a pass for these checks.
7. Worker 1 reviews the immutable correction separately. The FE review stays scoped to Worker 2’s unchanged deliverables; assess any cross-lane impact after revision.
8. Compare with f262e0764e91fc89b2faf922629b01f9e7689e6a for the author draft and e106c49 for the review ledger. Revert only approved narrow changes by a later commit, never rewriting refs.
9. No claim of delivery, capacity, semantic validation of free text, active policies, independent hosting, or verified operations. W00 original failures remain open.
10. Save the failing controls privately, update the checker and draft, repeat the original and new negative controls including the Markdown lookup, then request a new independent verdict.

## W01-P-A9-architecture · 2026-12-13T04:58:18Z · Corrections ready for independent recheck

1. Reproduced 30/30 selected false positives on the unchanged f262e07 draft in a disposable copy using Python 3.12.16 -I -O. The separate reviewer sample found 16/36; the sets overlap and are not additive.
2. Kept all source text, 160 expectation strings, evidence fields, mandatory waves, state UNVERIFIED and the original rejection checks. No waiver or acceptance reduction.
3. Changed only S03, S20, S22, the contract and scenario drafts, the checker, its README and the two Prime role logs.
4. Preserve profile switches, exercise the authorized hotel team and approved gift supplier independently, distinguish closed delivery area from restaurant closure, exercise accepted-order recovery and count effects per eligible event and recipient. Separate storage markers, application receipts and the post-recovery benchmark.
5. Normal and optimized isolated runs produced identical results. All 51 structural mutations rejected independently of the new draft digest. Confirmed 142 reverse associations over the same 40 cards, four invalid lookup controls, eight numbered plans with 40 controls. Supplementary W30 for FR-04 accepted with W12 retained.
6. All 30 additional CLI changes now rejected, including 28 by structural or source controls and two by draft revision control. All ten earlier independent CLI rejection controls still pass. Each export restored to the original 83-file digest set after the run.
7. SHA-256: checker 2133fa87dcb575bd9dfa1d799b7a1fce7087785e8d152d08cd949a85a8083939, pre-correction report d3675ede0a2297fe92cbc792dbe202b69c3e8e106f966b13f3fd90dd14592a64, corrected report 6d5c297833f34e2929340a2b78ff83b6355b63602c8b898fb1852acd9a371e55.
8. Reserve the old draft, review findings and first failing evidence. Any deliberate criterion change requires a diff, impact assessment and separate review, never automated digest refresh.
9. Checker does not adjudicate prose or cross-branch implementation. No feature, release, permission, operating environment, or ability to recover orders was tested by these structural checks.
10. Return to lead for a dedicated checkpoint, release the edit reservation and resume the original reviewer from the first recorded verdict.

## W01-P-A10-architecture · 2026-12-13T04:59:52Z · Remaining summary control reopened

1. Reentered from clean 88a5cb58af395872b5a83c4e70fe439d2dc4a91d on checkpoint/w01-prime after Worker 1’s exact rerun. No PRD, card or application change is authorized in this edit.
2. Require the one visible summary to match both the derived association total and the actual card count, not just the table rows.
3. Reserve acceptance/check-v1.py and Prime’s role records only. Preserve all checks and the draft revision digests.
4. Keep the Markdown summary human-readable; validate rather than silently rewrite it.
5. Worker 1 reran their original 36 controls, found 35 rejections. The altered summary count alone survived.
6. Independently reproduced accepted 143 links, 41 cards and a duplicate summary using the current validator. The 30-case supplemental report did not cover this distinct input.
7. Worker 1 continues independent review with the original result preserved. Worker 2 checks cross-lane meaning of the same data.
8. Compare against the exact 88a5cb5 checker only; no state migration and no content rollback.
9. W01 remains open. Read-only GitHub preflight on 05 initially failed before any write; the checkpoint is pending confirmation, not a release verdict.
10. Require rejection of stale, missing and repeated summaries, then run the unchanged external controls and request independent retest.

## W01-P-A11-architecture · 2026-12-13T05:01:35Z · Summary guard retested

1. Reproduced the missing comparison, kept the initial 35/36 and unchanged reviewer controls.
2. Require exactly one displayed count with the number of study edges and distinct cards derived from the same input, alongside all row checks.
3. Added the check and four targeted mutations: stale link count, stale card count, absent summary, duplicate summary. No data, source or review-authority change.
4. A matching count in the console cannot vouch for a different number displayed in the directory. Verify the human-facing summary directly.
5. Python 3.12.16 isolated standard and optimized modes agree: 55 rejected structural controls. All 30 supplemental and ten earlier outside-process controls rejected on a fresh export; 83/83 file digests restored.
6. Checker SHA-256 1fd3f67cb105a16425224252e85a0a64dea4c4e256e87f1ea7dfdef4ecc7ec28. Supplemental report d8f1eab445bda4462e58ecde2167244a0d5172dc84e4ef8227cd2e4831f4577f. No claim of exhaustive prose verification.
7. Worker 1 confirmed resolution of the prior wording findings and is repeating all original machine checks after the correction. No self-approval.
8. Prior canonical checkpoint 4342d50f6f0efc888e2b8fef21ae627e454acf37. Preserve the initial red evidence and do not reassign completed review records.
9. Only draft enforcement changed, not acceptance criteria. No feature or product test status changed.
10. Pass corrected SHA to Worker 1, then return to lead for cross-reference verification and pending review delivery.

### G2-W04-ARCH · 2026-12-13 12:33 UTC · recovery/g2-w03-integration

- S05 / NFR-08. Existing npm lock and React retained. Original W00 analyzer rerun before product edits: 65 TS files, 361 internal references, 285 runtime and 334 total pairs, zero cycles. Do not reuse the historical analyzer to approve later changes.
- Next: use the locked TypeScript resolver to enforce API, browser, module and legacy-data boundaries; reject S05 prohibited controls; include service contracts and test sources explicitly. Preserve the exact legacy expectations. Worker 1 independent review, no W04 acceptance yet. Roll back isolated code to 45d95b1, not to the baseline repository.

### 2026-12-13 12:44 UTC · recovery/g2-w03-integration

G2-W04-ARCH-R2 · First review returned 13 mismatches in 25 and unselected TSX probes. Guard 34fcb7cb: 34/34, independent 25/25, all eight deliberate TS mismatches rejected. Existing npm lock retained. See [record and measurement limits](../../evidence/W04-boundaries.md). Next: measure route and FE behavior, then independent W05 data preparation.

### G2-W06-ID · 2026-12-13 13:14 UTC · recovery/g2-w06-identity

- Base fdaeba55, isolated rollback at 002. Follow [S07](../../plans/S07.md), [trial, corrections and recovery](../../evidence/W06-identity.md). Two independent logins for issuer and session operations. No stored raw credential, no email-based grant, no operational provider, no automatic guest account. Runtime authentication and scoped authorization remain separate.
- First four groups passed. Corrected the pooled proof snapshot and one-second issuer lock bound after failures. Worker 1 returned equal timestamps on a withdrawal. Deterministic current binding and subject controls both failed then all seven passed after requiring strict ordering. Private d516ae62 tree before documentation. Prior 002 migration trial, isolated backup/withdrawal and restart passed in the stated scope. Next: independent re-review, client comparison and combined verification. No owner data or release.
- 13:15 UTC. G2-W06-ID-R2: Worker 1 verified both change boundaries and 40 withdrawal orderings independently, 6/6. Worker 2 G2-W06-ID-UI-R: 6/6 with the injected browser bridge including loss of logout acknowledgement. No HTTP, external accounts or guest issuance. Next: merge only after the combined checks, then scoped W07 property settings over reviewed staff permissions.

### G2-W09-STAYS · 2026-12-13 23:39 UTC · base cdd67bd2

- After the owner-authorized resume, the scoped W08 integration [CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49178922337) passed 35 PostgreSQL groups. Current authoritative branch remains recovery/g2-w03-integration. Preserve the prior role checkpoints.
- Additive 007 enforces separate calendar, visit, occupancy and actor-bound receipts using existing role and transaction checks. [Evidence, review pins and failure](../../evidence/W09-stays.md). The 41/42 attempt exposed a disposable lab shutdown race, not permission to weaken the roster suite. Both independent reviewers passed the scoped 007 trial. Recheck the full tree after the lab-only correction.
- Worker 1 owns 008 and its access tests; Worker 2 owns the reception panel and office browser test. Prime retains transport, card and integration ownership. A location must not grant access. Keep a proof out of URLs and durable client state. Do not release product or Preview from a rehearsal.

- 23:41 UTC · 6d8e6f7a code tree passed the clean 43/43 PostgreSQL, 58/58 contracts, 34/34 boundaries and 1/1 office gates after the narrow lab change. Publish, verify canonical SHA, then release two disjoint 007-based assignments.

### 2026-12-13 23:58 UTC · G2-W10-HOME / G2-W11-CATALOG

Received [008](../../evidence/W09-handover.md) on 3cfa4e30 with both role tips.
[009](../../evidence/W10-home.md) uses one live-stay read, checks the published
rather than authored profile and evaluates the hotel clock at the final
authorized instant. Private RED missing module and HTTP 404, focused 5/5,
independent read, peer and migration checks; full local run 54 DB / 69
contracts / 34 boundaries / 2 office browser checks. Before editing
guest/client or staff modules compare role pins and leases in the index.
I own HTTPS, guest host and services; Worker 2 owns both UI branches and
Worker 1 owns arrival input only then a private service activity contract.
S10: server-defined routing, exact minor units and review revision, no live
provider. Independent 010 trial started on the 009 code tree: missing module
control, then five clock and service checks, no application integration yet.
Rollback for 009: previous code and matching database on 3cfa4e30.

### G2-W11-CATALOG · 2026-12-14 00:19 UTC

- [010 contract and evidence](../../evidence/W11-catalog.md): apply the current hotel edition and duty horizon under a single operation. The review digest is descriptive only. An item change or scope change invalidates a review; a missing grant must never reveal catalog detail.
- Worker 1 returned an expiry misclassification behind a publication wait. Reproduced it separately, distinguished a missing row from an unconfigured property and deferred the response until after checking the grant. Both reviews green within this scope. Previous base 3322349d. Next: guest shell, then a distinct authorized database request using these publication locks.

### G2-W12-011 · 2026-12-14 00:31 UTC

Prime: [submission and delivery snapshot](../../evidence/W12-submission.md). Preserve independent command and draft uniqueness and original 002 receipt. Resolve destination under the current occupancy and verified review, after all contention, never from a client or historical room label. Migrated older rows lack authorized destination evidence and must not be guessed. Worker 1 returned late expiry response shape; after the 010 fix the reviewed 20-file manifest passed 457 independent predicates. Clean integrated source 0703e3bd: 91 contracts, 57 PostgreSQL, 6 host/browser groups. Next: Worker 1 012 events and Worker 2 guest controls on disjoint branches, then Prime combined HTTP and cross-browser tests. Do not equate a submitted receipt with delivery.

## 2026-12-14 01:24 UTC · G2-W13-HTTP / G2-W13-COMPARE

- Recovery source 4eed65c6; preserved independent 013 source a011604f. Worker 1 accepted the protected reads on 079669e9; Worker 2 independently challenged 013 and the initial measurement harness. [Decision, chronology and test limits](../../evidence/W13-delivery.md).
- Use a reversible bounded SSE trial behind explicit opt-in, not a general bidirectional socket. Keep timed reads for fallback and restore from the last **applied** view, not the latest network frame. Current cursor does not renew visibility. One opaque, scope-bound advisory hint leads only to a protected read. A single fetch can reach a server twice; never couple any effect to a channel acknowledgement. The instrumented local comparison is not evidence of real fleet performance.
- Next: compare guarded batch indexing vs broad subscriber fan-out, verify close/transfer resets, concurrent app instances and bounded failure behavior. Preserve W12 manual controls and monotonic versions. Rehearse the optional client, verify the actual UI controls before merging, then re-evaluate remaining W13 gates. No official promotion or hosted Preview.

## 2026-12-14 01:46 UTC · G2-W13-RELAY

One explicitly composed consumer per property, no startup on import. 014 indexes changes to an old authorized head without consuming it. A subscription is a temporary hint guarded at registration and delivery, never an acknowledgement, cache lease or bypass of the queue/activity readers. [Review, scoped failures, recovery and evidence](../../evidence/W13-delivery.md). Host callers must stop intake and drain before retiring application pools. Operational job recovered on a8c5f36f; previous red results remain recorded. Source fallback is that parent plus its compatible lab store, not mutation of migration receipts. Next verify the published relay, then Worker 2 opt-in panels and Worker 1 exact-reference history. Hold the deployment boundary.
