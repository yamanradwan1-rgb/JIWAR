# worker-2 — تجربة المستخدم

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد worker-2 عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً المسارات والحالات واللغات والأجهزة وأدلة المقارنة البصرية. وجود الملف لا يعني أن الإيجنت انطلق.

## Current handoff

- 2026-12-13T04:33:03Z • W01-FE • Worker 2 / frontend • تسليم الخطط الخمس للمراجعة. Prime هو المراجع المستقل.
- الفرع `checkpoint/w01-frontend`، نقطة الاستعادة السابقة `ba4a9f3a5afd6605cdbaaf52f5cb1988ce14c02d`. الحالة المرجعية [قرار الجرد](https://github.com/yamanradwan1-rgb/JIWAR/blob/3b0f7c619a0a49b36e255917a09324a16dcb7c35/docs/autonomy/14-status.md) لا حالة W00 التاريخية على هذا الفرع.
- النطاق: [S04](../../plans/S04.md)، [S10](../../plans/S10.md)، [S14](../../plans/S14.md)، [S15](../../plans/S15.md)، [S19](../../plans/S19.md) وهذا السجل فقط. لا تعديل للمنتج أو إعدادات أو نشر.
- التالي: يتحقق Prime من الخطط والأدلة وينسّق المزامنة وتحرير الحجز.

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

## W00-FE-FRONTEND-04 • 2026-12-13T03:19:07Z • resume and review

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend`; resumed at clean WIP-1 above. Base unchanged. Prime retained responsibility for review.
2. Re-read AGENTS.md, decisions, status, handoff, role records, roadmap, requirements, verification, safety and relevant study cards. Rechecked visual sampling targets, build digest, selected browser engines and the read-only scope for early study research.
3. Only assigned role notes at this step. The WIP report and tracked application, config and test sources remain unchanged.
4. W00-FE remains the sole reservation. Prime permits private read-only study research while tests run; this does not open W01 or authorize any hosting.
5. `git status --short --branch`, `git rev-parse HEAD` and a relative link check passed. Correction to entry 03: WIP-1 has **32**, not 30, relative link occurrences: 24 in the report and 4 in each role record. All resolve.
6. The original 270-case run remains active. No new run, final totals or first-run reclassification yet.
7. Prime independently checked the route inventory, fallback browser hash and discovery digest and flagged the count above. This is preliminary review only.
8. No shared Preview, publication or mutable server data. Recover at WIP-1; retain first-run evidence privately.
9. Remote synchronization is Prime's responsibility. No assumptions about CI, durable storage, licensing, device validation or operational behavior.
10. Compare actual browser UI and interactions from the canonical output without changing the underlying tests. Return the result to Prime; keep this reservation until review.

## W00-FE-FRONTEND-05 • 2026-12-13T03:31:50Z • characterization in progress

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend`, after WIP-1, same audited base.
2. Reviewed the original browser screenshots for native Arabic dark dining at 320 px, Arabic cashier at 390 px, Arabic dark hotel requests and framed guest home, English mobile towel confirmation and the English 320 px showcase.
3. Updated [the report](../../evidence/W00-frontend.md) and both role records, still uncommitted. Research notes for future study assignments remain private and non-authoritative.
4. Recorded fallback contrast, word break, phone header and receipt observations; distinguish fixed bar capture from live focus obstruction. Measured file sizes across the 112 canonical dist files with Python gzip level 6.
5. `npm ci --offline --no-audit --no-fund` in two new disposable exports installed 182 packages each. Both matched 258/258 source blob IDs and the previous 270-case list digest. JSON discovery supplied 270 unique name/ID pairs. Loopback browser smoke verified Chromium 158.0.8127.0 without the hide-scrollbars flag.
6. Broken hero and dark secondary fallback are visible at 320 px. Missing approved assets remain the pre-existing dependency. No comparison against an earlier adequate screenshot set exists.
7. Prime reserved the separate link census and reported unchanged build and discovery hashes on the combined docs tree. This is neither suite acceptance nor an independent review of the final report.
8. No shared Preview or operational data. Recover at WIP-1, verify the original run has finished before another launch on the same port.
9. Shared host load varies. Do not merge or discard first-run failures after a repeat; no real-device, historical or cloud CI acceptance.
10. Sample eleven viewports on each of six primary destinations in Chromium and two on the supplemental routes, then verify the independent-context towel flow and focus. Prime reviews. Keep assignment until handoff.

## W00-FE-FRONTEND-06 • 2026-12-13T03:36:34Z • WIP-2

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend`. WIP-1 anchor above; original application SHA unchanged.
2. Reconciled all 16 specs and 270 unique names, IDs and line numbers with the original discovery, including direct reads of the three photo failure locations and the scrollbar launch override.
3. Updated [the report](../../evidence/W00-frontend.md) and role records only. The original exported application still matches 258/258 source blobs.
4. Separate runner dispositions from failure causes. The reduced-motion case fails on the initial showcase image assertion, so is a photo failure, not proof that reduced motion is broken.
5. Run-01, command in report, 03:08:05–03:35:50Z, 1,661.7 s runner duration, exit 1. **270 attempted, 237 passed, 33 unexpected, 0 skipped, 0 retried.** Of these 258 entered test bodies, with 21 failures; 12 blocked at launch.
6. Inspected all 33 original failure traces. Ten image/decode failures matched HTML responses for absent private media; six test and five assertion deadlines are separate. Preserved 21 runner screenshots and 377 legacy PNGs privately. Raw report SHA-256 `71483937e3dd69c649cbe1fc501a5d63ba22c6b981e645847740b8cf667a38e1`.
7. Sent classification and evidence references for Prime's verification. No new regression inferred and no independent sign-off yet.
8. WIP-2 is for Prime to synchronize. No changes to Preview, deployment or product. Recover from the original SHA with separate clean exports and verify IDs before comparing.
9. Run-02 started at 03:36:04Z with one process; run-03 and supplemental coverage pending. Do not add a repeat to the discovery denominator or represent the original as passing.
10. Use the 112-file canonical build for the separate native/frame, color, locale and focus sample. Inspect live occlusion before classifying fixed-bar screenshots. Keep manual reservation until handoff.

## W00-FE-FRONTEND-07 • 2026-12-13T03:42:30Z • targeted repeat

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend`, WIP-2 `707863d41e01e60c90f42465e7222e36459d3113`, unchanged application and test SHA.
2. With Prime’s visual observations, checked the item image mapping and image components against the 320 px dark Arabic menu and the artwork itself.
3. Added the confirmed menu content mismatch to the [audit](../../evidence/W00-frontend.md). No product edits. Only the assigned report and two role records changed.
4. The two drink tiles both map to the same coffee table image. Water is deliberately assigned an abstract coastal SVG. Both files are present; neither is an excluded property photo.
5. Run-02: `npm run test:e2e` with the same launcher, one process and 21 selected cases, 03:36:04–03:41:31Z, runner 325.4 s, exit 1. Ten passed, 11 failed, no skips or launch blocks. JSON SHA-256 `58d1fb491607b5b7298f4b25cb1a8761795f1ed5fbb2b89043a7927aabbace6d`.
6. All 10 photo failures repeated; the remaining timeout was on the hotel dashboard. Retained 11 traces and 11 screenshots plus 54 legacy PNG files privately. Ten other timing cases passed on repeat.
7. Prime independently reconciled the 270 original cases and evidence counts and is assigned the compiled-build comparison. No product acceptance.
8. Recovery point WIP-2, originals intact. Run-03 uses its own loopback browser server with the 158 executable and verified absence of the hide-scrollbars flag. No external access or shared Preview.
9. Run-03, visual matrix, real devices and independent review are not yet verified. Prime approved an additional two-page same-context clock observation with an isolated control.
10. Inspect the live menu asset paths and decode status, then the native/frame matrix and supplemental clock comparison. Ownership retained pending review.

## W00-FE-FRONTEND-08 • 2026-12-13T03:45:22Z • WIP-3

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend`. Rechecked WIP-2 and the current three-file diff; the audit target remains `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`.
2. Matched every remaining launch-blocked ID with its exact title and source location, verified browser digest and arguments, and checked all 258 original source blob IDs again.
3. Updated only [the report](../../evidence/W00-frontend.md) and both role records. No product, dependency, lockfile, fixture, pricing or test changes in the tree.
4. Use a separate browser connection only for the spec that overrides the executable, preserving the scrollbar arguments. The original full-run evidence remains authoritative.
5. Run-03, 03:41:34–03:44:48Z, `npm run test:e2e` with one process and the exact 12 test titles. 189.8 s, exit 0, 12 passed, no launch blocks, failures or skips. JSON SHA-256 `abb298402fe669066aae54a088e18a429da28c5e2dec95fcc262be6bb5753765`.
6. Every one of the 33 originally unexpected cases has a separate repeat outcome. No unexercised case remains due to the missing shell; the pinned 159 browser is still unverified.
7. Prime is checking the one repeated non-photo timeout independently against compiled output. No passing full-run or version substitution claim.
8. Browser and development servers for the original suite and both repeats have exited. No shared Preview. WIP-3 is local for Prime to synchronize.
9. Pending: standalone visual sample, independent review and any resulting corrections. Real devices and historical parity remain unavailable.
10. Compare rendered labels and media assets, focus, live menu and request flows on the checked build after Prime releases the test slot. Return the complete ledger to Prime. No new wave reservation.

## W00-FE-FRONTEND-09 • 2026-12-13T03:48:53Z • resumed sample

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend` at WIP-3 `433937ec3d60a51d2b88de17f4d8d6f93e878dff`. Same active assignment, current instructions and handoff reconciled; worktree clean before resumption.
2. Rechecked decisions, source/target, verification and review boundaries. The full suite and both diagnostics are preserved separately.
3. Only the [audit](../../evidence/W00-frontend.md) and the assigned role notes may change. Tests, fixtures and product source remain untouched.
4. Prime released the shared timing slot after the compiled-build comparison. His separate link crawl may overlap the sample. No performance claims.
5. Prime reports the exact brand case passed in 25,535 ms within 30,000 ms against the checked build. `node surface-matrix.cjs` started on Chromium 158 at 03:45:52Z with 112/112 file hashes checked; 272 viewport records at this checkpoint.
6. Inspected the first narrow Arabic captures. The showcase displays a broken image with alternative text. The guest promotion and merchant cards render independently of that background.
7. WIP-3 remains the local recovery point. Prime owns synchronization, independent report review and integration.
8. Temporary read-only loopback, synthetic data only; no shared Preview or deployment. Matrix and screenshots retained privately.
9. In progress; no physical-device or end-to-end production proof. Preserve the first-run failures.
10. Check responsive screenshots, menu image decodes and the guest/staff comparison; report defects rather than changing the product. No role or wave transition.

## W00-FE-FRONTEND-10 • 2026-12-13T03:52:46Z • Chromium observation

1. Worker 2 / frontend, W00-FE v1. Measured the compiled baseline under the existing single reservation on `checkpoint/w00-frontend` at `433937ec3d60a51d2b88de17f4d8d6f93e878dff`.
2. Rechecked RTL/LTR and theme changes across showcase, guest, staff, restaurant, cashier and merchant views plus campaign and dining screens. Reviewed the menu, property photo fallback, staff queue, confirmation wording and both campaign screenshots.
3. Changed only the assigned audit and worker records. No product code, tests, fixtures, database or configuration edits.
4. Do not count the matrix as extra tests, the original test run as a pass or unchanged fixtures as delivery. The same-context observation uses a distinct guest control.
5. Private `node surface-matrix.cjs chromium` sample 03:45:52–03:52:14Z; 328/328 cells, 32 captures, no omitted cells, 28 axe scans (9 incomplete), 146 keyboard stops sampled. Raw log SHA-256 `048ee0b2938d897137a295dbb9d2b72f194f2bcf5f194b28c05d6eb02001e718`.
6. The showcase retained two broken images at every sampled size and theme; the guest pool caption remained over a blank panel. Two drinks share a coffee photo, water uses the illustration. At 320 px the English occasion label splits. The same-context promotion stayed stale until reload.
7. Prime notified of the clock and Chromium evidence for independent verification; no acceptance or integration yet.
8. 112-file build unchanged, loopback only. WIP-3 remains the recovery point. No shared Preview.
9. Firefox and WebKit samples, 320 px settled-layout verification, target size and incomplete-rule triage pending; no real handset or field data.
10. Verify the narrow header with direct and rotated loads plus menu tap actionability, then inspect the other engines’ actual screenshots.

## W00-FE-FRONTEND-11 • 2026-12-13T03:59:57Z • W00-FE review handoff

1. Worker 2 / frontend, W00-FE v1 on `checkpoint/w00-frontend`, recovery point `433937ec3d60a51d2b88de17f4d8d6f93e878dff`. Checked all three browser ledgers, separate diagnostic records and the reviewer’s observations.
2. Reviewed the Arabic reset, WebKit color transitions, 320 px gift shortcuts, direct and resized headers, menu actions and guest vs staff results against the demo source and FR-04/06/11/21.
3. Only the [W00-FE audit](../../evidence/W00-frontend.md) and both assigned role records changed. No runtime, tests, dependencies, historical screenshots, fixture or database writes in the repository.
4. Keep first failures and supplemental evidence separate. Three Arabic reloads reverted to English as implemented, not as a future acceptance choice. The transient theme issue needs a motion-aware check, not a blanket Safari conclusion.
5. Private `bash matrix.sh` ended 03:57:07Z, exit 0. Firefox 159.0 and WebKit 27.2 each observed 48/48 planned cells in addition to Chromium’s 328. `bash w4-themes.sh` and `bash w4-followups.sh` ended 03:59:04Z, exit 0. All 124 evidence index entries hash-checked; manifest SHA-256 `991858493e1e79bea025e536188c76ec80fe0532917ed9c7ca462c09b5d73d8b`.
6. Every showcase cell had a broken image. The 320 px Arabic gift shortcut orphaned one letter; the header settled to three lines, not seven. The cashier subheading in reduced-motion WebKit briefly measured 1.11:1, recovering to 12.51:1. All six menu buttons passed trial-tap and hit checks twice.
7. Prime verified prior IDs and visual samples and flagged the Arabic reload and WebKit transition. Recorded source and controlled comparisons for review on `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. This is local evidence, not hosted CI.
8. All new test servers exited. The 112 compiled files verified before and after the probes. No shared Preview or deployment. Earlier evidence retained; revert only documentation via review if needed.
9. Pending reviewer decision, final integration validation and checkpoint synchronization by Prime. Pinned Chromium, Edge, real devices, assistive technology, approved photo rights, historic image parity and operational acceptance remain open.
10. Prime to compare the report and its private manifest against the integrated candidate and record review. W00-FE is offered for release; await an explicit next reservation or corrections.

## W01-FE-01 • 2026-12-13T04:17:28Z • استلام التخطيط

1. استلمت من Prime بعد إغلاق W00 للجرد وحده وتحرير W00-I-R. تحققت من تسليم الواجهة والمراجعة ومن القرار والملحق وS02 والحجوزات عند `3b0f7c6`.
2. W01-FE على `checkpoint/w01-frontend`: استكمال الحقول الـ18 في كل بطاقة ضمن النطاق أعلاه. أعدت قراءة تعليمات المشروع، البند 11، بطاقات الدراسة وشروط المتطلبات والوثيقتين الأصليتين. المطلوب خطة قابلة للدحض، لا إقرار نتيجة مسبقة.
3. لا تعديلات في المنتج أو الاختبارات أو المعاينة. يقتصر التغيير الأول على هذا السجل. الملاحظات البحثية الخاصة تبقى خارج Git.
4. نفرّق بين القياس التاريخي، القرار الملزم، التجربة المقترحة والقرار المؤجل. لا يُورث نجاح بصري أو وظيفي من العرض.
5. `git status -sb` نظيف عند `9f52840`؛ تطابقت الشجرة `3f86335e5f4d78542f032d42ddf4f1684a8d0913` مع الالتزام المنشور `b484f4d5ced769444b7b842681921ae111fd6f25`. نجح `git switch --no-track -c checkpoint/w01-frontend b484f4d`. لا فروق بمصادر المنتج أو المدخلات المعتمدة.
6. لا فشل جديد أو إعادة اختبار للمنتج؛ تبقى حدود W00 والإخفاقات الأصلية قائمة.
7. المراجع Prime؛ أرفض غياب قرار مؤجل أو مرجع أصلي أو معيار رفض واسترداد، أو خلط تحقق الجرد بالجاهزية التشغيلية.
8. نقطة الرجوع شجرة الفرع المنشور عند البداية، يراجع أي تراجع محدود عن الوثائق دون مسح عمل أحدث. لا تغيير لبيانات أو خدمة.
9. لا تأكيد لدوام التخزين الخاص أو نشر معاينة أو سياسة تجارية. يقتصر التعليق على الجزء الذي يحتاج القرار.
10. إعداد S04 وS10 أولاً، ثم S14 وS15 وS19. يبقى الحجز اليدوي واحداً حتى التسليم. يراجع Prime ويرفع كل نقطة حفظ.

## W01-FE-02 • 2026-12-13T04:23:46Z • نقطة أولى: S04 وS10

1. W01-FE، فرع `checkpoint/w01-frontend`، نقطة أولى من الأساس المنشور `b484f4d5ced769444b7b842681921ae111fd6f25`. راجعت قرار W00 النهائي والتكليف وعقد القبول v1 المتاح للقراءة.
2. [S04](../../plans/S04.md): عنوان خاص واحد وإبقاء SHA الفعلي ظاهراً عند تعذر التحديث. [S10](../../plans/S10.md): إسناد مستقل عن القبول، انتقالات الخدمة وعهدة الوردية وTWL-001…018 عبر سياقات مستقلة.
3. التغيير محصور بالبطاقتين وهذا السجل. لا تغيير للمنتج أو الديمو أو الاختبارات. حالة البطاقتين PLANNED، لا نتائج تنفيذية.
4. أبقيت سؤال المزوّد والنقل مفتوحاً. افترضت أوقاتاً وكميات وحدوداً مختبرية قابلة للتغيير قبل التجربة؛ لا التزام فندقي أو تجاري. فرّقت بين مسودة جديدة مقصودة وإعادة المحاولة تحت مفتاح آخر.
5. Python 3.12.16 وGit 2.56.1، مدقق خاص للبطاقات و`git diff --check`: 36/36 حقلاً، 15/15 إحالة مطلوبة من FR وNFR عبر البطاقتين، وجميع معرّفات المناشف الـ18. تطابقت الروابط المحلية ومواضع Git الثابتة ومراجع المصادر المفتوحة في البحث.
6. أخطأت النسخة الأولى من فاحص المعرّفات مع واو العطف قبل NFR. صححت حدود النص اللاتيني وأعدت الفحص. رُفضت ثلاث عينات خاصة: إسقاط حقل ورابط مفقود وتعطيل حالة الاسترداد. لا فحص واجهة جديد في مهمة وثائق.
7. بصمتا SHA-256: S04 `8d8c5c408d01595039c64ebd62be27878ed4415765cba0155e29a9094fa1e903`، S10 `18a04016b1601a422e437ed39e86afc996c59e92016720d58d103148dfd5be9a`. المراجعة المستقلة والمزامنة لـPrime.
8. لا معاينة، لا تغيير إعدادات أو هوية، لا ترحيل. الاسترجاع بمراجعة الفرق المحدود مقابل الأساس لا إرجاع أعمال الآخرين.
9. لا دليل بعد على هوية معاينة أو استرداد مشترك أو طلب مناشف مُخزّن. ينتظر الأول W03 والآخر W11–13.
10. يستمر الحجز نفسه لتنظيم قياس الحملات والتجربة ثنائية اللغة والإضافات المعطّلة؛ لا بدء لمهمة ثانية.

## W01-FE-03 • 2026-12-13T04:33:03Z • تسليم الخطط الخمس للمراجعة

1. W01-FE على `checkpoint/w01-frontend`. أخبرني Prime بمزامنة النقطة الأولى؛ تحققت محلياً من تطابق شجرتي `ba4a9f3` و`7ca0bcd` بالبصمة `7d359a03971a1040fe9ce4159a69f829ab9f013a`. أبقيت الأصل المحلي كما هو.
2. قابلت الخطط الخمس مع عقد القبول v1 المنشور عند `1eb03944d09948737528a49e3a07157ef604b628` وبصمتي الوثيقتين. لا خلاف مع فصل العرض في S24. [S14](../../plans/S14.md) تميز الظهور والإسناد والتسليم، [S15](../../plans/S15.md) تعالج الهوية واللغة والتحول والذاكرة، و[S19](../../plans/S19.md) تفصل تسليم الهدية عن استعمال القسيمة وتبقي النواة مستقلة.
3. هذه النقطة تغيّر البطاقات الثلاث الأخيرة وهذا السجل فقط. التغيير الكامل منذ بداية الحجز محصور بالبطاقات الخمس وملف الدور. لا تغيير لاختبارات أو مصدر أو إعداد.
4. الحدود الرقمية تجارب مقترحة، لا حقوق أو ضمانات: عتبة مشاهدة، نافذة إسناد، ميزانية عرض وتجربة غلاف عام. تبقى الشبكة الخارجية مغلقة والهدايا مستقلة والمال مؤجلاً. لا تخزين مطلوب لمعاملات غير متصلة.
5. مدقق Python 3.12.16 خاص و`git diff --check`: تطابق 90/90 حقلاً و36/36 علاقة دراسة بمتطلب مباشر، فئات السماح والرفض والتزامن والاسترداد، TWL-001…018 بالترتيب، OP-01…13 وBIZ-01…08، الرحلات الخمس وملفات التفعيل الأربعة. فُحصت أهداف الروابط محلياً وفي كائنات Git وطوبقت 26 وجهة أولية فريدة مع سجل مراجعة المصادر.
6. صححت في الفاحص احتساب العناوين الفرعية وقراءة اسم الملف الافتراضي قبل توثيق النتائج. أعادت مراجعة الأمثلة، لا المنتج، نسبة النقر 2/3، التحويل 2/3 ثم 1/3، وقيمة 12,000 ومتوسط 6,000 وخصومات 1,000 فلس. تطابق حساب التباين من الألوان المقاسة 1.11:1 ثم 12.51:1. رُفضت سبعة أمثلة مضادة للبنية والحساب.
7. مرجع خاص من 12 ملفاً ببصمة بيان SHA-256 `f28008d5259c559387241e29930c5113c04899c712c954d967a015a9d17558b6`. يُراجع Prime صلة الأدلة بالخطط ومحتواها مستقلاً. لم يُنفذ اختبار منتج أو CI جديد في هذه المهمة.
8. لا نشر أو إنشاء معاينة أو اتصال بشريك أو معاملة. لا حاجة لترحيل بيانات. الرجوع بمراجعة الفرق عن النقطة السابقة دون مسح عمل أحدث.
9. تظل الكروت PLANNED. قرارات الأجهزة والأصل البصري ومدة التفضيل والإذن والتشغيل والشراكات والقياس الميداني تتطلب بواباتها المذكورة، ولا يثبتها تحقق المستند.
10. تسليم W01-FE للمراجعة والمزامنة عبر Prime. الحجز معروض للتحرير عند الإقرار. لا مراجعة مستقلة لبطاقات الخادم قبل حجز منفصل والتحقق من رأسها وفتح ملف دور المراجع.

## G2-W04-FE-PREP · 2026-12-13T12:20:27Z · استلام تحضير الواجهة

1. Worker 2 / frontend · تكليف تحضيري من Prime على `recovery/g2-worker2-preview` من `f7c7175` بعد تسليم G2-W03-V-B. لا انتقال إلى تنفيذ W04 ولا افتراض قبول W03.
2. أعدت قراءة التعليمات وسجل الواجهة وقرار الاحتفاظ بـReact ومسارات العرض، وأراجع S15 وS24 مع جرد W00 وعيب إعادة اللغة الموثق. لا تكرار للجرد أو تشغيل كامل للاختبارات.
3. الحجز لهذا السجل وحده وتحضير خاص خارج Git. التالي: تحديد أقل توصيف ثابت للمسارات واختيار اختبارات الحماية وخطة تصحيح ضيقة في المزوّد. لا تعديل للتطبيق أو اختباراته قبل حجز جديد على مرجع التكامل ومراجعة Prime.

## G2-W04-FE-PREP · 2026-12-13T12:24:25Z · تثبيت العيب قبل التغيير

1. Worker 2 / frontend، المراجع Prime، فرع الاستلام نفسه. أكد Prime نشر V-B عند `7e15a63504650a1bcc39eeee15668479677d6f4a`. لم أعد الجرد؛ لم تختلف ملفات التطبيق والاختبارات والقفل وإعداد Playwright عن `f3ab5182`.
2. مرجع التوصيف [عرض W00](../../evidence/W00-frontend.md) و[حدود المصدر](https://github.com/yamanradwan1-rgb/JIWAR/blob/e393e962dfff73f2e162c8b6c2e292e3445d0b73/docs/autonomy/evidence/W00-architecture.md). يبقى تركيب العرض واختبار عدم وصول ملاحظة المناشف إلى الفندق منفصلين عن المسار الحقيقي وفق [S24](https://github.com/yamanradwan1-rgb/JIWAR/blob/e393e962dfff73f2e162c8b6c2e292e3445d0b73/docs/autonomy/plans/S24.md). لا استيراد لمنشئ العرض أو بياناته كبديل عند تعذّر خدمة فعلية.
3. الحد الأدنى عند فصل المزوّد: الحفاظ على `/`، `/guest/home`، `/hotel/requests`، `/restaurant`، `/restaurant/cashier` و`/merchant`، مع `/guest/services` وتفاصيل المناشف و`/guest/dining` وطلبات الفندق. نقارن العناوين وlang/dir والثيم والفائض ≤2px، وتعاقب التنقل والإطار والعودة دون فقد المسودة داخل الرحلة أو نقلها لعقار آخر. نراجع الإنجليزية والعربية والفاتح والداكن على 390×844 و1440×900؛ لا ننسب كل التركيبات للاختبارات الموجودة.
4. قائمة الحماية السريعة من جرد الـ270 بلا تبديل للتوقعات: تحت `tests/e2e/*.spec.ts`، الأسماء والأسطر هي `theme:3,31`، `guest-device:205,239,260,308,327`، `journeys:21,44,90,126`، `presentation-experience:54,129`، `catalog-consistency:18`، `legal-footer:8`، `phase01:151` ومعه السطران 84 و94 للمسارات الثلاثة `/guest/services` و`/guest/dining` و`/hotel/requests` فقط. القوائم المعممة بكل حالاتها إلا قيد المسارات المذكور.
5. `playwright test --list --test-list "$LIST"` اختار **33 حالة من 7 ملفات** مطابقة سطراً بسطر من جرد `bae847f4…010d`. بصمة سطور القائمة بالمسافات الأصلية وLF دون العنوان والخاتمة `cd748b42102a96f137fad06f7f15573d8953e3694212f0a3fdf425f552f4d522`. هذا تحقق اختيار فقط؛ لا يغني عن تشغيل الأصل كاملاً لاحقاً أو حل عيوب الصور.
6. **RED مستقل**: على 112 ملفاً مطابقاً قبل وبعد، عبر Playwright 1.65.1 وChromium 158.0.8127.0، من دون مستمع وعبر قراءة محلية معترضة. `playwright test -c "$PRIVATE_PROBE" --workers=1 --retries=0 --reporter=list,json`، 12:23:38 UTC، 26.3 ث، خروج 1 بلا تخطٍّ. فشلت 3 حالات في سطر اللغة فقط: بعد اختيار العربية والداكن ثم فتح المناشف من الكتالوج وإعادة الصفحة عاد المستند إلى EN/LTR على 390×844 و1440×900 وعند اختيار الإطار في الثاني. هذه أبعاد محاكاة لا أجهزة حقيقية. احتفظ المسار والثيم بقيمهما وزالت المسودة غير المرسلة. نجحت حالتا التبويب المنفصل والدخول المباشر، والرجوع من عقار عرض مؤقت للعقار الافتراضي عند التحميل. بصمة JSON الخاصة `a3538b91c53952f95651b1ea32dddf7fde9ae332c8eaa62dc0674fd882bd189e`.
7. السبب: `UIProvider` يهيّئ اللغة دوماً بـ`en`؛ الإطار يعكسها كما هي. الثيم مستقل. إضافة مفتاح تخزين شامل قد تنقل الاختيار إلى زيارة مستقلة وتخرق عقود التخزين الفارغ في `journeys:44` و`guest-device:260` وبدء الانتقال المباشر بالإنجليزية في `catalog-consistency:18` و`journeys:90`.
8. بعد الإذن فقط: اختبار مستقل مضاف لا يستبدل أي حالة. في [المزوّد](../../../../src/app/providers.tsx) نقيّد تفضيل العرض غير المخوِّل بمؤشر اللغة العربية في **مدخلة السجل الحالية** على العقار الافتراضي فقط. تُستعاد اللغة عند إعادة المدخلة ذاتها؛ تبقى التغييرات الحية داخل التطبيق ويُحدّث المؤشر على تبدّل المدخلة. لا إضافة عنوان أو مدخلة أو بيانات إقامة أو مسوّدة، ولا تغيير لحالة الموجّه أو آلية الثيم. يُمحى المؤشر مع اختيار الإنجليزية أو عقار مؤقت. عند تعذّر القراءة أو الكتابة نستبقي التفاعل ونعود لافتراضي آمن عند التحميل.
9. التحقق اللاحق: إعادة الحالات الخمس، واختبار زرّي الرجوع والتقدم وبيانات الموجّه، ثم القائمة السريعة والأصل كما هما، ومقارنة العرض. يبقى `tooling/preview/browser.mjs` تشخيصاً تاريخياً يتوقع العيب على `f3ab5182` ولا يجوز استعماله لإجبار نسخة جديدة على إعادة العيب. لا تغيير في مراجع الصور أو حالات W00 الفاشلة. لا ادعاء قبول FR-21؛ استعادة جلسة فعلية تتطلب تحقق الهوية والإبطال في W10 وW25 وفق [S15](../../plans/S15.md).
10. التغيير الوحيد هنا هذا السجل. التحضير الخاص محفوظ منفصلاً. سلّمتُ إلى Prime لتثبيت الفرع والتكليف من مرجع التكامل بعد مراجعة W03. عند تراجع المسارات نوقف اعتماد التعديل ونقارن بالتطبيق المجمّد، لا نستبدل الواقع بعينة.

## G2-W04-FE · 2026-12-13T12:28:43Z · استلام تصحيح محدود

1. Worker 2 / frontend، المراجع Prime. استلمتُ تصحيح استعادة لغة العرض فقط بعد مراجعة العمل المحلي السابق. لا إقرار باكتمال W03 المستضاف أو قبول وتشغيل W04.
2. طابقت GitHub والشجرتين محلياً: أنشأتُ `recovery/g2-w04-frontend` من `45d95b193089a09f83bb698d6ea3d04a26545f10` وبدأتُ دمج `781122a94de259aa4a296bea349f8ebc8b4ec64a` دون التزام في هذه المرحلة. قاعدة الدمج `7e15a635` وفرق التحضير لهذا السجل وحده (+19) بلا تعارض.
3. تبقى المعاينة التاريخية مثبتة على `f3ab5182`. النطاق هنا مزوّد العرض، اختبار إضافي دون تغيير الـ270، هذا السجل وإثبات محدود. التحقق على تصدير مستقل ومخبأ خاص. أُبقي أول فشل، وأوقف ترقية النسخة عند تراجع سلوك قائم؛ الرجوع بمراجعة فرق التصحيح وحده عن الأصل المدمج.

## G2-W04-FE-RED · 2026-12-13T12:30:52Z · التحقق من سبب التراجع

1. تحققت من تثبيت 182 حزمة دون شبكة أو سكربتات تثبيت. نبه npm إلى تقادم ESLint المقفول دون تغيير الإصدارات. تعرّف Playwright مجدداً على 270 حالة بالبصمة الأصلية، ثم 276 مع الحالات الست المضافة، بلا تغيير في الأسطر الأصلية.
2. نجح فحص النوع المنفصل للملف المضاف. على تصدير التطوير قبل التصحيح أعاد Playwright بست حالات وعامل واحد دون إعادة، 4 إخفاقات ونجاحَي عزل في 41.3 ث. تأكد فقدان العربية بعد التحميل في الهاتف وسطح المكتب والإطار، وكذلك بعد العودة والتقدم في المراجعة. بُرهِن الحفاظ على بيانات الموجّه قبل التحميل. بصمة إخراج JSON `9d10b87c98f5eb42cf4490ee48bcc63d2c22cd0f4f4f2d9176b4dbad1ec10018`.
3. التالي: تصحيح المزوّد وحده ثم إعادة الحالات ذاتها وقياس مسارات العرض القائمة دون تعديل اختبار قديم. يحتفظ Prime بالتكامل والمراجعة والتمرير الموحّد.

## G2-W04-FE · 2026-12-13T12:36:42Z · تصحيح أول وملاحظة زمن المعاينة

1. غيّرت المزوّد في نطاق العرض. على نسخة التطوير نجحت الحالات الست (22.5 ث) والـ33 القائمة دون تعديل أو إعادة (3.1 د)، وعلى بناء معزول نظيف نجحت الست (17.9 ث) وفحوص النوع والتنسيق وفحص أنواع ملفات الاختبار الـ17. بصمة قائمة مخرجات البناء الـ112 هي `0f86454f8cf19f700084735bc73b63a991e408fe42f55789cdbbca512019832c`. أُغلق المستمعان بعد الفحص.
2. لم أرفع النتيجة إلى قبول. أخفقت مقارنة جديدة لصفحة المناشف على 390×844 بعد ضبط ساعة المعاينة وإعادة التحميل: عاد النص للإنجليزية. قابلت الاختيار والتحميل والدخول الجديد بالساعة الفعلية ثم المثبتة في السياق نفسه. في الحالة الثانية بقي مؤشر اللغة ومعرّف التحميل عند البدء، لكن غابت مدخلات Navigation Timing، بينما سجّلت Navigation Activation التحميل وتميّز عن الدخول الجديد. بصمة سجل التجربة المصغّرة `ad47d33d82a708aa574b06f638e40d5598ac7503fc504847980000a23e6a8797`.
3. وافق Prime على حالة سابعة جديدة وعلى مراجعة الأصل بعد الدمج من جانبه. التالي: إعادة الفشل وحفظه، الاحتكام إلى دلالة تفعيل المستند القياسية عند غياب سجل التوقيت ثم تشغيل السبعة في التطوير والبناء وإكمال المقارنة المرئية دون أي استثناء خاص بالاختبارات.

## G2-W04-FE · 2026-12-13T12:41:11Z · تسليم للمراجعة المستقلة

1. فشل اختبار الساعة المثبتة وحده كما توقعت المقارنة ثم صححتُ قراءة نوع التفعيل القياسي عند غياب أثر التوقيت. لا استثناء مخصص للاختبار ولا تخزين جديد أو تغيير على الموجّه أو الثيم. بقيت مؤشرات الارتباط والحمولة والرجوع ودخول الفندق الآخر سليمة في نطاق الاختبارات.
2. في النسخة النهائية لهذا الحجز نجح `npm ci` المعزول من القفل وفحوص النوع والتنسيق والبناء وفحص نوع مواصفات المتصفح. تطابقت الحالات القديمة الـ270 وأصبح الجرد 277 في 17 ملفاً. نجحت 7/7 في التطوير و7/7 على البناء، دون تخطٍّ أو إعادة. مخرجات البناء الـ112 مُراجعة، والمستمعان مغلقان. [الأوامر والبصمات وأول فشل والقيود](../../evidence/W04-frontend.md).
3. على 44 زوجاً من صور صفحة المناشف بعد ضبط الساعة لم تتغير لغة أو جهة أو ثيم ولم يظهر فائض أفقي. تستمر ملاحظة التفاف كلمة المدينة عند عرض 320 بالإنجليزية في الأصل والمرشح؛ ولا تزال الصور الخاصة مستبعدة. لم أعدّل CSS أو أتجاوز تكليف اللغة. لا اعتماد أجهزة حقيقية أو نشر.
4. الملفات: `src/app/providers.tsx`، اختبار `tests/e2e/locale-reload.spec.ts` المضاف، هذا السجل ودليل الواجهة. عهدة التحقق المستقل والتشغيل الموحّد والنشر المرجعي لدى Prime. لا عملية أو مستمع متبقياً من هذا الفحص، ولا تغيير في اختبار W03 المثبّت. حدّ الرجوع هو مزوّد الأصل الأول مع إبقاء الأدلة.
5. التالي بعد التسليم: بتكليف Prime تحضير خاص للحد الأدنى لعميل عقد الطلب على `7083d78`، قراءة فقط للمستودع، دون خدمة أو اتصال أو كتابة أو افتراض دمج العقد.

## G2-W04-CLIENT · 2026-12-13T12:48:09Z · استلام حدّ العميل

1. Worker 2 / الواجهة، المراجع Prime. فحصت التكليف الحالي والتعليمات وS05 وS24 وFR-04 وTWL-001…018. يظل اختبار العرض بلا كتابة منفصلاً عن الإرسال الحقيقي. هذا حجز لعميل عقد فقط؛ لا توصيل للشاشة أو الشبكة أو تشغيل فندقي.
2. طابقت دور الواجهة المنشور `2ee9ebbc1c55015eab03fc9120e5c965f18271f2` بشجرتي المحلية، وتحضيري الخاص بعقد `7083d78de3f29115ca418aa09e4ce6a1f3bc627d`، ثم جلبت مرجعي التنفيذ من GitHub. بدأ `recovery/g2-w04-client` من `213efdf9e44fb9e0db8a327fa85f9bdb8031362f` بشجرة `284b4dfa82e6f24b3d7a50f04fd17dbbfca4907b`. دمجت مرجع الواجهة بـ`--no-ff --no-commit` بلا تعارض؛ طابقت المسارات الأربعة الأصلية ولم أغيّر تنفيذها.
3. نطاق التحرير: [عميل الإرسال](../../../../packages/api-client/src/service-request.ts) و[اختباره](../../../../tests/contracts/service-client.test.ts) وهذا السجل فقط. يتسلم العميل نية المراجعة وناقل الجلسة دون اختيار مزوّد أو اختراع صلاحية. المطلوب ألا يُحتسب إخفاق أو رد غريب تأكيداً، وأن تحفظ المحاولة التالية مفتاح النية نفسها.
4. في مختبر التحضير الخاص بدأت سبعة اختبارات بفشل غياب التنفيذ ثم كشفت الثامنة قبول مدخل غير صحيح. بعد التقييد نجحت 8/8 وفحصا أنواع المتصفح والعقد وتشغيل حزمة ذاكرة في Chromium دون محاولة شبكة. هذه ليست نتائج الشجرة بعد الدمج. التالي: التحقق من غياب الناقل صراحة، ثم فحص النسخة المتكاملة والمقارنة والرجوع بعزل العميل دون إسقاط أيّ من الأبوين.

## G2-W04-CLIENT · 2026-12-13T12:50:15Z · مرشح للمراجعة

1. حدّ العميل واجهة نقل واحدة محقونة حسب الجلسة. إعداد الأمر منقول بالقيم من الحقول العامة فقط، دون منحة أو قسم أو سعر أو هوية محلية. لا إرسال عند الإعداد، ولا طلبان لنقرتين متزامنتين، ولا إعادة تلقائية. عند الشك تبقى النتيجة غير محسومة وتعيد المحاولة الصريحة نفس النية. لا تُخزّن نتيجة تفويض أو إيصال؛ على الجهة المستدعية إسقاط المحاولة عند تبدل الجلسة أو المراجعة.
2. العائد المقبول مطابق تماماً للغلاف V1. مرجع غير فارغ بلا حشو، كمية مطابقة، عملة ثلاثية وحساب وحدات صغرى متسق مع الإيصال فقط، وليس تسعيراً من العميل. لا تُعد حالة الإيصال الأول حالة التنفيذ الراهنة. لا تصل ملاحظة أو حقل زائد إلى نجاح. ضابط غياب ناقل الجلسة أخفق أولاً (8/9)، ثم أصبح خطأ إعداد قبل الإرسال فنجحت 9/9. بصمة أول فشل لهذا الضابط `8c57cd6d5a92331ac8cffb1f7ff97160ce1bf49e1d1b16da062782cc7b960fc2`.
3. تصدير نظيف لشجرة الفحص `f3a24bd77d84cb21c159bc22347f03c710a7da89`، لا يختلف عنها التسليم إلا بهذا السجل. Node 24.24.0 وnpm 11.21.3، `npm ci --ignore-scripts --offline --no-fund --no-audit` من مخبأ محلي مطابق، 182 حزمة وتنبيه تقادم ESLint القائم. نجحت `npm run typecheck` و`npm run lint` و`npm run build` وفحص العميل والعقد الإضافي بأنواع المتصفح فقط وبـstrict وexactOptionalPropertyTypes وnoUncheckedIndexedAccess.
4. `npm run test:contracts` نجح 27/27 (18 خادم و9 عميل)؛ `npm run test:boundaries` نجح 34/34 بلا تخطٍّ والأثر 71 مصدراً، 340 ارتباطاً و288 وقت التشغيل و84 استثناءً قديماً، لا أخطاء. بصمتا السجلين `afa305b2612ac83e10387e372a047df745254378b0551bb1b2409aaef570257b` و`4ab8f873c508a1b0db0d1126c70c6636625305499dce3a09f4e0519e772a8d3f`.
5. `playwright test --list` طابق 277 حالة سطراً بسطر، لا تشغيلاً شاملاً هنا. طابقت مخرجات البناء الـ112 كلها مرشح الواجهة الموثّق؛ بصمة قائمتها `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`. لا يَستورد العرض هذا العميل ولا يختار مخزناً وهمياً عند فشل خدمة.
6. عزلت عميل المتصفح بـesbuild مرتين (browser، es2022، iife، minify)، فطابق الأثر 2,217 بايت و1,027 بعد gzip بمدخل تشغيل واحد بلا خادم أو عرض. في Chromium 158.0.8127.0 معزول أوصلت دالة الاختبار فقط إلى مدخل الخادم الفعلي مع مخزن اصطناعي في الذاكرة. أعادت مراجعة قديمة طلب مراجعة، وأنتجت نقرتان سجلّاً اصطناعياً واحداً وملاحظة ثنائية اللغة سليمة؛ أسقطت الرد بعد تكوُّنه فبدت المحاولتان غير محسومتين. أعادت المحاولة الصريحة الإيصال نفسه. أدى تبديل محتوى نفس المفتاح إلى تعارض، وسحب المنحة إلى رفض. لا طلب شبكة ولا خطأ صفحة. بصمة سجل التحقق الخاص `1f3662315873da8ceca461b38139b3755be7ef7319b20605738e944e6e3fc7e7`.
7. ليس هذا إثبات هوية أو عزل قاعدة أو بلاغ تسليم أو تحمل إعادة التشغيل أو تكاملاً مع واجهة نزيل وموظف. ما زال يلزم ناقل موثوق مربوط بالجلسة ومعالجة انتهاء صلاحيتها، مخزن دائم، واختبارات تشغيلية. لا استضافة أو نشر. أسلّم لـPrime للتدقيق والتكامل وإعادة الفحص؛ التراجع بعزل مساري العميل المضافين فقط مع صون سجل المراجعة والواجهة وعقد الخادم.

## G2-W06-UI · 2026-12-13T13:05:41Z · استلام عرض الجلسة

1. Worker 2، الواجهة؛ Prime مراجع مستقل. الحجز لهذا السجل وعقد عرض الجلسة وعميله واختباره فقط. انطلقت محلياً من `51ac6ad4d5597ca1de22c457fdcfe7eab65857ba` على `recovery/g2-w06-session-client` بعد التحقق من السلف المشترك `213efdf` مع مرشح W05 `fdaeba55` ومن تطابق شجرة العميل السابق. قرأت التعليمات والحالة وS05 وS07 وS09 وS24، ولا أغيّر هويّة حقيقية أو مسار العرض أو الموفّر.
2. سلّمت إلى Prime خارج الشيفرة قياسات W04: 48 تشغيل Chromium معزولاً على شاشتين وذراعين وأربع وجهات، وضابطا 320 بكسل. زيادة JS وCSS معاً بتقدير gzip لكل أصل 203 بايت للرئيسية و196 للخدمات والمناشف والفندق؛ لا طلب شيفرة إضافياً عند التحويل للعربية. استمر التفاف اسم المدينة بالإنجليزية عند 320 وبعض طلبات الصور الناقصة. لا قياس لأجهزة حقيقية أو نجاح كامل.
3. سبقت ذلك المهمة مراجعتان منفصلتان: أساس PostgreSQL عند `454480f4` (4/4 للمؤلف و4/4 مستقلة)، والتقاء العميل والعمل الخادمي في مختبر معزول عند تركيب `51ac6ad4` مع الأساس والملفات الستة المطابقة لاحقاً لـ`fdaeba55`. نجحت سبع مجموعات، منها فقد ردّين وإعادتان فعليّتان لتشغيل قاعدة البيانات وطلب بمفتاحين متزامنين. مرّرت JSON من المتصفح إلى مدخل الخادم عبر دالة اختبار، بمنح وعروض اصطناعية مقفلة لا HTTP حقيقياً أو جلسات مصادقة. بصمة السجل الخاص `bc58da17135311cd19ee2bef3947c6c634763f4b1b5b18648d0e0a785577bdde`.
4. هدف W06 هنا: إخفاء الحالة القديمة عند التحديث أو إنهاء الجلسة أو تبديلها، لا إقرار خروج عند فقد الرد، ولا خلط بين جمهور النزيل والموظف. اختبرت في نسخة خاصة؛ أخفق استيراد العميل قبل وجوده، ثم كشف اختبار الإعداد الغائب قبولاً غير صحيح (9/10). بعد تقييد التهيئة نجح 10/10. التالي فحص أثر النقل إلى المسار المحجوز بإعادة بناء نظيفة واختبار متصفح غير موصول. التراجع بعزل الملفات المضافة والاحتفاظ بالسجل.

## G2-W06-UI · 2026-12-13T13:07:12Z · تسليم للمراجعة

1. [غلاف V1](../../../../packages/contracts/src/session.ts) للعرض فقط، بلا مُعرّفات أو رموز أو صلاحيات. [العميل](../../../../packages/api-client/src/session.ts) مربوط بجمهور واحد وناقل محقون يطلب الفحص أو الخروج فقط. يَحجب الواجهة مؤقتاً عند الفحص؛ ويرفض الردود المخالفة والإضافات ولا يُظهر طلب تحقق إضافي للنزيل. وقت الانتهاء بالمللي ثانية استرشادي: يحجب عند القراءة، ولا يثبت هوية أو يمنح وقتاً إضافياً.
2. قبل تبديل الحساب يزيل المضيف البيانات الخاصة والأوامر المعلّقة ويفصل العميل القديم بـ`dispose`، ثم ينشئ عميلاً جديداً. حجب العرض محلياً ليس إنهاءً على الخادم. بعد طلب الخروج لا يُفتَح نفس العميل للفحص مجدداً، ولا يثبت الخروج إلا برد صريح. يمكن تكرار إنهاء غير مؤكد. تُقرأ الحالة الحالية بعد العملية ولا يعتمد المضيف نتيجة قديمة لإظهار معلومات خاصة.
3. في المختبر الخاص بقي فشل إعداد ناقل غائب ببصمة `1adbe58e51887f8be986e4ffc5d8ca3c301a254e98cfebf97e1125281a45119c`. بعد التصحيح تحققت من تصدير شجرة `89ed093364c79e364b200d8328c62be90079804b`، يختلف عنها التسليم بهذا السجل فقط. Node 24.24.0 وnpm 11.21.3، تثبيت نظيف من المخبأ بلا تشغيل سكربتات الاعتماديات، ثم typecheck وlint وbuild. نجحت [10 اختبارات جديدة](../../../../tests/contracts/session-client.test.ts) ضمن 37/37 للعقود و34/34 للحدود، دون إعادة أو تخطٍّ. ثَبَت جرد 277 حالة متصفح ومحتوى 112 ملف بناء بالبصمتين المثبتتين في [التكامل](../../evidence/W04-integrated.md)؛ هذا ليس إعادة تشغيل للحالات الـ277.
4. فحص خاص لـ108 ترتيبات (جمهوران، فحص أو خروج أو فصل، ثلاث نتائج أخيرة، ستة ترتيبات وصول) منع عودة عرض أقدم؛ بصمة برنامج الفحص `13042588c1f6e62da351d5526da2774b837e9634db907b6422ad3d2ce4d81723`. أعدتُ حزم مدخل العميل مرتين بأثر واحد 1,786 بايت و885 مع gzip. اختبرت سياقين معزولين في Chromium 158.0.8127.0، 15 حالة مرئية للعميل البرمجي في كل منهما، لا طلبات خارجية أو تعديل للتخزين أو URL أو history ولا أخطاء صفحة. المدخل مستند اعتراض خاص والناقل اصطناعي. بصمة السجل `87282ce3941d8accd6f68f0ae3d2a9d902d485d3c0bb5391bb8709e1cf4b9d07`.
5. لا صفحة دخول أو توصيل خادم أو موفّر أو إبطال حقيقي أو MFA هنا. التالي مراجعة Prime المستقلة والاختبار مجدداً على ناتج التكامل. عند إتاحة المضيف يجب مسح حالة العرض عند الخروج والخمول وتبدّل النطاق وإعادة فحصها عند الاستئناف دون تداول هوية الديمو، والتحقق من الإذن للخدمة على الخادم. لا عملية اختبار أو استضافة باقية.

## G2-W06-BOUNDARY · 2026-12-13T13:24:26Z · تسليم حدّ عرض الجلسة

1. الحجز من Prime على `55a0aca4b168c7b2fcee457cfd500c08bdabf16a`، ويتضمن عميل العرض المنشور `aafb578b`. على `recovery/g2-w06-session-boundary` حصراً: `packages/ui/src/session-boundary.{tsx,css}` و`session-host.ts` بجانبه، `tests/contracts/session-boundary.test.ts` وهذا الملحق. لا مدخل للديمو أو نسخة تطبيق جديدة ولا اعتماد على 004/005.
2. يمرر المضيف إلى `SessionBoundary` ناقلاً ثابتاً وجمهوراً ولغة ومظهراً ومبدّليهما. يحمل غلاف التطبيق تنسيقات جِوار الأساسية ويتولى `onClear` تنظيف أي حالة مؤقتة خارج الفرع المحمي. لا يظهر الأبناء إلا في حالة العرض الفعالة، وفتحتا `signedOut` و`stepUp` للواجهة العامة المسموح بها فقط. لا تُبدَّل هوية الناقل عند تغيير اللغة أو أثناء انتظار الخروج. عند تغيّر الحساب أو اكتمال دخول جديد يعاد تركيب الغلاف. يوقف الإخفاء عرض البيانات فوراً، ويعيد الرجوع فحص الجلسة. فقدان جواب الخروج يتيح إعادة محاولة الخروج فقط، ولا يُعد نجاحاً. عند تحديث الصفحة يلزم جواب الخادم مجدداً؛ لا تخزين محلي لحالة الهوية أو صلاحية محلية.
3. مرّر مثيل المقارنة الخاص النتيجة مباشرة وفشل في 4 من 5 سلوكيات. بعد الفصل نجحت الخمس. من تصدير نظيف بعد `npm ci --offline --ignore-scripts --no-fund --no-audit` نجح `npm run test:contracts` ‏43/43، و`test:boundaries` ‏34/34 بلا أخطاء على 78 ملفاً، و`typecheck` و`lint` و`build`. قائمة SHA-256 لملفات الديمو الـ112 بقيت `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`، والاكتشاف 277 حالة في 17 ملفاً لا إعادة تنفيذها.
4. Chromium 158.0.8127.0، ناقل اصطناعي في مختبر خاص بلا موقع مستضاف: 12 سياقاً بعروض 320/390/1440 واللغتين والمظهرين، وحالتا مؤقّت ولوحة مفاتيح (أدنى تباين مقاس للنص 5.36:1 وللتركيز 6.52:1)، وحالة فتحات مخصصة من تحدي الموظف إلى خروج غير مؤكد ثم إقرار، وتبديل النطاق تحت بناء عادي وStrictMode، وتحديث حقيقي وتنقّل خلفي باتجاه فحص جديد. المجموع 18 سياقاً، دون طلب خارجي أو تغيير للتخزين. أحداث التجميد في مصفوفة الإخفاء مصطنعة ولا تثبت أهلية BFCache. تمت معاينة عينات من 19 لقطة خاصة، بصمة قائمتها `a4856416753b3e42e412b14d8df7d5662c9f1eb4b7f4ec19ce550104b2b5801c`.
5. منفصلاً، في G2-W06-ID-UI-R على نسخة الهوية `d516ae62434776ba686a489b797952bb51dbb87e` وعميل العرض قبل الغلاف، مرّت ست مجموعات في PostgreSQL 17.12 ومتصفح معزول بهويات اختبار موثوقة على الخادم فقط: رفض النزيل حالياً، تحدي الموظف، حدّ الزمن، تعذّر تأكيد الخروج ثم إعادته، رد متأخر وسحب الصلاحية. لا موفّر أو جلسة مستخدم حقيقية أو HTTPS في هذا الدليل. التالي مراجعة Prime المستقلة ثم إعداد محرّر المنشأة الخاص حسب حجز W07، مع بقاء الدخول الحقيقي وتفويض الإجراءات على الخادم خارج هذه القطعة. انتهت الاختبارات ولا خدمة قائمة.

## G2-W07-OFFICE · 2026-12-13T13:41:41Z · تسليم محرّر إعدادات الفندق

1. انطلقت من `9cd0937873af065748ffadd155fe3db4da256405` بعد التحقّق من إدراج حدّ الجلسة المنشور `1aa895c3`، على `recovery/g2-w07-office`. الحجز لمحرّر الفندق في `apps/hotel-web`، واختبار `tests/contracts/property-office.test.ts` و[دليل الفحص](../../evidence/W07-office.md) وهذا الملحق فقط. Prime يراجع وينشر ويتولّى واجهة الخادم والبناء المنفصل.
2. حفظ إعدادات محتوى الفندق باللغتين وساعات الدوام واللون والعملة واللغة والتحويلة، مع فصل النسخة المحفوظة عن المطبّقة. يحدّد الخادم الفندق. تضارب النسخ يعرض النسخة التي أعادها الخادم ويسمح بنسخ المسودة دون الكتابة. لا إعادة إرسال تلقائية بعد فقدان الجواب. الاستعادة تتطلب مراجعة وتأكيداً، وتنتج نسخة جديدة.
3. المصدر النظيف: 51/51 لعقود السلوك، 34/34 للحدود، والأنواع والفحص الساكن والبناء سليمة. لم يتغيّر بناء الديمو. في مختبر HTTPS محلي منفصل أمام API المطابق لـ`8ea0edda` وPostgreSQL 17.12 وChromium 158، تحقّقت من نتائج 20 طلباً بينها سحب صلاحية محرّر أثناء الاستخدام، ومن 12 تخطيطاً، وفحصت حالات فشل إضافية باعتراض خاص مستقل. أصلحت فقدان إشعار الحفظ المؤكد عند تعذّر إعادة القراءة، ووضوح النسخة عند التضارب وإمكانية نسخ الحقول، وتركيز لوحة المفاتيح؛ نجحت إعادة الفحص.
4. الإثبات لا يشمل حسابات فعلية أو عرضاً جاهزاً للنزيل أو تسجيل دخول خارجي أو نشراً. انتهت العمليات الخاصة بالمحرّر. التالي مراجعة استضافة Prime في نسخة خاصة ثم مراجعة تفويض الموظفين W08 حسب الحجز. لا تكرّر جرد المشروع ولا تغيّر واجهة العرض التجريبي.


## G2-W09-RECEPTION · 2026-12-13T23:42:36Z · مسار الاستقبال اليدوي

1. استأنفت الحجز نفسه من سجلّ W07 المنشور `faaf81e7`، ومراجعة W08 الخاصة، وخطة الاستقبال وعقدها المحفوظين. راجعت قسمَي ٦ و٧ من وثيقتي المتطلبات، وS09 وFR-01 وFR-02 وFR-07. نقطة العمل `d39672fed4b629103dc9e9877c269315202850d2`، والفرع `recovery/g2-w09-reception`، ولا تغيير في العرض التجريبي أو قاعدة البيانات أو النقل الخادمي أو إعدادات البناء.
2. في `apps/hotel-web/src`: البحث عن الغرف وتسجيلها، الوصول الفوري والمجدول وتأكيده، التمديد والنقل والإنهاء واستبدال الرابط، بالعربية والإنجليزية وبالتوقيت العالمي UTC. قراءة الغرفتين بعد تعارض النقل أو فقدان الرد، وإعادة المحاولة اليدوية بالمعرّف نفسه فقط بعد تحقّق جديد. حُدّد رقم الغرفة فوق أزرارها بعد التحقق من غرفتين، وأزيل خيار إعادة المحاولة إذا تعذّرت قراءة أحدث.
3. [دليل الفحص](../../evidence/W09-reception-office.md) يميّز اختبار المتصفح عبر HTTPS وقاعدة مؤقتة عن اختبار النقل الاصطناعي. شمل الاختبار الممتد ٣٥ استدعاء استقبال و١٠ تغييرات مثبتة بسجل مستقل. أضيفت فحوص في ملفّي `tests/contracts/reception-office.test.ts` و`tests/office/reception.test.ts` لمجموعات العقود ورحلة النقل على التوالي. انتهت عمليات الاختبار. لا ادعاء بتفعيل دخول نزيل أو خدمة فندق حقيقية أو تشغيل معاينة مستضافة.
4. يتولّى Prime المراجعة والنشر. التالي بحجز مستقل: فحص بطاقة الغرفة والطباعة بعد إعادة التحقّق، ثم تنسيق تسليم صلاحية النزيل باستقلال عن رابط المكان. لا إعطاء صلاحية بسبب رقم الغرفة أو QR وحده، ولا تخزين للرموز السرّية أو إرسال خارجي.

## G2-W09-QR-FE · 2026-12-13T23:56:10Z · بطاقات الغرف

1. التسليم السابق للاستقبال منشور في `e7a26e3a`. بدأت بطاقة الغرفة من `3cfa4e30d1f0d59063324b7605e5e099ec7b7613` على `recovery/g2-w09-room-card-ui`. راجعت إصدار البطاقة من الخادم بشكل مستقل، ثم تحقّقت من تطابق مصادره مع النسخة المدمجة قبل نقل ملفات الواجهة الثمانية.
2. معاينة بطاقة الغرفة من مساحة الموظف، وفحص جديد للغرفة والصلاحية عند طلب الطباعة. لا تشمل الورقة سوى البطاقة ورقم الغرفة والتنبيه بالعربية والإنجليزية. لا بيانات نزيل ولا إثبات دخول. استبدال الرابط أو إلغاء صلاحية الموظف يمنع طباعة البطاقة القديمة.
3. [دليل البطاقة](../../evidence/W09-room-card.md) يميّز القراءة من بكسلات المتصفح ومخرجات PDF عن الاختبار الفعلي على هاتف وطابعة. نجح الفحص في ١٢ حالة واجهة، ونجحت قراءة الورقتين. طباعة الصفحة خارج الخطوة المعتمدة أظهرت ورقة فارغة. بعد ضياع الرد أو وصوله بعد تسجيل الخروج لم يُفتح حوار طباعة جديد.
4. يتولى Prime المراجعة والنشر. الخطوة التالية في حجز منفصل: تسليم رمز مؤقت لمرة واحدة بإثبات حضوري مستقل، والاستعلام عن حالة تسليم سابق وسحبه بالمرجع. واجهة النزيل ومساحة الخدمات لم تعتمدا بعد، ولا توزيع لبطاقات اختبارية أو تشغيل فعلي.

## G2-W09-HANDOVER-UI · 2026-12-14T00:03:04Z · تسليم الوصول في الاستقبال

1. حجز مستقل على `recovery/g2-w09-handover-ui` من نقطة بطاقة الغرفة المنشورة `85bba55c59dd7b0774bc661916b865cd262538ee`. بعد انقطاع قصير تأكدت من رجوع نفس مساحة العمل وملفات التجربة، ومن خلو الفرع السابق من تعديلات غير محفوظة. بقيت ملفات الخادم والإصدار التجريبي كما هي.
2. داخل الاستقبال: مراجعة التسليم، إظهار المرجع غير السرّي قبل الطلب، عرض الرمز مؤقتاً بعد التحقق المستقل فقط، ومراجعة الحالة والسحب بتأكيد منفصل. عند غياب الرد لا تُعد الإصدار؛ ارجع إلى الإقامة واستعلم بالمرجع المحفوظ لدى الاستقبال. إخفاء الرمز لا يسحب الوصول.
3. [نتائج الفحص](../../evidence/W09-desk-handover.md): نجحت ٧٤ مجموعة عقود و٣٤ حارساً وأربع رحلات متصفح، مع خمس مجموعات خاصة إضافية لغياب التحقق وتأخر الرد واختفاء الصفحة وغيرها. لا تسجيل لمحتوى الرموز أو المراجع ولا استخدام لبيانات فندق. اختُبر مسار الاستقبال في مختبر لا في بيئة فعلية.
4. المسؤول عن المراجعة والنشر Prime. التالي تحضير واجهة النزيل W10 في نسخة خاصة: فحص الجلسة قبل التسليم وبعده، والتحقّق من الغرفة الحالية وتجنّب تبديل الحساب تلقائياً وعرض بيانات الفندق الفعالة فقط. لا يعني اجتياز فحوص الاستقبال اكتمال رحلة النزيل أو قبول W09 بالكامل.

## G2-W10-GUEST-UI · 2026-12-14T00:14:04Z · بوابة النزيل

1. نشر Prime نقطة تسليم الاستقبال `c43e9b82` ثم دمجها في `3322349d26204cc72ee2cf00a24d70ce5e5b8255`. من هنا حُجز `recovery/g2-w10-guest-ui`: خمسة ملفات في `apps/guest-web`، ونص ترحيبي اختياري للنزيل فقط داخل حدّ الجلسة المشترك، وملف فحوص العقد. لا تغييرات على صلاحيات الجلسة أو الخادم أو مشروع العرض.
2. يدخل النزيل بعد رمز الاستقبال وتأكيد يدوي، مع تحقّق مستقل قبل التفعيل وبعده. لا يُستعمل رابط الغرفة كإذن. تعرض الواجهة معلومات الفندق المعتمدة فقط، بتوقيت الفندق عند آخر تحقّق. لا تعرض تفاصيل غرفة أخرى ولا تسجّل الرموز. يحتاج فتح إقامة جديدة بعد الخروج المؤكّد إلى تحقّق جديد.
3. [الدليل](../../evidence/W10-guest-portal.md): فشل عرض ٣٢٠ بكسل ثم عاد من ١٥٩ إلى ٢٨٠ بكسل فعليًا، وأُزيل ظهور حقل جديد على جلسة مغلقة بعد تعليق الصفحة. نجح فحصان للمتصفّح، ١٣١ و٤٨ تحقّقًا، أمام خادم محلي وقاعدة اصطناعية. فحص استضافة Prime شمل ٢٦ استجابة وتأكيد معالجة مشكلة فحص الملف المولّد دون استثناء المصدر.
4. تُراجع نقطة الواجهة وتُنشر عبر Prime؛ إعداد تشغيل البوابتين من اختصاصه ولم يُنسخ إلى هذا الفرع. التالي بحجز خاص: كتالوج W11 وطلب W12، ومراجعة السعر وتثبيت معرّفات الطلب عند غموض الرد. لا نشر ولا ادّعاء بإتاحة خدمة فندق فعلية.

## G2-W12-GUEST-SERVICES · 2026-12-14T00:35:57Z · خدمات النزيل وتأكيد الطلب

1. استلم Prime واجهة النزيل W10 عند `058cc36a`، ثم جرى توحيدها مع مشغّل البوابتين. فرع خدمات النزيل من `d0c96fe3a33dc7efebdf0c287ac48b2fe251f42b`؛ ستة مسارات معتمدة في تطبيق النزيل وفحوصه دون تغيير الخادم أو الديمو.
2. البحث والاختيار والمراجعة بالعربية والإنجليزية. يعاد التحقق من الخدمة قبل المراجعة وعند التأكيد. السعر والدوام يقرّرهما الخادم، ولا دفع أو قيد على الغرفة. عند غموض النتيجة لا يُفترض النجاح أو الرفض؛ يُعاد الإرسال يدويًا بالمحتوى والمفاتيح نفسها.
3. [الدليل](../../evidence/W12-guest-services.md): ١٠٦ تحقّقات في المختبر، و١٠ لقطات اصطناعية من دون رموز أو مراجع. طلب منشفتين تأكّد مرة واحدة رغم تكرار النقر وفقد الرد وتغيّر التوفّر. لا يمثّل الإيصال إتمام الخدمة.
4. التالي باستلام منفصل: عرض سجل الطلبات للنزيل الحالي فقط، وقائمة الفريق المستقلة، ومراجعة Prime غير الذاتية. لا نشر تشغيلي ولا اعتماد تلقائي للموجة.

## G2-W12-ACTIVITY-QUEUE · 2026-12-14T00:49:01Z · متابعة النزيل وتنفيذ الخدمة

1. حفظ Prime نقطة طلب النزيل `6ee05420`، وبدأت واجهتا المتابعة والفريق من `7c3d9abc033fcdc5485c737c4277ea611b8ed279`. ستة مسارات لكل واجهة، ودليلان، وملحق الذاكرة. لا تعديل للخادم أو الديمو أو الاختبارات القديمة.
2. [متابعة النزيل](../../evidence/W12-guest-activity.md): آخر عشرين طلبًا كحد أقصى، وتحديث يدوي للخطوات الأربع دون اعتبار الإسناد قبولًا. انقطاع القراءة يحجب التفاصيل السابقة ولا ينشئ طلبًا. نجح ٩٧ تحقّقًا باستخدام جلسات موظفين منفصلة عبر الواجهة البرمجية.
3. [قائمة الفريق](../../evidence/W12-staff-queue.md): ٩٣ تحقّقًا في خمسة سياقات متصفّح منفصلة. أسند المنسق الطلب ثم قبله؛ بدأ الموظف المكلّف التنفيذ وأكّد التسليم. خسر منسق آخر محاولة إسناد قديمة. بعد ضياع رد الطلب ورد الإنهاء بقي طلب واحد وأربع حركات تشغيل بأصحابها. لا تتطلب مهام الخدمة صلاحية تعديل إعدادات الفندق.
4. أُعيد تشغيل اختبار Prime في المختبر دون تغيير الاختبار الأصلي. تبقى مراجعة الدمج والنشر عبر Prime؛ لا تكفي النتائج المحلية لاعتماد الموجة أو الإشعارات الحية أو التغطية الكاملة لكل اللغات. لا نشر إنتاجي.

## G2-W12-017-UI · 2026-12-14T01:02:08Z · تبدّل النزيل في التبويب نفسه

أعاد الفحص على `4dbb36a0` إظهار لغة النزيل السابق ومظهره في شاشة الدخول والإقامة التالية. عالجنا ذلك في `apps/guest-web/src/guest.tsx` عند أول دخول بعد انتهاء الجلسة، لا عند تحديث الإقامة نفسها. أضفنا تبديل نزيلين خلف بطاقة الغرفة نفسها إلى `tests/office/guest.test.ts`. على أساس `91c8cde9` نجحت خمسة اختبارات للواجهة، منها أربع ثنائيات لغوية لطلب المناشف، و١١١ للعقود و٣٤ للحدود مع البناء والتدقيق. [الدليل والحدود](../../evidence/W12-guest-activity.md): لا تثبت النتيجة رصد تبديل جلسة صامت في تبويب آخر. لا نشر. يتولى Prime المراجعة والحفظ، والتالي مراجعة إشعارات W13 المعزولة.

## G2-W13-PANELS · 2026-12-14T01:52:59Z · تحديث الطلبات دون تكرارها

الوالد `db18f8be`، فرع العمل `recovery/g2-w13-panels`، تسعة ملفات تطبيق وفحص بالبصمة `d17c8c89`، و[دليل النتيجة](../../evidence/W13-panels.md). الإشعار يوقظ القراءة فقط؛ لا يثبت الاستلام ولا يمنح صلاحية، ولا يعيد أمرًا. عند انقطاع الإشعارات حُجبت القراءة اليدوية رغم سلامتها، وعند عودتها انتقل التركيز من حقل ملاحظة مسودّة أخرى. أثبتُّ المشكلتين وأعدتُ الفحص بعد الإصلاح. بعد المحاولات المحدودة تبقى البيانات الجديدة من قراءة مأذونة فقط مع تنبيه واضح وتحديث يدوي ومهلة مستقلة. دون تفعيل المضيف يبقى مسار W12 اليدوي.

من تثبيت معزول على النسخة نفسها نجحت فحوص الأنواع وlint والبناء و34 حدًّا و121 عقدًا و12 اختبارًا عبر المتصفّح والمضيف. عاد التركيز للعنوان عند التحديث اليدوي ولزر الفتح عند الإغلاق، ولم ينتقل من حقل الملاحظة أثناء عودة القراءة التلقائية. المراجعة والنشر على الفرع المعزول من اختصاص Prime. التالي بعد التسليم: تحضير سجلّ الإجراءات للموظف بمرجع طلب محدد ومراجعة عزل المعاينة عند تثبيت المصادر. لا اعتماد لتسليم إشعار خارجي أو سعة الأجهزة أو معاينة متاحة للمالك.

## G2-W13-HISTORY-UI · 2026-12-14T02:39:08Z · سجل الطلب لدى الموظف

على الفرع `recovery/g2-w13-staff-chronology` من `0035f064767555371a51b907aa7edd67727b4d43`، خمسة ملفات بالبصمة `abd83d51` و[دليل المقارنة](../../evidence/W13-staff-chronology.md) وهذا الملحق. أخفق الفحص أولًا لغياب زر السجل وقارئه. الآن لا يُطلب السجل إلا بفتح طلب واحد مخوّل؛ يظهر آخر ٦٤ إجراءً بحدّ أقصى مع تنبيه إن غاب الأقدم.

في تثبيت معزول نجحت فحوص الأنواع وlint والبناء و٣٤ حدًّا و١٢٥ عقدًا و١٤ فحصًا للمتصفّح والمضيف. طابقت القراءة المستقلة للأحداث المحفوظة خمس خطوات للموظف وأربع حالات للنزيل؛ الإسناد ليس قبولًا. نجح ٣٦ فحصًا للتخطيط بالعربية والإنجليزية. استغرق حجب السجل بعد سحب الصلاحية من اتصال قائم ٢٠٫٢٠٤ ثانية في هذه العينة. في تجربة سلبية منفصلة سبق السحب قبول الاتصال، فعاد ردّ 403 فارغ وبقي فحص خلوّ الأخطاء أحمر؛ لا استثناء في المسار العادي.

المراجعة والتكامل والنشر إلى فرع الحفظ من صلاحية Prime وحده. تُستأنف المقارنة من الدليل أعلاه. الرجوع في المختبر يعيد واجهة الوالد مع خادم الترحيل 015 دون حذف سجل أو إعادة تنفيذ طلب. لم نختبر توقيت جهاز حقيقي أو نثبت خلوّ كل سجلات التشغيل من البيانات الخاصة، ولا تعني النتيجة قبول الموجة أو نشر التطبيق.
