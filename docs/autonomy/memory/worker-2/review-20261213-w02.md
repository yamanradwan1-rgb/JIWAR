# worker-2 — المراجعة المستقلة

[سجل الأدوار](../README.md) · [التحديث الإلزامي](../../03-memory.md) · [بوابات القبول](../../10-verification.md)

Astra 6.3 Persistent. الكاتب الوحيد worker-2 عند تكليفه بهذا الدور. لا تستخدم الملف لتوثيق دور آخر. سجّل تحديداً هوية المؤلف وفرق الكود وحالات مضادة وملاحظات مصنفة وقرار إعادة التحقق. وجود الملف لا يعني أن الإيجنت انطلق.

## Current handoff

- 2026-12-13T06:15:28Z • W02-S-R2 • **PASS, Worker 1’s [S-08 tests](https://github.com/yamanradwan1-rgb/JIWAR/tree/df769b9c3890fc6921135957c4e7633cec1e990a/tooling/acceptance) on [P-06](https://github.com/yamanradwan1-rgb/JIWAR/tree/e8e8c9b6d2c69b308224f1146c8b8ddea93313d4/tooling/supervisor) only.** Closes S-R1–3 for these sources, not the supervisor or W02. Next: archive this role with links under separate authorization.

## Previous handoff · W02-D-R

- 2026-12-13T05:59:01Z • W02-D-R • **PASS for supervised reservation and handoff only.** [Prime’s desk on P-06](https://github.com/yamanradwan1-rgb/JIWAR/tree/e8e8c9b6d2c69b308224f1146c8b8ddea93313d4/tooling/coordination). Preserve an external head, inspect full Git history separately and rotate role records before the Git output limit.
- Worker 2 / independent review, `checkpoint/w02-recovery`, parent `41f9b9d3857a2d54922a14161b6b7a1bcf04caa9`. This verdict grants no operating authority, acceptance of the underlying supervisor, W02 closure or release. The storage return below remains separate.

## Previous handoff · W02-S-R

- 2026-12-13T05:50:41Z • W02-S-R • **RETURN FOR CORRECTION** on [Worker 1’s S-05 probes](https://github.com/yamanradwan1-rgb/JIWAR/tree/4ca69fd8274f6d8bbb80735a878265d3aab9e7d4/tooling/acceptance). 40/40 on the exact P-05 input, but one duplicate-effect control and four wrong-reason controls also passed. No real duplicate observed.
- Worker 2 / independent review, `checkpoint/w02-recovery`, parent `465daf7573cc3616f1d85f9c15b948ef8c0eab32`; this role record only. Prime to assign correction and exact-source recheck. No verdict on the supervisor, any other test suite, or W02 closure.

## Previous handoff · W01-BE-R compatibility

- 2026-12-13T05:02:09Z • W01-BE-R compatibility: **PASS, planning only.** Worker 1’s nine plans at `84887fa` remain consistent with [Prime’s corrected acceptance inputs](https://github.com/yamanradwan1-rgb/JIWAR/tree/4342d50f6f0efc888e2b8fef21ae627e454acf37/docs/autonomy/acceptance). Neither this nor the earlier verdict accepts a product, checker or merged tree.
- Worker 2 / independent review on `checkpoint/w01-frontend`, parent `03a130c6c31ac883fa36a42c328c32f9fd826e39`, this record only. Prime to synchronize; compare these inputs again if a later revision changes them.

## Previous handoff · W01-BE-R v1

- 2026-12-13T04:48:26Z • W01-BE-R v1 • Worker 2 / independent review. **PASS for Worker 1’s nine W01 plans only.** The four precision edits and the three original blocking findings are resolved on the reviewed tree. No product acceptance.
- [Reviewed candidate](https://github.com/yamanradwan1-rgb/JIWAR/tree/84887fa1b2c207ad544791a7b52d47b6fc465615/docs/autonomy/plans) · tree `54996b50cb5651619a89b11609a7df60c36980dc` · local author snapshot `457c968fb34701c44bec65d1ff3b3fbcdd934e5b`.
- Reviewer branch `checkpoint/w01-frontend`; only this review record changed from `de5453f57116a2658ae818378e3ef2ba813be6e1`. Next: Prime to synchronize, integrate separately, revalidate references on that tree and release the reservation.

## Previous handoff · W00-I-R

- 2026-12-13T04:12:04Z • W00-I-R v1 • Worker 2 / independent review, scoped pass, handed to Prime. Manual reservation by Prime after W00-FE release.
- Reviewer branch `checkpoint/w00-frontend`, recovery point `0860ef6c856edea7bbf6df773759f9a80b6c1ab9`. Only this review record may change in Git.
- Subject: Prime’s W00-I candidate `c4f121971d0c2e03d1af8a57aadfa148c80d82af`, tree `4aae1b34da3a3780c2cc385de8813f0824f4d351`. W00 / S02; FR-01–28 inventory only.
- Next: Prime to reconcile the later reports and review the integration target; no operational sign-off.

## W00-I-R-01 • 2026-12-13T04:01:32Z • accepted

1. Prime accepted W00-FE as an inventory and released the preceding reservation. Worker 2 now reviews Prime’s W00-I work, not the separate W00-FE report.
2. Rechecked AGENTS.md, the decisions and status, roles, handoffs, W00 scope, verification and safety rules, S02, queue and reconciliation. Accept only traceable inventory claims; reject evidence drift, inflated pass counts or unjustified operational conclusions.
3. No edits in the candidate. Only this role record is writable on the reviewer branch; diagnostics stay private.
4. Separate a candidate review from approval of later reports, merged changes, permissions, commercial rights and product behavior.
5. `git status --short --branch`, `git rev-parse`, `git diff --check`: clean reviewer base and exact candidate tree identity. Full export verification pending.
6. No failed review checks yet. No new product tests or browser sessions required to reconcile the supplied primary evidence.
7. Prime owns the candidate and any corrections; Worker 2 is the independent reviewer. Worker 1’s supplemental tool coverage is separate.
8. No change to Preview, production, data, branches or runtime. Recovery is the clean parent of this record.
9. Review limited to the specified candidate and the evidence available for that version. Private operational and production readiness are distinct gates.
10. Verify every candidate path, attribution of linked inputs, source/build manifests and negative controls before delivering the verdict to Prime.

## W00-I-R-02 • 2026-12-13T04:07:02Z • source verified

1. Reviewed the read-only export against Git objects, the baseline tag, linked reports, mandatory documents and W00 source recovery requirements. W00-I-R remains on `checkpoint/w00-frontend`.
2. Require exact path, mode and content identity, a separate recoverable source, lockdown of the unmodified tests and traceable input boundaries.
3. Only this record in Git. Independent checks, restored bundle clone, lock install, build and reports are in a separate private directory.
4. Reconstructed the tree from raw bytes: 268 files, matching the candidate tree above. The 10 additions and 12 edits versus the baseline are all in docs/autonomy. Checked 74 relative references in eight documents and verified the pinned follow-up object differs from the historical snapshot. No approval of the separate Worker 2 report.
5. Linux, Git 2.56.1, Node 24.24.0, npm 11.21.3. `git bundle verify`, new clone, `git fsck --full --strict`, then `npm ci --offline --no-audit --no-fund`, configured typecheck, lint, build and `playwright test --list --reporter=list` passed. Install through comparison: 04:03:06–04:04:43 UTC. 258 original files and 112 built files matched. Build manifest SHA-256 `94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59`; discovery of 270/16: `bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d`.
6. My initial extra font check compared unlike files: the manifest cites an upstream TTF, not the served WOFF2. Corrected the reviewer check using the brand reference; WOFF2 matched source and build. Matched all 33 listed brand assets. No property approvals or referenced property photos. Rejected a swapped test blob and a duplicate replacement in the build list with counts unchanged.
7. Rechecked source graph fingerprint and arithmetic, lock counts, PRD identifiers and scope, Arabic requirement text, 31 waves and the original 23 study entries. No blocking mismatch in these inputs. No remote CI assertion.
8. No preview, deployment or business data changes. The 258-file recovery applies to the baseline, not future data or changes.
9. No approval of security, permissions, licenses, broader type coverage or a merged tree. Original product checks remain red.
10. Reconcile individual case identities, the static comparison and linked navigation records next. Reservation retained.

## W00-I-R-03 • 2026-12-13T04:12:04Z • scoped pass, handed to Prime

1. Reviewed Prime’s W00-I reconciliation, status, S02 and linked baseline, backlog, architecture, backend and tool reports at the candidate above. Separate reports are references, not a reviewed merged release.
2. **PASS for W00-I inventory evidence only. No blocking discrepancy in this scope.** The S02 evidence supports a recorded baseline, not operational acceptance. Prime retains the closing decision after the remaining independent reviews.
3. Reviewer branch `checkpoint/w00-frontend`; no product, test, subject tree, configuration or shared report edit. No changes to the browser results. No self-approval of W00-FE.
4. Preserved the single red full run. Fresh `playwright test --list --reporter=json` and list output matched 270 distinct IDs, names and source locations. First run: 237 passes, 29 runner failures, 4 timed out, no skips or retries. The 33 unexpected outcomes include 12 launch blocks, 10 media failures and 11 timing failures (6 deadline messages and 5 locator waits).
5. Independent Python 3.12.16 checks matched all seven report/input digests. The exact 21-case repeat produced 10 passes, 10 repeated media failures and one 5 s main-heading wait. Each photo case on both development runs included actual HTML bytes returned as 200 at an absent image URL. All 12 disjoint launch cases passed on isolated Chromium 158 with scrollbars preserved, not the pinned 159. The same brand case passed in 25,535 ms of 30,000 ms on the compiled server. No sole timing cause established.
6. Reconstructed the ordered queue from 4,046 recorded links: 231 unique visits, 229 flagged visits (221 local only, 6 local and console, 1 console with 2 broken images, 1 console only). One shared key appeared on 227 visits. The 23 console 404 messages over eight visits differ from 25 server 404 responses across 15 excluded paths. Exit 1, not 229 broken pages. This was a review of raw artifacts, not another browser run.
7. Reconstructed 506 source references and 277 eager / 285 runtime / 334 total distinct local pairs independently. No cycles detected in that bounded graph. A limited local filename and marker check of both snapshots raised no flags. Worker 1’s 15/6/3 domain breakdown and 19/19 offline database result match their linked reports; no new database or multi-client run by this reviewer.
8. Eight private mutations rejected: swapped test blob, duplicate build row, unqueued visit, reordered issues, changed local key, substituted test ID, raised timeout and a synthetic dependency cycle. Reviewer-only draft checks first assumed a common reporter order, identical PDF lengths and a flat fixture path. Corrected using exact name/ID multiplicities plus byte-identical text lists, the specific guide and resolved import target. All five final checks reproduced identical outputs. Private 21-file evidence manifest SHA-256: `a2da2b47e2c8f25624db7c126764d0ebf8835f1d497391019c13243e9694e185`.
9. **NOT READY** remains accurate. No conclusion on private artifact durability, branch protections, current remote permissions, strict coverage of all tests, real storage isolation, licensed media, a private preview or deployment. Preserve the historical no-write test and add a distinct operational journey in its own wave. No product rollback; this record can be reverted separately.
10. Handoff to Prime for synchronization and reconciliation of later checkpoints. At integration, point current status to final evidence rather than relying on a historical snapshot and rerun the relevant checks on the resulting tree. Release W00-I-R on acknowledgment. No other reservation claimed.

## W01-BE-R-01 • 2026-12-13T04:35:21Z • استلام المراجعة المستقلة

1. بعد استلام Prime تسليم W01-FE وتحريره، حجز W01-BE-R يخص مراجعة تخطيط Worker 1 فقط. قرأت تعليمات العمل وبند 11 والموجة والحالة والدور والتسليمين وسجل المؤلف والتشغيل والحماية والتحقق.
2. أقبل خطة قابلة للتتبع لا نتيجة تشغيلية: 18 حقلاً لكل بطاقة، مصدر أولي للحجة، تجربة تنفي التوصية، شروط استرداد، وعدم الحسم بدلاً من المالك. مرجع الجرد `3b0f7c6` وعقد القبول `1eb0394` وS01 وS03 وS08 عند `2d2fce6`.
3. هذا السجل وحده ضمن شجرة المراجع. مراجعة ملفات المؤلف بالقراءة من كائنات Git لا من فرع متحرك. الفحوص والأمثلة المضادة تبقى في مساحة خاصة.
4. الفصل بين عيوب التتبع أو التناقضات المانعة وبين قرارات القياس والبوابات اللاحقة. لا أعتمد بطاقاتي ولا أعدّ الارتباط بين الفروع دمجاً.
5. `git status -sb` نظيف على `checkpoint/w01-frontend` عند `de5453f`. نجح `git diff --check` للبطاقات الست والسجل من `619efa1`، ولا فرق في التطبيق أو الاختبارات أو القفل أو التعليمات مقابل مرجع القبول.
6. لا نتيجة جديدة على التطبيق ولا إعادة لمحاولات اتصال. الإخفاقات والقيود الأصلية باقية.
7. Worker 1 يصلح عيوب بطاقاته وPrime ينسّق تجديد مرجع المراجعة ويتولى المزامنة.
8. نقطة العودة الأصل المحلي أعلاه؛ لا أثر على منتج أو بيانات أو معاينة. يمكن مراجعة فرق السجل منفرداً دون مسح عمل لاحق.
9. لا يثبت هذا التفويض حفظاً خارج المضيف أو حماية فروع أو جاهزية إنتاج أو اختيار ناقل أو مورد.
10. أولاً مطابقة العزل والوصول والإقامة والتسليم والتخزين والسعة؛ ثم الطعام والعقود عند استلام مرجعها. أبلغ Prime فور اكتشاف تعارض مانع.

## W01-BE-R-02 • 2026-12-13T04:38:50Z • طلب تصحيحين قبل قبول التخطيط

1. راجعت بطاقات Worker 1 الست المنشورة [عند 9901ad1](https://github.com/yamanradwan1-rgb/JIWAR/tree/9901ad12371897773828728323d36cd52806e685/docs/autonomy/plans) في ضوء [ميزانية الاعتمادية](../../12-reliability.md)، المتطلبات الأصلية والبوابات. ثبت تطابق شجرة المراجع المحلية مع نقطة الواجهة المنشورة `d39dde9`.
2. **R1، مانع اتساق S06:76 مع دليل الاعتمادية:5.** تقبل البطاقة مساواة الميزانية الكلية بأصغر السقفين بينما يشترط الدليل أقل من الحد المختبر. أربع نسخ × 20 واحتياط 20، بلا عملاء مباشرين وسقفان 100، تعطي 100. ترفضها القاعدة الأصلية. لا يكفي فحص مجموع العاملين وحدهم.
3. **R2، مانع اتساق S21:75 و79 مع الدليل:11.** تجديد الجلسة عبء منفصل؛ إدراجه مع الإثبات الأولي في صف 4% يجيز 480 و2,400 عملية أساسية فقط في الثانية إذا كانت كلها تجديداً. تبقى الجداول اسمياً 500 و2,500 لكنها تخسر 36,000 و60,000 موعد أساسي في النافذتين.
4. أوصيت بإبقاء الإجمالي دون السقف المختبر، وفصل التجديد عن الإثبات الأولي وعن المزيج الأساسي. لا يغيّر هذا توزيع بقية الصفوف أو يختار عتاداً.
5. إعادة حساب مستقلة وقراءة مباشرة لـ58 مصدراً أولياً متميزاً في البطاقات الست. تحقق موضع كل مرجع من النص الرسمي أو حالة الفريق الأصلية، بما فيه تقييد ترقية WebSocket في وضع Worker-level Access المحدد وحده. بصمة فهرس المصادر الخاص `8f6b6cc295e7641894dab4e99f4f99bf2cec20875e48ef0c714886df5a9e04b8`.
6. راجعت المصدر الثابت وأدلة W00: محاكي التخزين، بقاء أثر الإسناد ناقصاً، فارق جدولة الإقامة، سجل المتصفح عند 2,731 مللي ثانية، غياب المراجعة عند الانتهاء، وفشل مقبسَين خاصين. لا استدعاء لعميل قاعدة أو تشغيل خادم أو إعادة لتجارب التطبيق.
7. أبلغت Prime، وأكد تعارضَي الميزانية وأحالهما إلى Worker 1. لا تعديل من المراجع في البطاقات. تبقى نتيجة هذه النسخة طلب تصحيح، حتى مع صحة باقي الحسابات.
8. الفرع `checkpoint/w01-frontend`، التغيير في السجل وحده. يرجع أثره إلى والده المحدد دون تغيير النظر في الأصل أو ملفات المؤلف.
9. لا إقرار بحدود أداء أو حقوق تشغيل. الهوية والحجم والنقل والتعافي اختيارات مشروطة بقياسات وآراء أصحاب الصلاحية.
10. أستكمل فحص المراجع والربط وقواعد الرفض الخاصة وأعيد فحص التصحيحَين على بصمة منفصلة؛ تظل بطاقات الطعام والتكامل ضمن حجز المراجعة نفسه.

## W01-BE-R-03 • 2026-12-13T04:45:24Z • هوية الإيصال ومراجعة مجموعات التصحيح

1. قارنت المصدرين العربي والإنجليزي بعقد القبول عند `1eb0394` ونطاق Prime عند `2d2fce6`. طابقت تشخيصَي W00 بالنتائج الفعلية: 15 نجاحاً و6 فجوات و3 مسائل سياسة، وفرق موعد العينة للغرفة 305 نحو 27 ساعة. تطابقت معرفات الحالات الـ270 ومصائرها المدوّنة و424 عينة عرض مع سجلاتها. لم أشغّل المنتج أو عميلاً جديداً.
2. **R3، مانع غموض نطاق الإيصال.** عند `9901ad1` يذكر S06:41 الفاعل والعملية دون العقار؛ لا يكفي قيد المفاتيح الأجنبية في السطر 44. نص [عقد الإنشاء](../../08-data.md) يتطلب نطاق العقار. لنفس الفاعل والمفتاح في عقارين، ثم حمولة مختلفة بالمفتاح نفسه داخل الأول، ينتج حذف العقار هوية واحدة بدلاً من اثنتين، وإدخال البصمة في مفتاح التفرد ثلاثاً بدلاً من اثنتين. أبلغت Prime وأحاله إلى Worker 1.
3. طابقت شجرة `95a1c7c` مع [المجموعة الثالثة عند 336e9bb](https://github.com/yamanradwan1-rgb/JIWAR/tree/336e9bbdcf52e054232bac1c873ff9ae2885f9ed/docs/autonomy/plans). الفرق عن المجموعة الثانية S13 وS16 وS17 وسجل المؤلف فقط. سبقت هذه المجموعة الإصلاحات؛ لا تعد النتيجة قبولاً لها.
4. أعدت قراءة شروط الطعام والإقامة وحقوق المنفذ وحدود التكامل. راجعت 21 وجهة أولية متميزة للثلاثية، منها أربع سبقت قراءتها؛ 75 وجهة فريدة للتسع. الأمثلة عند Oracle وMews وSquare تصف تلك الأنظمة والإصدارات ولا تضمن شيئاً لفندق بعينه.
5. في نسخة المراجعة الثالثة: 162 حقلاً و62 علاقة صريحة من مصفوفة القبول و276 إحالة. فاحص مستقل بالأعداد الصحيحة أعاد النهائيات 13,398 و8,804 و9,953 و1,914 و5 و12 فلساً، ولا تراكب بين 40% و50%. 18 حالة DIN بالترتيب. رفضت عينات عكسية تحريف فلس واحد أو إعادة توزيع تحفظ الإجمالي أو تكرار معرّف بإجمالي حالات ثابت.
6. في ستة ترتيبات لوصول ونقل وخروج، يخالف «آخر حدث وصل يفوز» الإغلاق في أربعة. تطابق مبلغين وعدد تذكرتين قد يخفي تكرار تذكرة عقار بحساب الآخر. وقد تظهر 5,000 عملية مع 4,999 نشطاً فقط، أو يَعِد المتوسط بتصريف خلال 18 ثانية فيما يزداد تراكم عقار واحد. هذه أمثلة حسابية لا تجارب تشغيل.
7. قارنت فرق Worker 1 عند `669ffad934df914eed3cec894df1705716f23385`، شجرة `1667ef01abb43155af0cc87abe8b2354f438b6cd`. أُغلقت R1–R3 في النص: الميزانية لا تتجاوز السقف المهيأ وتقل عن المختبر؛ التجديد إضافي؛ المؤسسة والعقار جزء من المفتاح والبصمة للمقارنة، مع قيد مستقل للمسودة. عند عشر تجديدات في الثانية 918,000 و1,506,000 موعد إجمالي مع بقاء المعدلين الأساسيين. أُعيدت فحوص التصحيح ورفض تسع تحريفات مقصودة.
8. للمؤلف أربع ملاحظات دقة قبل الحكم: بيان أن حد الملاحظة وحدات UTF‑16 لا أحرف مرئية، تمييز عينتَي Happy Hour المستقلتين، فصل استلام الوارد عن إتمام أثره، وتصحيح إحالة حالة التحضير إلى تعريف النوع حتى السطر 26. لا استبدال لسياسة فندق حقيقية.
9. عند إعداد أدوات المراجع ظهر جناح Playwright متداخل وورود «عشر» نصاً لا رقماً، واحتاج محلل نتائج البحث تمييز الصفحات ذات العنوان الفارغ. أصلحت القراءة وأعدت الفحص دون خفض المتوقع أو تشغيل شيفرة المؤلف. لا تغيير للمنتج أو التقرير أو أساس الفرع.
10. بانتظار الشجرة النهائية من Prime لإعادة التحقق على الإصلاحات نفسها وتثبيت البصمات والقرار، على فرع المراجع `checkpoint/w01-frontend`. لا دمج أو معاينة أو شراء أو قبول لسعة.

## W01-BE-R-04 • 2026-12-13T04:48:26Z • اعتماد نطاق التخطيط وحده بعد التصحيح

1. **مقبول ضمن نطاق التخطيط فقط.** راجعت بصفتي Worker 2 خطط Worker 1: S06 وS07 وS09 وS11 وS12 وS13 وS16 وS17 وS21. المراجع المقارنة: [عقد القبول v1](https://github.com/yamanradwan1-rgb/JIWAR/tree/1eb03944d09948737528a49e3a07157ef604b628/docs/autonomy/acceptance)، S01 وS03 وS08 عند `2d2fce6`، وS24 عند `1eb0394`، والتسليم النهائي للجرد عند `3b0f7c6`. لا اعتماد لبطاقاتي أو تصديق لمنتج أو نسخة مدمجة.
2. طابق `git rev-parse` و`git diff --quiet` شجرتَي التصحيح المحليتين مع المنشورتين: `669ffad` مقابل `baa652e`، و`457c968` مقابل `84887fa1b2c207ad544791a7b52d47b6fc465615`. لا فرق في المصدر أو الاختبارات أو القفل؛ الفرق الكلي عن أساس المؤلف `619efa1` محصور في البطاقات التسع وسجله.
3. طابقت 162/162 حقلاً و62/62 إحالة لازمة من متطلبات FR وNFR. تحققت من 279 إحالة: 182 محلية و14 ثابتة إلى Git و83 إحالة خارجية إلى 75 مرجعاً أصلياً مميزاً. قرأت المصادر بنفسي؛ لم أجرّب مقدمي الخدمات. ربط الدراسات ببعضها لا يعني أن كل الإصدارات موجودة في فرع واحد.
4. رفض الفحص المستقل 48 تحريفاً لمدخلات خاصة: 27 للبنية والمصادر والتتبع، واثنين لجدول الحمل، وتسعة لتصحيح الحدود، وخمسة للحساب ورموز DIN وخمسة للإيضاحات. ليست هذه اختبارات تشغيلية ولا تضاف إلى اختبارات W00.
5. وفق [تعريف النص في ECMAScript](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-string-type) وتعريف الحدّين في [الحاسبة](../../../../src/features/hotel-commerce/pricing.ts) سطري 4–5، طابقت تسع حالات للترميز و18 نقطة مقارنة لنافذتَي الخصم. في 16:30 يستحق مثال S13 الخصم بخلاف S14. تحققت من مرجع حالة التحضير وصولاً للسطر 26، وفصل الوارد القابل للاستئناف عن تطبيق الأثر ذرياً. لا التباس متبقياً في مواضع التصحيح.
6. أعدت المطابقة من كائنات Git بأدوات قراءة مستقلة فقط، Python 3.12.16 مع `-I` ثم `-I -O` و`cmp` وGit 2.56.1. تطابقت مخرجات البطاقات والحدود والحساب والإيضاحات للمراجع نفسها، وتساوت النسختان المحلية والمنشورة بعد توحيد حقل معرّف الالتزام فقط. تطابقت أيضاً سجلات ما قبل التصحيح. بيان الأدلة الخاص (47 ملفاً) SHA-256: `b8448529db5d9bfbf637e9cffbf3eb04ca5fb415aadcf87d762f04468f3bc0a7`.
7. **أغلقت R1 وR2 وR3 في الخطط وحدها.** لا مانع متبقياً داخل المراجعة المحددة. لا تستند أي موافقة تشغيلية إلى عدد الحقول أو الضوابط؛ تظل الفرضيات تحت الاختبار وقرارات المالك المؤجلة على حالها.
8. لا تغيير في التطبيق أو البيئة. نقطة العودة الأصل المحلي في أعلى السجل، يُراجع الفرق المحدود دون محو تاريخ الفريق. نتائج W00 الأولى ما زالت حمراء، والتزامن في PostgreSQL وحقوق التشغيل والناقل والسعة والاسترداد والمزوّدون غير مثبتة.
9. عند تركيب النسخة تحقق من تطابق محتوى البطاقات وعقد القبول وإحالات الأدلة مجدداً. أي تغيير في مقتضى الحساب أو التفويض أو سياسة الاحتفاظ أو العقد أو مصدَر القياس يعيد فتح الجزء المتأثر قبل الاعتماد.
10. تسليم W01-BE-R على `checkpoint/w01-frontend` إلى Prime للمزامنة والمصالحة؛ يتحرر الحجز عند الإقرار. لا دمج أو دفع من المراجع أو معاينة أو دخول لنظام خارجي أو قرار إطلاق.

## W01-BE-R-05 • 2026-12-13T04:59:19Z • استئناف محدود بعد تصحيح عقد القبول

1. أعاد Prime فتح حجز المراجعة نفسه لمقارنة خطط Worker 1 بعقد W01-P-05 المصحح فقط؛ لا استلام تأليف ولا قرار لعمل المراجع نفسه.
2. مرجع الحجز السابق المحلي `03a130c` يطابق [نسخة المراجعة الأولى](https://github.com/yamanradwan1-rgb/JIWAR/blob/23258048e585901ad84a779d1ed13954aeb5ce1d/docs/autonomy/memory/worker-2/review.md) بشجرة واحدة. يبقى الحكم السابق وتاريخه محفوظين ويُراجع فقط التوافق مع النسخة الجديدة.
3. الفرع `checkpoint/w01-frontend` نظيف عند الاستلام، وهذا السجل وحده محجوز. مرجع المؤلف `84887fa` لم يتغير. مرشح Prime المحلي `88a5cb5` شجرته `325b98af050db9a9e41e154ea54caa3830f76f07`.
4. قرأت AGENTS وحالة الموجة وسجل الدور والمراجعات الأخيرة والقرارات والمتطلبات وبوابات التسليم. ميّزت مرجع الفهرس التاريخي عن التصحيحين اللذين راجعتهما.
5. نجح فحص فرق Git وحُفظ تطابق بيان الأدلة السابق ذي الملفات الـ47. لا إعادة كتابة له أو احتساب نجاح تشغيلي.
6. أفحص فرق العقد تعقّباً من نص المتطلبات ونطاق المالك وخطط التنفيذ. أرفض إسقاط حالة أو خفض توقع أو معاملة إثبات مبكر كبديل عن رحلة لاحقة.
7. أفصل إغلاق المسبح عن إغلاق المطعم، وحالة الطلب عن عدده، وأثر التسليم عن قيمة الطلب، وأفرّق بين تفعيل الإضافة وتبعية النواة.
8. عينات المراجعة المضادة خارج Git. نقطة العودة والدليل السابق ثابتان، ولا تغيير في التطبيق أو إعداداته.
9. Worker 1 مراجع نطاق Prime الأصلي؛ هنا أفحص واجهة القبول مع خطط العامل الأول فقط. لا فحص مزوّد ولا قبول سعة أو اعتماد دمج.
10. أرفع أي تعارض مؤثر فوراً إلى Prime ثم أثبت النتيجة على مرجع مطابق الشجرة قبل تسليم نقطة مراجعة واحدة.

## W01-BE-R-06 • 2026-12-13T05:02:09Z • قرار التوافق مع W01-P-05

1. **يبقى قبول تخطيط البطاقات التسع قائماً.** لا مانع في نقطة التقاء W01-BE-05 مع W01-P-05. طابقت شجرة `88a5cb5` مع `4342d50f6f0efc888e2b8fef21ae627e454acf37` وأعدت مطابقة ملفات المؤلف التسعة ببيان المراجعة السابقة. لا اعتماد للمدقق أو لمنتج.
2. مقابل `1eb0394` و`f262e07` تطابق محتوى ملفات الوظائف والجودة والمؤشرات بالبايت، ومنها 160 توقعاً، وبقيت حقول الدليل الـ16 وحدود الموجات. تغيّر في ملفي العقد والسيناريوهات 4 و11 نصاً فقط. تحققت من 142 إحالة إلى الدراسات، منها 62 إلى خطط العامل الأول.
3. من 147 علاقة في 41 سيناريو تبدأ تسع قبل أول موجة للمتطلب. TWL-007 و009 و011 و016 تبدأ في W12 ولا تحسم FR-06 أو FR-20؛ تعاد الـ18 كلها في W13 قبل توسعة الطعام. يعود DIN-017 في W18 وDIN-016 في W19؛ وتعود B وC في W20 وW23 لـFR-27.
4. في DIN-003 وحدها حالة «مطعم مفتوح ومسبح مغلق وغرفة مخدومة» من ثماني تركيبات تفسّر رفض المسبح ثم قبول الغرفة من المطعم نفسه. لا تبديل تلقائياً قبل مراجعة جديدة. في DIN-015 يلزم بقاء الحالة «مقبول» من ست مراحل S13:87 ثم انتقال واحد للتحضير، لا مجرد بقاء الصف أو إقرار محوّل S17.
5. DIN-016 يوافق S11:78 وS12:36–37 وS13:101. في عينة مراجعة مستقلة لحدثين يتكرر كل منهما ثم تأتي إعادة متأخرة، ستة ترتيبات وأربعة آثار مخوّلة لكل ترتيب. قد يبقى العدد أربعة رغم تحويل أثر إلى مستلم مبطل؛ تكشفه مطابقة الأزواج. يساهم الطلب المسلّم مرة واحدة بـ8,804 فلساً لا 17,608 في OP-06.
6. مع ثبات المفاتيح: 24 و26 و26 و28 بنداً وظيفياً حسب الترتيب في العقد. إثبات B الأول في الفندق دون شركاء، لا إطفاء مفتاح لإمرار تكراره في بقية الفئات. تبدأ D في W22 بفئة الهدايا ثم تعاد بفئة الإضافتين عند جاهزيتهما. يختبر فريق الفندق المخوّل والمورّد المعتمد منفصلين، دون حق ضمني لباقي الموظفين أو المطعم. يوافق ذلك §10 من الوثيقتين وFR-24 وS06 وS07.
7. S22:168–182 و222–224 يوافق S06 وS21: شواهد تخزين W05 لا تحقق استعادة أعمال. تُضاف مسارات W13 ثم W17 وW19. بعد قياس W27، تُعاد التجربة الكاملة في W28. ساعة إعادة القياس خارج زمن التعافي الحرج لكن إخفاقها مانع، لا إعفاء.
8. اجتاز `bash replay.sh` المقارنات المستقلة بـPython 3.12.16 مع `-I` و`-I -O` و`cmp`، ورفض فحص المراجع ثمانية تحريفات. تطابقت النسختان في ملخص SHA-256 `48eed43ea29c083a786312aafc83c15901a7d6aa480591d9841199597112d049`. بيان إعادة الفحص الخاص (6 ملفات) SHA-256 `c485dde12175dff22b8a14f4933e0a91ab0494705b1368e123842ad2b67514a1` مستقل عن البيان السابق.
9. هذه أمثلة منطقية وليست تجارب تطبيق أو أداء أو مزوّد. عوائق التشغيل السابقة ما زالت قائمة. أي تغيير يمس التوقعات أو الصلاحيات أو بيانات القبول أو تبعيات الخطط يتطلب مراجعة أثر جديدة.
10. تسليم هذا الفرق وحده من `03a130c` إلى Prime للمزامنة على فرع المراجعة. لا تغيير للبطاقات أو حكم سابق ولا دفع أو دمج أو انتقال إلى موجة أخرى من المراجع.

## W02-S-R-01 • 2026-12-13T05:44:11Z • استلام المراجعة المستقلة للتخزين

1. Worker 2 / مراجعة، ‏W02-S-R وNFR-09 وS01. سلّمت دور QA السابق. راجعت AGENTS وملخص الحجز وحالة التخطيط والقرارات وذاكرة الدور وشروط الاختبار والسلامة وعقد التشغيل و§12 من مهمة المالك.
2. الفرع `checkpoint/w02-recovery` نظيف عند `465daf7573cc3616f1d85f9c15b948ef8c0eab32` قبل الاستلام، شجرة `dbbe8648a1d1139dddb2cbf4e49780ea0e2ec9af`. لا أغيّر سوى هذا السجل، وأحتفظ بالمخرجات خارج Git.
3. مرجع [تسليم Worker 1](https://github.com/yamanradwan1-rgb/JIWAR/blob/4ca69fd8274f6d8bbb80735a878265d3aab9e7d4/docs/autonomy/evidence/W02-storage.md) يغيّر التقرير وذاكرة المؤلف فقط بالنسبة إلى `ea534f45b091abeecae2302ca38ebb8d5061f423`. راجعت كلاً من الملفين التنفيذيين قبل استخدامه.
4. صدّرت ملفّي القبول من `4ca69fd` ومجلد المشرف من `66056a8a07b6487cd29bb92c3c66ee409c546351` إلى مجلدين مستقلين. بصمة قائمة القبول `fad251e206eb856bf9e53315c3a07da20318c79c5381dc65fe3e6c1db0749f76`، والمشرف `e6eef693241632f2005a5fc0ad082374664c64dd9b7940300530a90bf5c11716`.
5. وجدت عزل العمليات المؤقتة وبيئة Git مصطنعة بلا وجهة أو مفاتيح، واختبارات على أدلة جديدة فقط. لا استيراد للمشرف ولا إيقاف لأي عامل حقيقي.
6. في 05:43:46 UTC بدأت `python3 -I -B tooling/acceptance/storage_probes.py CLI RUN` في مكان جديد. سأراجع المخرجات المرتبطة بالمصدر والآثار المخزنة لا لون التقرير وحده.
7. أراجع تتابع 31/33 ثم 35/35 و2/3 ثم 36/36 و1/5 دون جمع النتائج، وأتحقق من معنى استبقاء اللقطة مقابل صلاحية الاعتماد. لا أستبدل الإخفاقات التاريخية باختبار ناجح.
8. أجرب حالة مضادة جديدة خارج الأربعين وأفحص حكم التنافس ورصد الترتيب وحدود المحاولة. عند اختلاف مؤثر أبلغ Prime أولاً.
9. الاختبارات محلية تحت الإشراف. لا مراجعة لملفاتي في هذا الحجز ولا اعتماد للمشرف أو النسخة التشغيلية. يظل أي عائق في المشرف منفصلاً عن حكم أداة الاختبار.
10. الرجوع إلى مرجع الفرع أعلاه مع بقاء كل دليل منفصلاً. لا تعبث بسجل مرفوض أو محجوب. التالي مقارنة الحقائق ثم تسليم قرار المراجعة إلى Prime.

## W02-S-R-02 • 2026-12-13T05:50:41Z • مطابقة المصدر والإخفاقات والآثار

1. Worker 2 / مراجعة، راجعت نتائج W02-S-R دون تغييرها. طابقت شجرة S-05 `7409eed957eb15238c492b1d102b04d5f87dae8d` وملفّي الاختبار مع S-04 بالبايت. قارنت الفروق بما فيها نسخة الـ35 المحفوظة قبل إضافة تجربة المرشح.
2. أعدت حساب أسماء الملفات وبصماتها في 15 بياناً للمؤلف (4,483 بنداً) وبيان إعادة المراجعة (940). قرأت ملفات الإخفاقات ونتائج كل مجموعة وربطتها بمدخلاتها. لا إعادة تشغيل للمصادر القديمة أو جمع لنتائجها. بقيت التجارب الكاملة 33 ثم 35 ثم 36 ثم 40 بالترتيب نفسه مع الإضافات.
3. على P-03 بقيت 31/33: أخفق انقطاع العامل وانقطاع المشغّل في شرط بقاء checkpoint. بعد تصحيح الفصل بين last_checkpoint التاريخي والهدف النشط نجحت 35/35. بقي رفض فحص الجيل القديم والفحص قبل إعادة التقديم، وأضيف التحقق من الأصل وانعدام النتيجة وبقاء العد. لم يُخفَّف الشرط أو يُعاد تصنيف الأحمر.
4. من 2/3 المحدّدة فشل غياب المرشح لأن status وحجز B نجحا. على P-04 نجحت 36/36 ثم 1/5 فقط في التوسعة: أخفقت اختبارات غياب الالتزام أو أي من الشجرتين أو محتوى الأساس. طابقت الإغفالات الأربعة ملفاً واحداً لكل حالة. على P-05 رفضت كلتا العمليتين في الحالات الأربع بخطأ SOURCE وفي حالة المرشح بخطأ MISSING_CHECKPOINT.
5. قارنت في تشخيص الاستعادة المنفصل تسعة مستودعات مستعادة بأصولها، مع فقد ملف واحد في أربع نسخ أو تغير بت واحد في أربع ونسخة سليمة. بيّن السجل استعادة حجز واحد. راجعت عدّاد البدايات الثلاث ورفض المحاولة الرابعة في التشخيصين المحفوظين. لا يدخل ذلك في الأربعين.
6. تحققت بتوصيل للقراءة فقط من قواعد قياس التخزين التسع ونسخها، من 120 علامة لكل قاعدة وحمولة 1MiB وشاهد التثبيت وسلامة النسخة وبصمتها. في إعادتي بلغ P95 للاكتساب 20.621ms، وانشغل الكاتب المعزول عمداً 2,039.826ms. لا أسقط أزمنة التمرين على الخدمة.
7. أعاد الأمر المذكور أعلاه 40/40 (39 مجموعة مشرف وقياس واحد)، 124.850s، صفر تخطٍ، رمز 0 في 05:45:51 UTC. بصمة تقريري `4cded10e0c9c802f23a25ade7a8afa14f2ef822450a82576d30c7e1d98903ac3` والبيان `bd2eb2c9ae7bdb73e24288434c00bb40c64cd2f11f5736c51936e3961e96d371`.
8. إعادتي 531 استدعاءً مباشراً، منها 426 نجاح نقل و102 رفض و3 انقطاعات. الفرق عن 532 للمؤلف قراءة status أقل في running أثناء الانتظار، لا حالة ناقصة. طابقت 57 لقطة تاريخ في كل تشغيل ببصمة الاستجابة وتسلسلها. ظهر حجز B بين بدء تحقق A ونهايته، ورُفض وصول تحقق منتهي الصلاحية في الحالة الأخرى.
9. لكل تشغيل 19 إيصال PASS فريداً و5 TIMEOUT وFAIL واحد. من شواهد النجاح بقي 18 سليماً بعد ضابط تحريف ملف متعمد مع احتساب الأصل المحجوب في حالة الفقد. عاينت شاهدَي التأكيد. أخطأ فاحصي الأول باعتبار قراءة متكررة إيصال كتابة؛ حصرت التطابق الحرفي بالكتابات الناجحة مع مراجعة اللقطات حسب تسلسلها. تطابقت مراجعتا الأدلة العادية والمحسّنة.
10. حالة جديدة من مفسّر مستقل بلا استيراد أداة المؤلف أو المشرف: طلبا تحقق مختلفان للحجز نفسه على حاجز واحد. في جولتين منفصلتين، 13 استدعاءً لكل جولة، حالة واحدة STATE والأخرى PASS، بداية ونهاية تحقق واحدة، ومحاولة ومراجعة واحدة؛ إعادة الإيصال لم تغيّر التاريخ. بيان 47 بنداً `1a7b3b24cb9185b575ac3195923b93262d4c1c6775950bc8796a3f69b20982db`.

## W02-S-R-03 • 2026-12-13T05:50:41Z • إعادة الاختبارات إلى مؤلفها لتصحيح شرط النجاح

1. **إعادة للتصحيح على تأليف الاختبار فقط.** على [الحالات المثبتة](https://github.com/yamanradwan1-rgb/JIWAR/blob/4ca69fd8274f6d8bbb80735a878265d3aab9e7d4/tooling/acceptance/storage_cases.py) و[الناقل](https://github.com/yamanradwan1-rgb/JIWAR/blob/4ca69fd8274f6d8bbb80735a878265d3aab9e7d4/tooling/acceptance/storage_probes.py) أجريت خمسة ضوابط سلبية منفصلة فقبلتها الأداة كلها. لم يظهر أثر مكرر حقيقي.
2. شغّلت حالات جديدة على عينات خاصة، ثم غيّرت في الذاكرة فقط نسخة الرد المعروضة على شرط الاختبار بعد حفظ بصمة الرد الفعلي. لم أعدّل مخزن المشرف أو تنفيذ المؤلف أو تشغيل الأربعين. لا تُنسب الردود المركبة إلى المشرف.
3. **S-R1، مانع:** في late_review، الأسطر 410–418، يشترط الفحص رداً فائزاً واحداً ونمو التاريخ، لا عدد آثار المراجعة. أطوال السجل الطبيعية [11،12،12]، وعدّ المراجعات [0،1،1] قبل المنافسة وبعدها وبعد إعادة الإيصال. قبل الاختبار عرضاً فيه [0،2،2] مع رقم تالٍ وبصمة وعدّ ظاهر متسقين. أكدت قراءة مستقلة وجود مراجعة واحدة فقط في السجل الحقيقي.
4. المطلوب: ثبات كامل التاريخ السابق ثم إضافة **حدث واحد فقط** من نوع review على A بواسطة المراجع المحدد worker-2، وبقاء حالة DONE مرتبطة بالمرشح والدليل الحاليين. يجب ألا يتغيّر الأثر أو الإيصال عند التكرار، وأن تُرفض الزيادة المزدوجة ولو تطابق رأس التاريخ مع العدّ.
5. **S-R2، سبب الرفض:** في سباقات الحجز والاعتماد والاستعادة لا يثبت رفض لانشغال التخزين أن مُنافساً خسر بسبب الحجز أو المراجعة. في كل من التشغيلين السليمين أظهرت سباقات الحجز الـ12 عشرة CONFLICT و12 REQUEST_CONFLICT لمغايَرة الطلب، وظهر STALE_LEASE لخاسر المراجعة وEXISTS لخاسر الاستعادة.
6. قبلت الأداة ثلاث مرات استبدال سبب خسارة السباق فقط بـBUSY بدلاً من CONFLICT في تداخل المسار، أو STALE_LEASE في الاعتماد، أو EXISTS في النقل. راجع الحاجز وقبول الفائز وأسطر race_claims:179–185 وlate_review:412–415 وtransfer. اشترط رفضاً دلالياً مناسباً، ولا تحتسب عجز التخزين أو المهلة دليلاً على سلامة الحجز.
7. في held_writer العكس مطلوب. التاريخ الحقيقي [2،2،3] ورفض BUSY ثم حجز واحد. قَبِل الفحص استبدال BUSY بخطأ ACTOR. اشترط الانشغال الفعلي وثبات التاريخ حتى تحرير القفل، ثم حجزاً واحداً للمهمة وصاحبها الصحيحين ومحافظة على بادئة التاريخ.
8. بيان المراجعة الخاص (22 بنداً): `a9353fac72097d01c204b4740f573eb6d536130b6037dcc5afb4a521c49215ad`. يتضمن بصمات بيانَي الضوابط (69 و62 بنداً) وبيان تجربة التحقق المستقلة والتقرير وبيان إعادة الأربعين. لم تُدرج سجلات أو رموز حجز في المستودع.
9. للتحقق مجدداً أعد الحالات الأربعين الأصلية والمدخل المنفصل ومجموعة الضوابط السلبية الخمسة على مرجع اختبارات جديد ثابت، وافحص عدم سقوط حالة أو تليين شرط. أي تغيير لاحق في المشرف يحتاج إعادة على بصمته. لا يعتمد هذا الحكم المشرف أو منطق مؤشرات الحجب أو الساعة أو هوية عامل حقيقية.
10. تسليم هذه الملاحظات إلى Prime للمزامنة فقط من `465daf7573cc3616f1d85f9c15b948ef8c0eab32`. الدور Worker 2 / مراجعة والحجز `checkpoint/w02-recovery` لسجل المراجعة وحده. يُحفظ الأصل المستقل للرجوع. لا تعديل لاختبار المؤلف أو اعتماد ذاتي أو دمج أو نشر.

## W02-D-R-01 • 2026-12-13T05:53:39Z • استلام المراجعة المستقلة لسجل الحجز

1. Worker 2 / مراجعة، W02-D-R وNFR-09 وS01. استلمت فحص أداة الحجز والتسليم تحت إشراف مشغّل واحد فقط. مراجعة تأليف أداة التخزين السابقة منفصلة. لا أراجع اختباراتي أو أُجيز المشرف.
2. طابقت حالة الفرع النظيف `checkpoint/w02-recovery` قبل الاستلام عند `41f9b9d3857a2d54922a14161b6b7a1bcf04caa9` بشجرة `fdfc06c6ff5fe4a7b250535be11c64fda71c6162` مع المرجع المنشور `6aa15b7bee49ecdbf5a9186fd2885c71900a028c`. لا كتابة في المشروع خارج هذا السجل.
3. راجعت AGENTS وحالة W01 وقرارات المالك وسجل المراجعة ودليل الأدلة والحماية و§12 من التكليف وS01 وW02-desk وملفّي الأداة واعتماداتها المستخدمة. لا تفويض تنفيذي أو اعتماد من سجل الحجز.
4. مرجع Prime المحلي `a0b623673be96725efb01936fa4f721ca73c180f`، الشجرة `a57c109d05200de4b22b818250e3e0862f36b929`. صدّرت مجلّدَي coordination وsupervisor من Git إلى مكان خاص جديد بلا مراجع بعيدة أو بيانات حقيقية.
5. قائمة SHA-256 للملفّين `0819ee07cc0148aa908c4b00c66adc5e02ff034d35a801b014322fe870ee72d5` ولقائمة المشرف `e6eef693241632f2005a5fc0ad082374664c64dd9b7940300530a90bf5c11716`. Python 3.12.16، Git 2.56.1.
6. بدأت `python3 -I -B tooling/coordination/test_desk.py RUN` في 05:53:09 UTC. أحتفظ بأول دليل، وأكرّر على المصدر الثابت التالي بعد مطابقة ملفات الحجز وسياسة المشرف.
7. أتحقق بطلبات مستقلة من تطابق هوية الحجز ودور المراجع، تداخل المسارات، شاهد الدور، تطابق الأب المباشر وشجرتَي النسختين. أي قَبول لطلب غير صالح يمنع التسليم في ذلك النطاق.
8. أقارن قبل وبعد المنافسة والقراءة وفقد الرد وعدّ الآثار. أختبر تقادم الساعة والجيل وتغير الدليل وفقد الذيل في نسخ مؤقتة. لا تغيير لساعة الجهاز أو لمرجع حقيقي.
9. لا يمثل التتبّع المحلي اتصالاً بعيداً أو اعتماداً، ولا دليل على هوية مستقلة أو دوام عند فقد المضيف. أبقي حواجز الإشراف وفحص Git والذاكرة الخارجيين قائمة.
10. نقطة الاسترجاع هي أصل هذا الفرع. احفظ العينات منفصلة، أبلغ Prime فوراً عن أي مانع ثم سلّم حكم المراجعة فقط على البصمات التي أعدت اختبارها.

## W02-D-R-02 • 2026-12-13T05:59:01Z • مطابقة التجربتين والمدخلات

1. Worker 2 / مراجعة سجل Prime فقط. قارنت المرجع المحلي `b8ba573eaaa89732e0d1da1eef21f15711651079` مع [P-06](https://github.com/yamanradwan1-rgb/JIWAR/blob/e8e8c9b6d2c69b308224f1146c8b8ddea93313d4/docs/autonomy/evidence/W02-desk.md) بالشجرة `b3ae4a89e206669ca7276fb399d7f0cadbb2fe74`. لم يتغير ملفّا الحجز ولا دليلهما عن التجربة الأولى.
2. طابقت 11 ثم 12 ملفاً مع كائنات Git، وفحصت القوائم قبل التشغيل وبعده. قائمة ملفات المشرف العشرة الجديدة `fd853cf4b4a8143daaa9d7912703820eaee93cb1264ff6a556fb6958f7398bd6`. تختلف عن بصمة سياسة التشغيل المشتقة من ثمانية مكونات دون ملفّي الاختبار.
3. أعدت احتساب بصمة سياسة السجل من محتوى الأداة وسياسة المشرف. تغيّرت من `b7bce1f26e7952c49c930323185ab3aa8100c763cbe3efb32419f9d9ae8c59ed` إلى `6bee32c8bca9f4083a73f3d6fe6ea916dfa50a4548faeb423dc1460fef5381cb`. القراءة المتبادلة بينهما في الاتجاهين أعادت POLICY دون تغيير الملفات.
4. أعدت أمر المؤلف في دليل جديد لكل نسخة؛ نجحت 14/14 في 15.902s ثم 14/14 في 17.958s، رمز صفر. في كل منهما 72 استدعاءً عاديّاً: 40 نجاحاً و32 رفضاً متوقّعاً، دون دمج استدعاءات طفل الساعة في هذا العدّ.
5. من القراءة المستقلة قورنت 36 خانة مخزنة في كل تشغيل بإيصالات الطلبات وتسلسل الرأس، مع تمييز خطوة عزل طفل الساعة وخانة الفساد المتعمد في أول صف بعينة منفصلة. تطابقت بصمة مجموعات الأوامر والأسباب وترتيب الآثار في النسختين.
6. في أدوات المراجع الخاصة توقّفت أولاً قبل أي طلب بسبب مجلدات حارسة لا تحتوي على مستودع. استعملت شرط غياب أصل Git الفعلي وملفاته مع قصر المسار على الدليل الخاص. ثم فشلت 15/15 عند مقارنة المهمة المخزنة بغلاف استجابة النقل بما فيه ok.
7. أبقيت الإخفاق وأعدت المقارنة بين كامل الاستجابة والمهمة المخزنة مضافاً إليها ok والرأس المحسوب، بلا حذف أي حقل للمهمة. البصمة الثابتة لفاحصي `3b5d0042283288636472fbfa63556700c24e955a8d0daa9b5e270f0b7f6883e8`. لا تعديل على المصدر أو اختبارات Prime.
8. نفّذت `python3 -I -B dreview-v3.py DESK RUN` منفصلاً على كل تصدير. لكل نسخة 14 مجموعة تحقق ناجحة وتجربة توصيف فقد مستقلة، 19 مستودعاً مصطنعاً، 164 طلباً (منها 14 بساعة طفل)، 72 رفضاً و37 قراءة مقبولة و55 أثراً مثبتاً. استغرق الأول 60.436s والثاني 62.989s؛ ليست قياسات سعة.
9. فحص مستقل لكل إيصال وبصمة طلب وترابط الصفوف وآثار القراءة ونتائج المنافسة بعد إغلاق العمليات. بصمتا تقريرَي فحص المؤلف والتجارب الإضافية `2b3fc352b7785e2e19999b964c9d588ebc2e5c360f5ff2fb67c2e8e995b8d9b2` و`c5ffe2d98dfd8199178149f1835402c471a47f124ba8928f8a42d7153c9e88cc`.
10. البيان الخاص من 30 بنداً `10409d08ebf225b99a71fa2df5dc79b5dc84ceb92a7e8e09a6046a064c0a3c2f` يضم سبع قوائم فيها 2,336 ملفاً وسجلاً منفصلاً للرابطين المصطنعين. كل ذلك خارج Git؛ الرجوع إلى المرجع الأول لا يستبدل أي حالة تجريبية.

## W02-D-R-03 • 2026-12-13T05:59:01Z • حدود اعتماد سجل الحجز

1. **اجتاز سجل الحجز والتسليم المحلي بإشراف مشغّل واحد فقط.** قارنت [التنفيذ](https://github.com/yamanradwan1-rgb/JIWAR/blob/e8e8c9b6d2c69b308224f1146c8b8ddea93313d4/tooling/coordination/desk.py) وحدوده مع التكليف، لا مع تفويض تشغيل ذاتي. لا اعتماد للتنفيذ أو المراجعة من HANDED_OFF.
2. في كل نسخة تكرر سباق مسارين متداخلين ثلاث مرات وسباق التسليم مقابل العزل ثلاث مرات أخرى. من رأس واحد ثُبّت أثر واحد في كل سباق ورُفض المنافس بـCONFLICT، وثبتت بادئة التاريخ. بعد قراءة الرأس الجديد رُفض التداخل بـOCCUPIED ومحاولة إنهاء ثانية بـSTALE.
3. رفضت الأداة مراجعاً ذاتياً أو مجهولاً وتعارض المالك والفرع ومسار الدور الآخر وأصل المسار وفرعه، وقبلت شقيقاً منفصلاً فقط. رفضت استعمال مسار شقيق غير محجوز في التسليم وطلباً بحقل اعتماد أو ساعة إضافي. لم تتغير بصمات مستودع التجربة بفعل أوامر الحجز.
4. نجح تسليم تاريخين يختلف فيهما إسناد Git مع تطابق الشجرتين. رفضت قفزة على الأصل، والأبوين معاً، واستبدال الأب المتتبَّع اللاحق بآخر مماثل الشجرة، والمرجع المحلي أو البعيد القديم. لم يُعدّ حذف سطر المعرّف إثباتاً جديداً.
5. بعد فقد الرد لم تضف الإعادة برأس قديم أثراً. العزل الصريح أتاح جيلاً ثانياً فقط، ولم يقبل الجيل الأول أو رمز حجزه لأي تسليم. عند محاكاة فقد الذيل رفضت القراءة المثبتة بالرأس الأحدث والكتابة، بينما أظهرت القراءة بدونه البادئة القديمة كما يحذّر الدليل. احفظ الرأس خارج السجل ولا تستأنف دون مطابقته.
6. بلغ التنبيه الحد في 1,200,000ms لا قبله. نجح التسليم قبل انتهاء الساعة بميلي ثانية ورُفض هو والحفظ عند 3,600,000ms، ولم يتحرر الحجز تلقائياً. تراجع الساعة أو انحرافها بأكثر من الحد أوقف القراءة. تغيّرت ساعة طفل مصطنع فقط.
7. أوقف فقد أحدث ملف دور القراءة والحجز المعتمد عليه بـEVIDENCE. لكن غياب ملف دور أقدم استُبدل لاحقاً، أو محتوى عمل غير ملف الدور، أو محتوى ثابت من الأساس، كلّ على حدة، لم يمنع القراءة. هذا فحص آخر مرجع للدور لا سلامة Git بأكمله؛ افحص التاريخ والكائنات بمعزل قبل الاستعمال.
8. رفضت الأداة ملف دور بطول 65,537 بايت بـSOURCE_LIMIT. الحد 65,536 بايت لكل مخرج Git بما فيه فرق المحتوى. خطط لأرشفة السجل مبكراً ببصماته ومراجع استئنافه، ولا تحذف تاريخه أو ترفع مواد خاصة. أُبلغ Prime بالحدود الثلاثة.
9. الهوية والعزل المادي وإثبات الاتصال بالمرجع العام وقرار المراجعة واستبعاد المواد الحساسة مسؤوليات منفصلة. لا إثبات لاسترداد المضيف أو استمرارية الزمن أو CI أو تغطية المنتج. لا حكم هنا على أداة التخزين أو المشرف.
10. أسلّم إلى Prime هذا السجل وحده على `checkpoint/w02-recovery` من `41f9b9d3857a2d54922a14161b6b7a1bcf04caa9`. أبقِ السجل يدوياً تحت الإشراف عند غموض الحالة، وأعد التحقق عند تغيّر السياسة أو الأداة. لا نشر ولا دمج ولا تفعيل ضمن هذا الحجز.

## W02-S-R2-01 • 2026-12-13T06:00:39Z • استلام إعادة المراجعة

1. Worker 2، مراجعة W02-S-R2 وNFR-09 وS01. لا اعتماد للمشرف.
2. قرأت AGENTS وسجل الدور والتكليف و§12 وعقد 1.3.
3. الفرع النظيف `checkpoint/w02-recovery`، الأصل `fed067de29410742e6d087b28b212d4dbbb62123`.
4. الحجز لهذا السجل فقط؛ أبقي الأدلة خاصة.
5. أقارن S-05 المرفوضة مع S-06 على P-06 من تصديرين معزولين.
6. أتحقق من رفض التحريفات الخمسة دون تليين الاختبارات.
7. أضيف ضابطاً لسبب رفض النتيجة المتأخرة.
8. أحتفظ بإخفاق المؤلف الأول ولا أعدّ إعادة الاختبار بديلاً عنه.
9. أنتظر إشارة انتهاء تجربة المؤلف قبل الأربعين.
10. أرفع الموانع إلى Prime؛ الرجوع إلى الأصل أعلاه دون تعديل الأداة.

## W02-S-R2-02 • 2026-12-13T06:15:28Z • S-06 وسبب الإعادة

1. Worker 2، مراجعة S01. طابقت `fed067d` مع `bbdde88` قبل مواصلة الحجز.
2. على `1977b4f` رُفضت تحريفات S-R1/2 الخمسة، ومعايرة عادية ومحسّنة 7 سليمة و29 مرفوضة.
3. راجعت فهرسَي المؤلف 260 و280 بنداً، و15 مجموعة محددة على P-05؛ لا ينتقل نجاحها.
4. بقيت 39/40 على P-06 حمراء: TIMEOUT ثم حجز B في سجل الردود، لا دليل قبول نتيجة متأخرة.
5. إعادة المؤلف 40/40، 534 استدعاءً بينها EXPIRED. طابقت فهرسَي 941 و940 وأربعة ملاحق (814 ملفاً).
6. قبل شرط S-06 ثلاث صور BUSY وACTOR وSTORAGE بدل EXPIRED؛ أعدت ذلك بجدولة مصطنعة في الوضعين.
7. في تجربة جديدة ردّ المشرف فعلاً EXPIRED. بدّلت نسخة الرد إلى BUSY فقط بعد حفظ بصمته، فقبلها الاختبار وصالح المهمة.
8. أبلغت Prime بمانع S-R3. الخلل في معيار الاختبار لا المشرف. أُجّلت إعادتي للأربعين إلى المدخل المصحح.
9. بقيت أخطاء الفاحص الخاص محفوظة، وصححت خطأ كتابة وتداخل اسم دالة الإحصاءات قبل مطابقة الأدلة.
10. بيان 193 بنداً `f6044da288d539dcc67966d7e9fd4b83af0794b753955b59e36e894b8d70af9c`؛ لم يُستبدل أي إخفاق.

## W02-S-R2-03 • 2026-12-13T06:15:28Z • حكم S-08

1. بعد إشارة Prime طابقت شجرة `b072f9c` و`df769b9` وهي `03e361d6425e3f2e429822bc8c39130b71af68dd`. بقيت المجموعات الأربعون بالترتيب.
2. قارنت التغييرات وآثار المؤلف في 12 فهرساً (993 بنداً): 6 تجارب تداخل، 9 تحريفات مرفوضة و3 حالات فوات بقيت فاشلة. المعايرة عندي 12 سليمة و61 مرفوضة عاديّاً ومع -O.
3. `python3 -I -B tooling/acceptance/storage_probes.py CLI RUN`، تصديران جديدان. 06:11:31–06:13:10 UTC، 98.199s، صفر، 40/40 من أول مرة بلا تخطٍّ.
4. 546 استدعاءً: 441 رمز صفر و102 رفض و3 انقطاعات. طابقت 62 لقطة تاريخ مع بصماتها و120 علامة مع نسخة القياس. 19 PASS و5 TIMEOUT وFAIL واحد للتحقق الفريد، مع ضابطي التحريف والحجب.
5. S-R1/2: تاريخ الموافقة 11 ثم 12 ثم 12 وقرار واحد للمراجع الصحيح؛ القفل 2 ثم 2 ثم 3. رُفض العرض المضاعف وأسباب الرفض الخاطئة الأربعة.
6. S-R3: بعد رصد RUNNING فقط يُرسل طلب B. التاريخ العادي 4 ثم 7 بمهلة 750ms. عند 60001ms: 4 ثم 6 ثم 7 ثم 8، حجز B بلا ختام تحقق A، رفض EXPIRED ثم مصالحة وحجز واحد للجيل الثاني.
7. رفض الاختبار الآن تبديل EXPIRED إلى BUSY وكذلك إضافة SHA إلى الرفض؛ كلا السجلين الحقيقيين توقف عند ستة أحداث بلا مصالحة. لم تتغير المهلة ولا يُضمن ترتيب الجدولة.
8. ضابط جديد: إلغاء إدخال معلّق، ومحاولة إرساله لاحقاً، وإرسال ثانٍ بعد الأول. مُنعت المحاولتان وبقي أثر واحد بعد إعادة الإيصال. وفي سباقَي التحقق المنفصلين على الحجز نفسه PASS وSTATE ومراجعة واحدة لكل سباق.
9. فهرس التشغيل 941 بنداً `081e3a14653d4019e3d5d582cfa613ac24c67023ad203c4bb9028fb95bfbdbc3`. البيان الخاص 1,224 بنداً `a24093e64440449d95068c5a533108c9c9f0f2b7264cbe67722ddfac2aa6fbd3`.
10. **قبول تأليف الاختبارات فقط.** تسليم السجل إلى Prime من `fed067d` على `checkpoint/w02-recovery`. لا اعتماد للمشرف أو التشغيل الذاتي أو نشر؛ تغيّر المدخل يتطلب إعادة.
