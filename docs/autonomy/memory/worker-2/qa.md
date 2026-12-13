# worker-2 — الاختبارات

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد worker-2 عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً تتبع المتطلبات واختبارات الرفض والمكتشف والمنفذ والفشل الأول. وجود الملف لا يعني أن الإيجنت انطلق.

## Current handoff

- 2026-12-13T06:43:25Z • W02-R-05 / QA · **RETURN**. [أدلة الجولة](../../evidence/W02-recovery.md). بقي R-R2a مفتوحاً رغم 31/31 على P-06. بعد المزامنة يلزم حجز تصحيح جديد ومراجعة مستقلة، لا اعتماد للمشرف أو الموجة.

## Previous handoff · W02-R-04

- 2026-12-13T06:25:28Z • W02-R-04 / QA. تسليم [إعادة 31/31 على P-06](../../evidence/W02-recovery.md) إلى Prime للمزامنة. مراجعة Worker 1 مفتوحة بثلاث ملاحظات أولية على الأداة. لم يتغير الاختبار. ليست موافقة على المشرف أو المنتج.

## Previous handoff · W02-R-03

- 2026-12-13T05:42:36Z • W02-R-03 / QA • تسليم مؤلف إلى Prime للمزامنة ثم Worker 1 للمراجعة المستقلة. 31/31 على W02-P-05. ليس اعتماداً للمشرف أو للموجة أو للمنتج.
- `checkpoint/w02-recovery`، الأب `224f29a425182f725eaf31ece2316151293b89b3`. لم يتغير المشغّل ولا الحالات. [النتائج والأدلة وحدود التغطية](../../evidence/W02-recovery.md). المختصّ بفحص إتلاف مصدر Git هو Worker 1.

## Previous handoff · W00-FE-QA

- 2026-12-13T03:59:57Z • W00-FE • worker-2/qa • submitted for independent review. FR-01…28 baseline coverage only (S02, S04, S15, S23). No product acceptance.
- Branch `checkpoint/w00-frontend`, isolated worktree, base `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Last local WIP: `433937ec3d60a51d2b88de17f4d8d6f93e878dff`. Prime holds integration and review; manual ownership until handoff, no automated lease.
- Next: Prime to compare the report and its private manifest against the integrated candidate and record review. W00-FE is offered for release; await an explicit next reservation or corrections.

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

## W00-FE-QA-07 • 2026-12-13T03:42:30Z • targeted repeat

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend`, WIP-2 `707863d41e01e60c90f42465e7222e36459d3113`, unchanged application and test SHA.
2. Reconciled the 21 run-02 names, IDs, lines, results, traces and artifacts to the original non-launch failures.
3. Added the isolated diagnostic and remaining blocker to the [audit](../../evidence/W00-frontend.md). Only the assigned report and two role records changed.
4. Keep the two brand-identity failures separate. The second run timed out on a heading while loading, not on the brand artwork constraints. Repeated timeouts go to independent comparison rather than repeated retries.
5. Run-02: `npm run test:e2e` with the same launcher, one process and 21 selected cases, 03:36:04–03:41:31Z, runner 325.4 s, exit 1. Ten passed, 11 failed, no skips or launch blocks. JSON SHA-256 `58d1fb491607b5b7298f4b25cb1a8761795f1ed5fbb2b89043a7927aabbace6d`.
6. All 10 photo failures repeated; the remaining timeout was on the hotel dashboard. Retained 11 traces and 11 screenshots plus 54 legacy PNG files privately. Ten other timing cases passed on repeat.
7. Prime independently reconciled the 270 original cases and evidence counts and is assigned the compiled-build comparison. No product acceptance.
8. Recovery point WIP-2, originals intact. Run-03 uses its own loopback browser server with the 158 executable and verified absence of the hide-scrollbars flag. No external access or shared Preview.
9. Run-03, visual matrix, real devices and independent review are not yet verified. Prime approved an additional two-page same-context clock observation with an isolated control.
10. Verify run-03, then notify Prime before any matrix starts. Wait for release of the timing-sensitive comparison slot. Ownership retained pending review.

## W00-FE-QA-08 • 2026-12-13T03:45:22Z • WIP-3

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend`. Rechecked WIP-2 and the current three-file diff; the audit target remains `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`.
2. Matched every remaining launch-blocked ID with its exact title and source location, verified browser digest and arguments, and checked all 258 original source blob IDs again.
3. Updated only [the report](../../evidence/W00-frontend.md) and both role records. No product, dependency, lockfile, fixture, pricing or test changes in the tree.
4. Use a separate browser connection only for the spec that overrides the executable, preserving the scrollbar arguments. The original full-run evidence remains authoritative.
5. Run-03, 03:41:34–03:44:48Z, `npm run test:e2e` with one process and the exact 12 test titles. 189.8 s, exit 0, 12 passed, no launch blocks, failures or skips. JSON SHA-256 `abb298402fe669066aae54a088e18a429da28c5e2dec95fcc262be6bb5753765`.
6. Every one of the 33 originally unexpected cases has a separate repeat outcome. No unexercised case remains due to the missing shell; the pinned 159 browser is still unverified.
7. Prime is checking the one repeated non-photo timeout independently against compiled output. No passing full-run or version substitution claim.
8. Browser and development servers for the original suite and both repeats have exited. No shared Preview. WIP-3 is local for Prime to synchronize.
9. Pending: standalone visual sample, independent review and any resulting corrections. Real devices and historical parity remain unavailable.
10. Retain the three ledgers. Wait for Prime’s separate compiled-build check, then start the three-engine sample and identify any omitted cells. Return the complete ledger to Prime. No new wave reservation.

## W00-FE-QA-09 • 2026-12-13T03:48:53Z • resumed sample

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend` at WIP-3 `433937ec3d60a51d2b88de17f4d8d6f93e878dff`. Same active assignment, current instructions and handoff reconciled; worktree clean before resumption.
2. Rechecked decisions, source/target, verification and review boundaries. The full suite and both diagnostics are preserved separately.
3. Only the [audit](../../evidence/W00-frontend.md) and the assigned role notes may change. Tests, fixtures and product source remain untouched.
4. Prime released the shared timing slot after the compiled-build comparison. His separate link crawl may overlap the sample. No performance claims.
5. Prime reports the exact brand case passed in 25,535 ms within 30,000 ms against the checked build. `node surface-matrix.cjs` started on Chromium 158 at 03:45:52Z with 112/112 file hashes checked; 272 viewport records at this checkpoint.
6. The independent check used the same case ID and unchanged deadline on compiled assets; this does not outweigh or identify a sole cause for the failed development runs.
7. WIP-3 remains the local recovery point. Prime owns synchronization, independent report review and integration.
8. Temporary read-only loopback, synthetic data only; no shared Preview or deployment. Matrix and screenshots retained privately.
9. In progress; no physical-device or end-to-end production proof. Preserve the first-run failures.
10. Reconcile exact engine, route, viewport and translation coverage, including errors, keyboard paths and remaining omissions. No role or wave transition.

