# prime — المعمارية

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد prime عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً حدود الوحدات وتوافق العقود وقرارات التصميم وخطة التراجع. وجود الملف لا يعني أن الإيجنت انطلق.

## ملخص الاستئناف الحالي

- 2026-12-13T04:19:13Z · Acceptance structure checked, product unverified · Prime / architecture · W01-P-A2, W01 / FR-01–28, NFR-01–12 (acceptance v1).
- checkpoint/w01-prime · S24 and five machine-readable collections on 3b0f7c6. WIP awaiting independent review.
- Next: Prepare the remaining Prime studies and a separate read-only handoff for Worker 1.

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