## W00-FE-QA-10 • 2026-12-13T03:52:46Z • Chromium observation

1. Worker 2 / qa, W00-FE v1. Measured the compiled baseline under the existing single reservation on `checkpoint/w00-frontend` at `433937ec3d60a51d2b88de17f4d8d6f93e878dff`.
2. Rechecked expected versus observed tuples, PNG dimensions and hashes, duplicate keys, locale/theme metadata, focus geometry, image decoding and the synthetic clock comparison.
3. Changed only the assigned audit and worker records. No product code, tests, fixtures, database or configuration edits.
4. Do not count the matrix as extra tests, the original test run as a pass or unchanged fixtures as delivery. The same-context observation uses a distinct guest control.
5. Private `node surface-matrix.cjs chromium` sample 03:45:52–03:52:14Z; 328/328 cells, 32 captures, no omitted cells, 28 axe scans (9 incomplete), 146 keyboard stops sampled. Raw log SHA-256 `048ee0b2938d897137a295dbb9d2b72f194f2bcf5f194b28c05d6eb02001e718`.
6. All six five-point keyboard paths logged targets at the sampled points. No automated violations reported, but ARIA and contrast require review. The edited towel note stayed out of the staff view. At 18:01 storage changed but the guest promotion was stale after 2,731 ms; a reload reflected the change while the independent context stayed at 16:30.
7. Prime notified of the clock and Chromium evidence for independent verification; no acceptance or integration yet.
8. 112-file build unchanged, loopback only. WIP-3 remains the recovery point. No shared Preview.
9. Firefox and WebKit samples, 320 px settled-layout verification, target size and incomplete-rule triage pending; no real handset or field data.
10. Validate both remaining engine ledgers, then reconcile a dedicated narrow and accessibility diagnostic against the original observations.

## W00-FE-QA-11 • 2026-12-13T03:59:57Z • W00-FE review handoff

1. Worker 2 / qa, W00-FE v1 on `checkpoint/w00-frontend`, recovery point `433937ec3d60a51d2b88de17f4d8d6f93e878dff`. Checked all three browser ledgers, separate diagnostic records and the reviewer’s observations.
2. Verified all 424 tuples, 60 primary captures and 22 follow-up captures. Rechecked 596 original and repeat artifact hashes and all 16 spec names and numeric columns. One prose-only difference avoids labelling a photo decode requirement as a success.
3. Only the [W00-FE audit](../../evidence/W00-frontend.md) and both assigned role records changed. No runtime, tests, dependencies, historical screenshots, fixture or database writes in the repository.
4. Keep first failures and supplemental evidence separate. Three Arabic reloads reverted to English as implemented, not as a future acceptance choice. The transient theme issue needs a motion-aware check, not a blanket Safari conclusion.
5. Private `bash matrix.sh` ended 03:57:07Z, exit 0. Firefox 159.0 and WebKit 27.2 each observed 48/48 planned cells in addition to Chromium’s 328. `bash w4-themes.sh` and `bash w4-followups.sh` ended 03:59:04Z, exit 0. All 124 evidence index entries hash-checked; manifest SHA-256 `991858493e1e79bea025e536188c76ec80fe0532917ed9c7ca462c09b5d73d8b`.
6. All six towel journeys confirmed illustrative, not transmitted, requests. Six frame dialogs contained and restored focus; all three skip links reached the main region. Nine targeted axe rechecks retained 8 ARIA and 22 contrast node observations for review. No automated conformance claim.
7. Prime verified prior IDs and visual samples and flagged the Arabic reload and WebKit transition. Recorded source and controlled comparisons for review on `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. This is local evidence, not hosted CI.
8. All new test servers exited. The 112 compiled files verified before and after the probes. No shared Preview or deployment. Earlier evidence retained; revert only documentation via review if needed.
9. Pending reviewer decision, final integration validation and checkpoint synchronization by Prime. Pinned Chromium, Edge, real devices, assistive technology, approved photo rights, historic image parity and operational acceptance remain open.
10. Prime to compare the report and its private manifest against the integrated candidate and record review. W00-FE is offered for release; await an explicit next reservation or corrections.

## W02-R-QA-01 • 2026-12-13T05:11:12Z • استلام اختبار التعافي المستقل

1. Worker 2 / QA، حجز Prime اليدوي W02-R، ‏NFR-09 بفروعه الأربعة، المراجع Worker 1. انتهت مراجعة التخطيط وسُجل تسليمها بصورة مستقلة.
2. قرأت AGENTS وقرارات النطاق والتشغيل والحماية والتسليم والحالة ودليل الموجات والذاكرة و[خطة S01](https://github.com/yamanradwan1-rgb/JIWAR/blob/e1d3664ab85cfb48dd99ccf4db397f8fd125041c/docs/autonomy/plans/S01.md) وعقد القبول وإصدار W02 التجريبي الأول. لا قراءة لتنفيذ المشرف لتصميم الضوابط.
3. طابقت شجرة `2c916c5` مع `1540cb72` عند `f3930322eb8798237125b503f17dd40aefcf7934` قبل `git switch -c checkpoint/w02-recovery`. نقطة العودة `1540cb72e5eef7e1c8a6f1884b760d98b0e6beab` نظيفة. عدّلت السجل وحده عند الاستلام.
4. بقية الحجز: `tooling/acceptance/recovery_probes.py` و`docs/autonomy/evidence/W02-recovery.md`. واجهة JSON بعملية مستقلة لكل طلب، ومخازن ومجلدات Git اصطناعية خاصة. لا استيراد للتنفيذ ولا استخدام مستودع المنتج كهدف.
5. `git status -sb` و`git diff --quiet` و`git rev-parse`: توافق فعلي. Python 3.12.16، SQLite 3.53.1، Git 2.56.1. بصمة العقد عند الاستلام `b4141dcdea5a76d7feebed1398544831341229fce1068c682bea4e648499c46f`.
6. لم يُشغّل المشرف أو أي حالة بعد. طلبت من Prime تحديد شكل اللقطة وقرار الرفض بعد تلف الدليل وآلية عزل المهمة غير المكتملة وحد إعادة المحاولة.
7. معيار النجاح: الحالات التسع مع حالة مستقلة، تحقق من السجل والأدلة الفعلية ورفض الاستئناف القديم أو الموافقة الذاتية. لا يثبت تخزين محلي صلاحية سحابية غير مراقبة.
8. تحتفظ المراجعة بالنتيجة الأولى وأي فشل ومخرجاته في نطاق خاص منفصل. يُستعاد فرع الاختبارات من البصمة أعلاه دون إتلاف شجرة أصلية أو تشغيل مستخدم.
9. لا تدخل في نشاط عامل حقيقي ولا إرسال أو تغيير إعداد أو نشر أو اعتماد للمنتج. تبقى W00 حمراء واعتماد W01 خاصاً بالتخطيط.
10. إعداد شواهد بعمليات مؤقتة منفصلة وفحص ضابط خاطئ عمداً، ثم التشغيل على المرجع المستقر الذي يسلّمه Prime ومراجعة Worker 1.

## W02-R-QA-02 • 2026-12-13T05:17:57Z • الضابط السلبي الأول

1. Worker 2 / QA، ‏W02-R على `checkpoint/w02-recovery`، الأصل `1540cb72e5eef7e1c8a6f1884b760d98b0e6beab`. راجعت العقد المنشور [W02-P-02](https://github.com/yamanradwan1-rgb/JIWAR/blob/b97dfcdc2cd98295d49d6fd05476420c5f10370d/docs/autonomy/evidence/W02-contract.md) وطابق بصمة الاستلام.
2. أضاف Prime صراحةً `tooling/acceptance/recovery_cases.py` إلى الحجز لفصل الحالات عن أداة التشغيل. كتبت الملفين لهذا الاختبار وهذه الذاكرة فقط. لا استيراد أو قراءة لتنفيذ المشرف.
3. ثبّت Prime أن evidence بصمة البايتات، وأن رفض العملية العادي لا يضيف حدثاً، وانتقال العمل غير المكتمل يتطلب عزلاً صريحاً بعد استكمال التأكيدات. سجلت افتراضات الاختبار في الحالات لا في عقد جديد.
4. معيار الفشل الأول: بديل خاص خاطئ يعيد النجاح دائماً وينسى كل الحجوزات. لا يُعامل أي تشغيل لهذا البديل كتجربة للمشرف.
5. فحص Python 3.12.16 لتركيب الملفين واكتشاف الحالات: 25. في أول بدء رفضت أداة العزل مجلداً مؤقتاً قبل إنشاء أي حالة لأنّها عثرت على اسم `.git` عند نقطة تركيب ليست مستودعاً. حفظت الخطأ الأول.
6. صححت الكشف إلى طلب Git مستقل ببيئة محدودة؛ لا يُسمح إلا بجواب صريح «ليس مستودعاً». في جذر جديد، `python3 -I -B tooling/acceptance/recovery_probes.py CLI RUN` خرج 1 وأظهر 25/25 إخفاقاً متوقعاً للبديل المتعمد، أولها 01-before-report. عشرون بسبب غياب المهمة، وأربعة لفائزين، وواحد لقبول طلب غير صالح.
7. بصمة الملخص الأول `d17b65ef2ee3714f9cae1b27a575e53c2331cf086808646d31a9b916889e9d5b`. المجلدات والشواهد والتتبعات محلية غير منشورة. لا تضاف النتائج لاختبارات المنتج.
8. تبلغ عملية العامل الاصطناعي حد الخروج بعد الرد المؤكد فقط. عمليات السباق تنتظر حاجزاً مشتركاً، ولا ينهي الاختبار إلا العمليات المؤقتة التي بدأها بنفسه.
9. بانتظار مرجع تنفيذ مستقر ومراجعة Worker 1. لا اعتماد استقلال هويات أو استرجاع مضيف أو خدمة خارجية أو تصريح تشغيل تلقائي.
10. أضف ضوابط الدليل اليتيم والتعافي قبل التأكيد، وأعد فحص العزل والضابط الخاطئ، وثبّت نقطة محلية قبل فحص التنفيذ.

## W02-R-QA-03 • 2026-12-13T05:20:25Z • تسليم الأداة قبل تجربة المشرف

1. Worker 2 / QA، ‏W02-R-01، ‏NFR-09 وS01، الفرع `checkpoint/w02-recovery` من `1540cb72e5eef7e1c8a6f1884b760d98b0e6beab`. أراجع أسماء الحالات والتوقعات والملفات المسندة قبل التسليم.
2. أجريت تغييرات محصورة في مشغّل الاستعادة وملف الحالات المجاور و[التقرير](../../evidence/W02-recovery.md) وهذا السجل. يبقى عقد Prime الأصلي دون تغيير.
3. أضفت منع الاستعادة بدليل تالف بعد النقل، ورفض الدليل غير المفهرس ووقت النظام المفروض. صارت الحالات 28، بينها ستة سباقات بحاجز إدخال. تراجع الأداة أثر الطلب والرد وسلامة الملف لا رمز الخروج وحده.
4. يقيس المشغّل محلياً زمن الأمر والسباق وبصمة المدخلات والمخرجات. الرمز 87 لعملية العامل المؤقت يأتي بعد الإقرار، ولا يفوّض إيقاف شخص أو عامل تشغيل فعلي.
5. `python3 -I -B review.py` ومقارنته بـ`-O`: 12 رفضاً و4 قبول لأشكال الردود و3 حالات رفض للمسار. لا اعتماد على assert القابلة للتعطيل. الملفان 446 و482 سطراً، أطول دالة 37 سطراً، المكتبة القياسية فقط.
6. بقي أول فشل محفوظاً. خرج تشغيلان مستقلان ضد بديل خاطئ بالرمز 1، في كل منهما 28 حالة مكتشفة ومنفذة وفاشلة للبديل دون تخطٍّ. تطابق التصنيف في سجلّي المراجعة، وتحققت بصمات 108 طلبات و108 ردود في كل تشغيل.
7. بصمة بيان التجارب السلبية الخاصة ذي 13 بنداً في التقرير. لا نتيجة للمشرف المستهدف بعد. لا تخلط اختبار البديل المحلي بأدلة التطبيق أو السحابة.
8. الاستعادة من الأصل أعلاه مع إعادة التحقق من السجل والفروق، ومجلد جديد لكل تجربة. لا دمج أو نشر أو تشغيل خارجي.
9. الاعتماد النهائي وتكرار التجربة عند Worker 1 بعد استلام البصمة من Prime. لا تفتح الأداة صلاحية تشغيل غير مراقب.
10. تسليم W02-R-01 إلى Prime للمزامنة. أستأنف عند وصول نسخة ثابتة من واجهة البروتوكول؛ أرفع أول رفض أو تعارض دون تعديل قبول المؤلف.

## W02-R-QA-04 • 2026-12-13T05:23:48Z • أول مقارنة مع التنفيذ

1. Worker 2 / QA، ‏W02-R، ‏NFR-09. الفرع `checkpoint/w02-recovery` نظيف عند `1874402e58f02fce1698fa42e0b219def512ce64` قبل التجربة. لا تغيير للاختبارات أثناء التشغيل. حدّثت هذا السجل فقط.
2. أرسل Prime مرجعاً ثابتاً بعد تثبيت الأداة بالكامل. استخرجت `tooling/supervisor` بوساطة `git archive` إلى مصدر مستقل دون استيراد التنفيذ، وقارنت شجرة `24fb772` مع [النسخة المرجعية](https://github.com/yamanradwan1-rgb/JIWAR/tree/1cf3ab96f8aceb9edf4ab8652861c66a761bb0e9/tooling/supervisor).
3. تطابقت الشجرتان عند `85c63807e05729aaa435c67e295e9fa5ab920205`. أعطى `sha256sum tooling/supervisor/*.py | sha256sum` البصمة المبلغة `4ea569efd41f94d22a7c05954e947e74cbef3ae5b3e813298075a6ff019ab67c` من جذر التصدير.
4. بدأ `python3 -I -B tooling/acceptance/recovery_probes.py CLI RUN` على 28 حالة مستقلة في 05:21:00 UTC. لا قراءة لقاعدة المشرف ولا تغيير لمحتوياتها. فحص الشواهد الخاص يجلب الفروق من Git التجريبي وتتبعات الطلبات والردود.
5. أول إخفاق 04-expiry: رفضت العملية القديمة عند التساوي. بعد تحقق ناجح غير مراجع وإعادة الحجز أعيد نجاح جديد برقم 2 في الجيل الثاني، وتوقعت الأداة الرقم 1. تكرر الاختلاف في 07-unreported-check بعد حالة RUNNING دون تقرير.
6. في أول 21 حالة حتى الآن نجحت 19 وأخفقت الاثنتان أعلاه، ولم يكتمل الفحص الباقي. حققت ستة سباقات نتيجة واحدة لكل حاجز، واستعاد مفسر جديد السياق من الملفات بعد فشل مؤقت وإقرار مراجعة. لم تعلن الأداة نجاحاً شاملاً.
7. أبلغت Prime حين ظهر الإخفاق الأول. أكد أن العد للمهمة لا للجيل: كل بداية مثبّتة تستهلك محاولة، ولا تُصفّرها المصالحة حتى إذا غاب الرد. أما إعادة التأكيد بعد الاستعادة فمستقلة. هذا أدق من افتراضي الأول.
8. أشهد على عقد أمتن: بقاء العد واللقطة السابقة دون صلاحيتها للاعتماد، ورفض البداية الرابعة حتى عند تغيير الجيل. لا إزالة للحالة الأصلية أو تحويل نتيجة الفشل إلى نجاح.
9. يُعد الاختبار تحققاً مستقلاً محدوداً بهذه البيئة. لا ضمان تعافٍ خارج المضيف أو تحكم بصلاحيات عامل حقيقي، ولا تغيير لنطاق W03 وW12.
10. انتظر إغلاق التجربة كاملة، ثبّت بيانها، أضف ضابطاً عابراً للأجيال، ثم أعد التشغيل في دليل مستقل واطلب مراجعة Worker 1.

## W02-R-QA-05 • 2026-12-13T05:29:31Z • تثبيت الأصل والتجربة المصححة

1. Worker 2 / QA، ‏W02-R، ‏NFR-09. راجعت AGENTS وS01 والعقد وتطابق أصل الفرع `checkpoint/w02-recovery` عند `1874402e58f02fce1698fa42e0b219def512ce64` مع النسخة المنشورة `1140872e17bc094759d5d46a5196ec6b918233aa`.
2. اختتمت التجربة الأولى في 05:24:20 UTC، الرمز 1؛ نجحت 26/28 وأخفقت 04-expiry و07-unreported-check بسبب افتراض العد. احتفظت بالبصمة `590fbc9ac67e4c4f050073aaa7e91a17f357f704ab752d9124848a12be17a9d1` لبيان 41 ملفاً، مع تتبعات المحاولات الأولى.
3. عدّلت ملفَي الاختبار فقط إضافةً إلى سجل QA والتقرير. رفض فحص الصياغة الأول مسافة بادئة في نص مؤقت قبل كتابة الملفات. بعد التصحيح نجح الفحص، ونقلت الإعداد والاستئناف إلى المشغّل دون استيراد المشرف.
4. أعدت حالتي العد بحدّ صارم مع اختبار مشترك للأجيال وفقد السياق. نجحت الحالات الأربع في التشغيل المحدود على النسخة الأولى، وفشل ضابط انقطاع التأكيد الجديد كما هو متوقع على النسخة التي لا تتضمن ذلك العطل. لا أحتسب الاختبار الجزئي بدلاً من أصل 26/28.
5. سلّم Prime التعديل 1.1: يُحسَب كل تشغيل مثبت مرة للمهمة، وتبقى اللقطة السابقة للرجوع فقط. لا يمنح الاسترداد محاولة رابعة. تأكيد المراجعة له حجز وعدّاد منفصلان، والمصالحة بعد ثالث انقطاع تعزل النسخة.
6. أعدت بصمة العقد `d0180dd32831ca3979b58c217e1766f24af2fe4ee3f9793058bde6c2a59ce89e`، وبيان الملفات التسعة `323bae0db4ea7c58d36a4c0bcbe9f228928dc570e69097c2b4268920703488f2` من تصدير معزول لمرجع `7f3a688` بشجرة `1cbc673bb2b655dda444d7e268d18b9840455620`.
7. عددت 28 معرّفاً أصلياً بالترتيب نفسه وثلاثة أخرى. شددت قبول المجموعة ببصمة ثابتة. رفضت الأداة الحذف والاستبدال والتكرار، وتطابقت النتائج العادية والمحسنة بما فيها رفض 12 ظرفاً خاطئاً وقبول أربعة صحيحة ورفض 3 وجهات.
8. بدأ `python3 -I -B tooling/acceptance/recovery_probes.py CLI RUN` في مكان جديد عند 05:28:57 UTC. لا تعديل لاختبارات هذه الجولة أثناء التشغيل ولا تشغيل لمهام حقيقية.
9. Worker 1 يتحقق أيضاً من رفض مستودع فقد هدف Git. لا أستنتج نتائج فحوصه من فحوصي. التراجع إلى الأب المثبّت مع احتفاظ مستقل بالأدلة؛ لا نقل للسجلات إلى المستودع.
10. أراجع كل نتيجة من التتبع والآثار واللقطات المستقلة. أبلغ Prime بأي إخفاق جديد وأحيل المخرجات لمراجع منفصل، مع إبقاء ضوابط التشغيل خارج المضيف محجوبة.

## W02-R-QA-06 • 2026-12-13T05:34:10Z • تجميد 31 حالة ونتائج النسخة الوسيطة

1. Worker 2 / QA، ‏W02-R، ‏NFR-09 وS01، الفرع `checkpoint/w02-recovery` من `1874402e58f02fce1698fa42e0b219def512ce64`. الملفات المحجوزة: المشغّل والحالات و[الدليل](../../evidence/W02-recovery.md) وسجل الدور هذا فقط.
2. طابقت الشجرة المرجع المنشور `e230c71e4d5a8a1cb2be2922d682905912fb8fcd` وبصمة الملفات التسعة قبل التشغيل وبعده. أعطى `python3 -I -B tooling/acceptance/recovery_probes.py CLI RUN` رمز 0 في 05:33:12 UTC بعد 254.832 ثانية. نُفذت 31/31 دون إخفاق حالة.
3. المشغّل مثبت بالبصمة `9ba930912eb2c84992891ad440fe905a962a43d0806b178fe8d04ecfed76798d` والحالات بالبصمة `cd85af9274df95a4608a1f0fa61bbbc127d782bcc887acf4d9d222ee1d7ae26d`. لا تغيّر فيهما طوال التجربة.
4. 1,437 استدعاءً منها 130 رفضاً و70 إعادة ناجحة مطابقة. ستة سباقات و34 هدف تحقق و6 مهل فعلية. استعادت قراءة أولى الحالتين عند حدّ التثبيت دون كتابة جانبية. ظل أول إخفاق للنسخة السابقة محفوظاً.
5. أفضى انقطاع تأكيد واحد إلى HOLD ثم ACTIVE بعد العزل والتأكيدين. أفضت ثلاثة إلى QUARANTINED ومنع محاولة رابعة. لم تُمنح ميزانية تحقق جديدة بسبب تغير الجيل.
6. أعدت التحقق من التتبعات وGit خارج المشغّل بالوضعين العادي والمحسّن. تطابقت الأدلة و357 قراءة للتاريخ و614 لقطة قابلة للمقارنة؛ تسع لقطات لاحقة لم يقابلها تاريخ تالٍ. التقطت الفحوص خمسة تحريفات مصطنعة.
7. بصمة الملخص `f7e24d24265a3518b65940c695d30999fffc7b0dfbf3a019696ca7d23b348769`، بيان خاص من 58 ملفاً `1d150c324223e143f13de53235c2522bc3b90b208e987c5d9c688d8400b0cad0`. أعيد فحص البيانين السابقين كذلك.
8. أبلغ Prime بخلل مستقل عند فقد كائنات من أساس Git مع بقاء اسم المرجع. يملكه Worker 1 اختبارياً؛ لا تغطيه مجموعتي ولا يستنتج حله من النتيجة. لا قبول لتشغيل غير مراقب أو بيانات المنتج.
9. الرجوع إلى الأب المحفوظ والوثائق الأصلية إذا لزم، مع إبقاء كل مجلد أدلة مستقلاً. لا دفع أو دمج أو نقل ملفات خاصة من طرف العامل.
10. طلب Prime تجميد W02-R-02 الآن قبل إعادة المجموعة نفسها على عينة جديدة. أرسل مرجع الحفظ للمزامنة، ثم أعيد التحقق من عقد وشجرة الإحالة التالية قبل إسنادها للمراجعة.

## W02-R-QA-07 • 2026-12-13T05:35:51Z • استئناف التجربة على إغلاق مصدر Git

1. Worker 2 / QA، ‏W02-R-03، ‏NFR-09 وS01. راجعت AGENTS والفهرس والقرارات والحالة ودليل التشغيل والحماية والقبول والذاكرة وآخر تسليم. ثبّت Prime استمرارية الحجز والهوية دون تغيير الدور.
2. حالة الفرع `checkpoint/w02-recovery` نظيفة قبل الاختبار عند `224f29a425182f725eaf31ece2316151293b89b3`، شجرة `e82f6bb3dc52ba96aa5f9b2bc2ae756febfb4c81`. فُحصت بصمتا المشغّل والحالات قبل التشغيل ولم أعدّل أيّاً منهما.
3. مدخل Prime المحلي `8fd4637699709bde7665007ed8b059a83e2ade01`، الشجرة `f560bdc919aa4f2ec04b048261f75b9ef5735e88`. أعدت استخراج مجلد المشرف وحده من Git في موقع خاص جديد دون تفحّص تنفيذه أو استيراده.
4. بصمة العقد `5056d81495b348b7f86a2b1e0cf5cd0142ab12534c44054c614c10656c261fdc`، وبصمة قائمة الملفات التسعة `e6eef693241632f2005a5fc0ad082374664c64dd9b7940300530a90bf5c11716`. التعديل 1.2 يُبقي الالتزامات السابقة ويشترط سلامة كائنات الأساس.
5. احتفظت بالبيانات الخاصة كاملة وفحصت البصمات السابقة 13 و41 و58 ملفاً دون تغيير أي جولة سابقة. يُمدد الحجز على التقرير وسجل QA فقط، وتتولد المخرجات خارج Git.
6. انطلق `python3 -I -B tooling/acceptance/recovery_probes.py CLI RUN` في 05:35:17 UTC على عينة جديدة. قاعدة الاختبار وGit مصطنعان لكل حالة، والغياب بعد البدء أو نقص الشاهد لا يعدّ نجاحاً.
7. تبقى دلالة 1.1 في مخطط ملخص المشغّل المجمد؛ تشغيله هنا لقياس عدم التراجع في تلك الحالات على التنفيذ ذي عقد 1.2. لا يضيف ذلك اختباراً لاختفاء كائنات Git؛ هذا نطاق Worker 1 المستقل.
8. أي اختلاف محتمل في رقم الفائز بالسباق يقتضي فحص المتنافسين وآثار الحجز والمراجعة معاً. لا يُعتمد تطابق الأعداد الإجمالية وحده ولا يستبدل نجاح جديد إخفاقاً سابقاً.
9. إذا تعذر إثبات الأصل أو ظهرت كتابة غير متوقعة تُحفظ النتائج ويُعلّق التسليم. نقطة الاستئناف نسخة W02-R-02 نفسها مع دليل تجربة جديد، لا تعديل على سجل اختبار قديم.
10. أقارن الترتيب والأثر مقابل W02-P-04 وأوثّق حدود المطابقة والنسخة المرجعية من Prime. لا رفع أو دمج أو استبدال للمراجعة المستقلة.

## W02-R-QA-08 • 2026-12-13T05:42:36Z • تسليم المؤلف بعد إعادة الاختبار على W02-P-05

1. Worker 2 / QA، ‏W02-R-03، ‏NFR-09 وS01. فرع `checkpoint/w02-recovery` من `224f29a425182f725eaf31ece2316151293b89b3`. أعدت فحص AGENTS والنطاق والأدلة. التغييرات الوحيدة دليل W02-recovery وسجل QA.
2. النسخة المنشورة للأداة `e6c3f54e377d86587d9a6869838c46d3243df7b9` مطابقة لشجرة الأصل المحلي. طابقت شجرة المشرف النسخة المرجعية `66056a8a07b6487cd29bb92c3c66ee409c546351`. تطابقت بصمات المدخلات التسعة والأداة والحالات قبل التشغيل وبعده.
3. نفّذت الأمر المثبّت في QA-07 مرة واحدة. انتهى 05:41:21 UTC بالرمز 0 بعد 363.981 ثانية، 31 مكتشفة و31 منفّذة و31 ناجحة دون تخطٍّ أو إخفاق حالة. أبطأ من الجولة السابقة دون عزل سببي. لا تعديل على الرمز أو تخفيف للتوقعات.
4. طابقت مخرجات 1,437 استدعاءً منها 130 رفضاً و70 إعادة طلب مستقرة. سجلت ستة سباقات و23 موافقة ورفض مراجعة واحداً و34 هدفاً، وبعد ثالث انقطاع للتأكيد عُزلت الوجهة. لم يتكرر الحجز حتى عند وجود ردّين للطلب ذاته.
5. أربعة تأكيدات جديدة و37 فحصاً جديداً (30 نجاحاً وإخفاق حسابي مقصود و6 مهل). حملت اللقطات والشواهد الـ664 بصمة سياسة واحدة متغيرة عن السابقة، دون إعادة استخدام أي من الشواهد المناظرة. لم يتغيّر ملف الدخول وحده، فلا يصلح لإثبات ثبات التنفيذ.
6. قارنت 357 قراءة تاريخ و623 لقطة بين الجولتين بعد عزل المتغيرات. أعدت المقارنة الحرفية للفاعل والمهمة والتسلسل والحقول الثابتة. فحصت 62 مستودع عينة بعد التجربتين، ولم تختلف أهداف Git أو تتغير المحتويات من الفحص نفسه.
7. بصمة ملخّص النتيجة `21783a1dcb96cf5b95f73124b8212a9bef942f3076fc2008778a748107097998`. البيان الخاص من 48 بنداً `af95572c5f831a4aa36e67177e5085e47cfede343cd6a5d69643422a2e0ffe22` يتضمن بيان 105 آثار `2f73f05d0a2b607b4de6a8670153414d3e61db537cb70c9d16ad92410cc730d1`.
8. تحققت من أول إخفاقين والبيانات الوسيطة على نحو منفصل. لا تُستبدل أدلة الجولة الأولى. الفرضيات السلبية عن فقد كائنات Git خارج المجموعة المثبتة؛ لا أدّعي التحقق من تقرير Worker 1 أو الموثوقية خارج المضيف.
9. الاستعادة من الأب المحفوظ عبر دليل فارغ جديد ومدخلات مطابقة. لا إعادة في مكان قديم أو دمج أو نقل مخرجات خاصة. عند الشك في أثر خارجي تُعلق الإعادة للمصالحة.
10. أرسل بصمة الحفظ إلى Prime لمزامنة الفرع. يحتاج Worker 1 لإعادة مستقلة ومثال جديد وفحص دليل الأداة قبل القرار. لا أعتمد عملي أو أبدأ مهمة أخرى دون إحالة صريحة.

## W02-R-QA-09 • 2026-12-13T06:18:02Z • استلام إعادة W02-R-04

1. Worker 2 / QA، ‏NFR-09 وS01. أغلقت المراجعة و[أرشفت سجلها](review.md) قبل تبديل الدور.
2. قرأت AGENTS وملخص التسليم والعقد 1.3 ودليل التحقق و§12.
3. `checkpoint/w02-recovery` من `29598ea0950b2422b9c001c7f15249ff96931562`؛ لا تغيير للأداة أو المشرف.
4. طابقت أداة R-03 المنشورة مع بطاقات التنفيذ السابقة؛ لا اختلاف.
5. طابقت 265 بنداً سابقاً، مع إبقاء أول إخفاقين ونتائجهما.
6. صدّرت المشغّل والحالات وملفات P-06 إلى دليلين جديدين منفصلين.
7. أدلة جديدة خارج Git لكل حالة. لا تدخل في عامل حقيقي أو شبكة.
8. أمر الإعادة `python3 -I -B tooling/acceptance/recovery_probes.py CLI RUN`.
9. أقارن التطابق والأثر والتغيرات مع P-05، لا أقبل اختفاء حالة أو إعادة استخدام شاهد.
10. الرجوع إلى الأصل عند الغموض، وحفظ الاختلاف وإبلاغ Prime. يراجع Worker 1.

## W02-R-QA-10 • 2026-12-13T06:25:01Z • التسليم إلى Prime وWorker 1

1. Worker 2 / QA، ‏W02-R-04، `checkpoint/w02-recovery` من `29598ea`؛ توثيق فقط.
2. أعدت الأمر المسجل أعلاه بنسختي `ebf1a405` و`e8e8c9b6` المنفصلتين؛ المدخلات مطابقة قبل وبعد.
3. 06:18:02–06:21:52 UTC. اكتُشفت ونُفذت ونجحت 31/31، صفر تخطٍّ، رمز 0. حُفظت نتيجة الجولة الأولى 26/28.
4. راجعت 1,437 استدعاء و357 قراءة تاريخ و623 لقطة و34 هدفاً؛ لم يتكرر شاهد فحص أو تأكيد من P-05.
5. أبقيت رفض المقارنة الحرفية: اختلفت إرشادات ثماني لقطات مع بقاء العزل، وتبدّل ترتيب فائزَي سباقين.
6. تحققت من أسباب الرفض الـ130 وكشفت أربعة بدائل BUSY وثلاثة تحريفات حالة إضافية.
7. ملخص SHA-256: `451018504e006b4210be152a738eda71e33062f0166880fd5b640dc41764cfc2`.
8. طابقت 83 بنداً و105 آثار إضافية. [الأمر والبصمات والفروق والقيود](../../evidence/W02-recovery.md). لا تعديل للأداة.
9. عند التعارض، احتفظ بالأصل وأعد من تصدير جديد لا من مجلد التجربة؛ سجّل أي إخفاق مستقل.
10. 2026-12-13T06:25:28Z • أبلغ Worker 1 قبول تحريفات في حدث المراجعة ورفض انتهاء الحجز ورفض السباق. يتطلب أي تصحيح حجزاً جديداً وإعادة مستقلة؛ ليست موافقة على المشرف.

## W02-R-QA-11 • 2026-12-13T06:27:00Z • استلام W02-R-05

1. Worker 2 / QA، S01 وNFR-09. إعادة مستقلة لاحقة لدى Worker 1.
2. `checkpoint/w02-recovery` من `e61ba5a3e73c36789a6b307bc0bf455185776335`، نظيف عند الاستلام.
3. قرأت AGENTS والذاكرة والتسليم وبنود المهمة 2 و7 و12 وعقد P-06 وإحالة R-R1a–d.
4. راجعت المشغّل والحالات، وتحققت من 83+105 بنداً من الأدلة السابقة دون كتابة عليها.
5. يقتصر التعديل على الملفين المذكورين وتقرير الأدلة وسجل QA.
6. ضوابط قبل التعديل: إعادة عرض الأجوبة المثبّتة ثم تغيير حقل محدد وكشف القبول الخاطئ.
7. الربط المطلوب: الحدث والمراجع والهدف والشاهد، السبب الدقيق، التأكيد بعد الاستعادة، ومخارج الانقطاع.
8. أعيد التشغيل من مدخل جديد على P-06 ولا ألمس نظاماً حياً أو أغيّر سلوك المشرف.
9. أحفظ الاختلاف الأول وما تبعه منفصلاً. أعود إلى التصدير السابق إذا التبست صحة النسخة.
10. الخطوة التالية: مقارنة الإسقاطات على الأداة قبل التصحيح وبعده وإبلاغ Prime عن النسخة المجمّدة.

## W02-R-QA-12 • 2026-12-13T06:31:08Z • قبل التعديل: إعادة إثبات القبول الخاطئ

1. Worker 2 / QA، W02-R-05، ‏NFR-09، `checkpoint/w02-recovery` من `e61ba5a`.
2. قرأْت إحالة Worker 1 الإضافية. وافق Prime على مساعد خامس في الحجز: `tooling/acceptance/recovery_assertions.py`.
3. شغّلت إسقاطات محلية بـ`python3 -I -B` على ردود R-04 الثابتة؛ لا طلب للمشرف في هذا الاختبار.
4. طابقت سجلّي المراجع: نجحت الضوابط الـ11، لكن 31 من 38 تحريفاً مرت خطأً.
5. توقّف أول فحص إضافي لأن بديل Git التجريبي لم يمثّل مرجع main؛ احتفظت بالخطأ وأضفت القراءة إلى البديل فقط.
6. في الإعادة المنفصلة قُبلت الحالات الأصلية الـ31، ورُفض 633 من 1,195 تحريفاً فقط. مرّ 562 خطأً.
7. تغطي التحريفات حقول الرد والحذف والزيادة والسبب والمخرج وتغيير تاريخ القرار وشاهد الاستعادة.
8. اخترت مطابقة البنية والسبب بدقة وربط ترتيب الأحداث بالطلبات المقبولة، لا بعدّ الأحداث من رد المشرف وحده.
9. يُرفض فشل قراءة الحالة الأولى بعد الانقطاع؛ لا تحويل إخفاق غامض إلى نجاح. لم أعدّل السلوك المستهدف.
10. التالي: تطبيق المدقّق وإعادة الإسقاطات والواجبات النهائية ثم تشغيل مستقل بمحرك P-06 المثبّت.

## W02-R-QA-13 • 2026-12-13T06:34:15Z • تجميد الأداة المصحّحة

1. Worker 2 / QA، W02-R-05، ‏NFR-09، الفرع نفسه من `e61ba5a`. قرأت أيضاً [قرار الإعادة](https://github.com/yamanradwan1-rgb/JIWAR/blob/2ef3c7d4c09d59cccc1588b86f44f59346f6353a/docs/autonomy/memory/worker-1/review.md).
2. أضفت `recovery_assertions.py` لتتبّع الكتابات المقبولة والتسلسل والبصمات وربط الإثبات بالقرار.
3. في `recovery_cases.py` حددت لكل رفض سببه وأزلت اعتبار تعذّر القراءة الأولى مساراً صالحاً.
4. في `recovery_probes.py` ثبّتُّ المخارج والرفض والفائز الفعلي، وألزمت بفحص آخر سجل غير مقروء قبل نجاح الحالة.
5. قُبلت الحالات الأصلية الـ31 في الإسقاط، ثم ضوابط المراجعة الـ11. رُفضت كل التحريفات الـ38، مقابل 7 فقط سابقاً.
6. تجميد الملفات الثلاثة عبر `git write-tree` و`git archive` من شجرة `02b43cf168d461aa629f90fc3712187e72c7bea8`، لا التزام إضافي.
7. بصمة قائمتها `8eb1d7707d5ce0db22dc0fe2235b6279cd6898dfa363a0b2f24e91c3d865beb3`. أبلغت Prime وWorker 1.
8. بدأ أمر القبول الأصلي 06:33:48 UTC في دليل جديد مقابل P-06. انعزل اختبار التحريفات الإضافي عن هذا التشغيل.
9. أحتفظ بكل إخفاق ولا أنقل نتيجة إسقاط إلى تشغيل حقيقي. التزامن والمراجعة ليسا صلاحية للمؤلف.
10. التالي: التحقق من آثار كل حالة ومقارنة التغطية والإسقاطات والأدلة؛ لا تجديد للنسخة دون إبلاغ Prime.

## W02-R-QA-14 • 2026-12-13T06:37:52Z • R-R2a مفتوح

1. Worker 2 / QA، W02-R-05، ‏NFR-09، الفرع نفسه من `e61ba5a`.
2. طابقت عناوين الإسقاطات الـ1,195 قبل التعديل وبعده؛ رفضتها جميعاً الآن وقُبلت الأصول الـ31.
3. أعدت لوحتَي R-R2a الإضافيتين من Worker 1 على الشجرة المجمّدة `02b43cf`.
4. قُبلت الأصول الأربعة ورُفض 11 من 20 تحريفاً؛ مرّ تسعة خطأً.
5. شملت أخطاء الإتاحة أثناء الختم أو الانتظار أو العزل، والحجز المنتهي أو المعاد، والوقت، وتعارض المسارات.
6. لم أرَ منح صلاحية غير صحيحة في التشغيل الحقيقي المكتمل حتى الآن. لا أعمّم على بقية الحالات.
7. أبلغت Prime وتم الاتفاق على حفظ النسخة الحالية كإعادة للتصحيح، لا تمريرها.
8. تبقى الملفات الثلاثة وأدلة التشغيل كما هي. لا دمج أو تعديل للمشرف.
9. مسودة التصحيح التالية خاصة منفصلة، ولا تنتقل إلى الفرع قبل تكليف جديد.
10. التالي: إتمام التشغيل وفحص آثاره وتسجيل الرفض المفتوح.

## W02-R-QA-15 • 2026-12-13T06:43:25Z • تسليم R-05 مع إبقاء الرفض

1. Worker 2 / QA، NFR-09، `checkpoint/w02-recovery` من `e61ba5a`، شجرة الأداة `02b43cf`.
2. الأمر نفسه على P-06، من 06:33:48 إلى 06:41:09 UTC. نجحت 31/31 دون تخطٍّ. الخروج 0.
3. راجعت 1,447 استدعاء و628 لقطة و362 تاريخاً و41 شاهداً و70 إعادة طلب؛ كل القراءات الأخيرة مرتبطة.
4. أعدت فحص الآثار خارج الأداة وبصمات ملفات التشغيل الثلاثة. لا تغيير في المشرف.
5. كشف ضبط النقل تحريفات النهايات الخمس ورجع 1، والأولى `05-dependencies`.
6. بديل CLI الناقص أرجع 1 و31 إخفاقاً متوقعاً، أولها `01-before-report`.
7. ملخص التجربة `d3351e7855cf955b13612540061e035290b52eb32470200f32db2e215df539be`.
8. [فهرس 84 بنداً و105 آثار و173 ملف ضبط](../../evidence/W02-recovery.md). بقيت المحاولات السابقة محفوظة.
9. ردّ R-R2a قائم: تسعة تحريفات لم تُكتشف. لا ادعاء بمنح خاطئ فعلي، ولا نقل لنتيجة المسودة.
10. سلّمت نقطة العودة إلى Prime. لا تعديل إضافياً قبل حجز مستقل ومعاودة التحقق عند Worker 1.
