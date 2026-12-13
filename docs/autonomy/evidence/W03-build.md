# W03-C · بناء تجريبي من مصدر خضع للمراجعة

**اكتمل فحص المؤلف المحلي فقط.** [العقد](W03-contract.md) ·
[الباني](../../../tooling/ci/build.py) · [المدخلات](../../../tooling/ci/inputs.py) ·
[الاختبارات](../../../tooling/ci/test_build.py) · [سجل الدور](../memory/prime/integration.md).

في 2026-12-13 الساعة 07:06 UTC طابق رأسَا main وintegration أصل
الديمو `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. لم تُظهر
قراءة GitHub حماية للرأسين أو مجموعات قواعد، ولم تكن Pages مفعّلة.
لا نستنتج من ذلك غياب توصيل خارجي. انحصر تفويض المزامنة في نقاط
عمل منفصلة بعد التحقق من الوجهة وربط النشر. لا دمج ولا تعديل
للسياسة أو الحساب. لم نُنشئ سير عمل عن بُعد أو معاينة مستضافة.
هذا المشروع **غير جاهز للإصدار**.

## ماذا نفّذنا؟

قرأ الباني الأجسام مباشرة من Git، بدون استبدال مراجع أو تنزيل
تلقائي أو مرشحات مساحة العمل. تحقّق من الشجرة وقائمة الأجسام
و258 ملفاً عادياً، مجموعها 8,114,118 بايت. ثبّت الاعتماديات من
نسخة خاصة لمخبأ الحزم المجهزة سلفاً. يطبّق هذا الملف قيود بيئة
Linux التجريبية نفسها، لا مساراً عاماً لبناء فروع غير موثوقة.

بيئة التكرار: Python 3.12.16، Git 2.56.1، Node 24.24.0، npm 11.21.3.
استُخدم TypeScript 5.9.3 وVite 7.3.8 من القفل. تأكدنا من رقم
الإصدار لكل حزمة مثبتة ومطابقة حقول التكامل في القفلين بمراجعة
منفصلة. لا يغني تحقق القفل عن تدقيق كل بايت من الأدوات المثبتة.
بقي تحذير تقادم ESLint 9.39.5.

### طريقة إعادة الفحص

استخدم نسخة منفصلة مُراجعة من `tooling/ci` تتضمن الملفات الثلاثة
فقط. يجب التحقق من ملفات المنفّذ قبل تشغيلها خارج سياق المرشح.
المدخل `REPO` هو جذر Git محلي موثوق يتضمن المرجع الثابت، و`CACHE`
مجلد خاص يحتوي `_cacache` لحزم القفل فقط. `PRIVATE` مجلد خاص
منفصل جديد. كلاهما للمالك وحده بوضع 0700. لا روابط أو مجلدات
متداخلة. استخدم مسارات مطلقة وبيئة خالية من بيانات الدخول وPATH
موثوقاً. مثال من الجذر الذي يحوي الأدوات المراجعة:

```sh
set -eu
umask 077
revision=f3ab5182dfe1de64e681cf0b9f6ae8843041031f
runner=483773493a0629fd7c274b15f976318deb3908201bb31782b729eab072461e5b
sha256sum tooling/ci/build.py tooling/ci/inputs.py > "$PRIVATE/runner.sha256"
test "$(sha256sum "$PRIVATE/runner.sha256" | cut -d' ' -f1)" = "$runner"
run=$(python3 -I -B -c 'import secrets; print(secrets.token_hex(16))')
python3 -I -B tooling/ci/build.py "$REPO" "$CACHE" "$PRIVATE" "$revision" "$run" "$runner"
python3 -I -B tooling/ci/test_build.py "$REPO" "$PRIVATE/tests" "$PRIVATE/$run/result" "$runner"
sha256sum -c "$PRIVATE/runner.sha256"
```

لا تستخدم دليل تشغيل سابق ولا شيفرة مرشح غير مراجع. استخرج الأوامر
من مرجع موثوق آخر عند حدوث اختلاف. لا ترفع المجلد أو مخرجاته إلى
المستودع العام. عند الانقطاع لا تُفسَّر نتيجة ناقصة أو سجل قديم
على أنها نجاح. افحص الدليل من جديد واقرن أي تكرار بقرار جديد.

## نتائج التشغيل

**الإخفاق الأول محفوظ.** في 07:03 UTC أوقف الباني العملية الأولى
بعد تثبيت الحزم، برمز `CHANGED`، بعد 12.417 ثانية. تبيّن أن قراءة
ملف سليم حدّثت توقيت الوصول. أعاد ملف ذو محتوى ثابت إنتاج المشكلة.
صار الفحص يقارن هوية الملف وسماته وطوله ووقتَي تعديل البايتات
والبيانات الوصفية بالنانوثانية على المسار والواصف، دون اعتبار
تاريخ القراءة تغييراً للمحتوى. بقي فحص البصمة إلزامياً. يسجّل
المنفّذ الآن رمز خروج كل أمر قبل قراءة تشخيصه. لا إيصال من المحاولة
الأولى. بصمة المنفّذ الأول:
`97a4ba607af7e40d2623cc2e73fac4e74be81be442c218b2d1f3a5fb373d4079`.

**تصدير جديد، 07:04:06 إلى 07:05:45 UTC.** اكتمل في 98.934 ثانية
بإعداد تشغيل واحد وتزامن مع أعمال أخرى على المضيف. ذروة الذاكرة
المقاسة لعملية مفردة 597,364 KiB. ليست هذه الأرقام قدرة خدمة.

| الأمر | الزمن بالثواني | النتيجة المشاهدة |
|---|---:|---|
| `npm ci --offline --ignore-scripts --no-audit --no-fund` | 13.907 | 182 حزمة |
| `npm run typecheck` | 26.553 | خروج صفري |
| `npm run lint` | 15.910 | خروج صفري |
| `npm run build` | 37.438 | 112 ملفاً، 4,562,825 بايت |
| `npm run test:e2e -- --list` | 3.056 | 270 حالة في 16 ملفاً، لم تُنفّذ |

تطابقت ملفات البناء المصدّرة مع الناتج والمرجع المعلوم، وتطابق
القفل وقائمة المصدر قبل التشغيل وبعد كل مرحلة. راجع [البصمات
المرجعية](W02-result.md) وتفاصيل [حصيلة المتصفح السابقة](W00-reconciliation.md).
لم نعتبر 21 إخفاقاً و12 حالة متعذّرة نجاحاً. تم التحقق من مخرجات
الأوامر والنسخ المثبتة والملفات بأداة مستقلة عن وحدات الباني.
بصمة ملخص المطابقة الخاص:
`ea05ebfeb7c8949df5a26a3cc6bb0d9d9836aedf130984b1d8788d296ea01ec5`.

**اختبارات المؤلف:** نجحت 19/19 في 11.571 ثانية، و19/19 عند استخدام
`-O` في 19.072 ثانية. هذه نفس الحالات، لا 38 حالة فريدة. رُفض
مرجع قديم وبصمة منفّذ غير مطابقة وضوابط مدخلات وروابط وقفل متغيّر
وحزمة معدّلة وترتيب ناقص أو معكوس ومخزون غير مطابق. اختُبر انقطاع
برنامج فرعي بمهلة منفصلة. وفي اختبار حقيقي بمخبأ ناقص عاد npm
بالرمز 1 و`ENOTCACHED`، ولم يبدأ فحص الأنواع أو يظهر إيصال، ورُفض
تكرار التشغيل فوق مجلده. لا تعطي هذه النتائج صلاحية اعتماد ذاتي.

### هل تكفي وصفة الإعادة وحدها؟

نفّذنا كتلة الأوامر المنشورة أعلاه حرفياً من تصدير ثانٍ للملفات الثلاثة
في 07:09:33–07:11:18 UTC. شمل الزمن البالغ 105.333 ثانية البناء
ثم اختبار المؤلف 19/19 ثم فحص بصمة المنفّذ. تطابقت ملفات البناء
الـ112 وقائمة الاختبارات وبيان الأثر، أي 114 ملفاً متطابقاً من 115؛
اختلف معرّف التشغيل وحده في إيصال البناء. تحقّقت قراءة مستقلة للآثار
من بايتات المصدر والنتيجة والإصدارات ومخارج الأوامر الخمسة وبصمات
التشخيص، لا من ظهور كلمة نجاح. ليست هذه إعادة بواسطة مراجع آخر.

- بصمة كتلة الأوامر، مع LF أخير: `78a0ab729abbf731604a0c6968d8cabeaadf081cfc1dc17b4358f05b0daae6f7`.
- بصمة ملخص المطابقة الثاني: `f3895c63e06a6d4e1609d4e395bdbb8668a37ebeba1719402b2a7c69d91f8aca`.

عند تكرار فحص المراجع، يحتفظ بنسخة جديدة وبهويّة تشغيل أخرى.
يراجع حالات الفشل وناتج الاختبار الأول قبل أي مطابقة إيجابية مع G.
لا يمر مسار مرفوض أو مشكوك فيه إلى V.

## حدود Git والفحص

تُقرأ حالة المصدر والصلاحيات من جديد قبل التسليم. وجود صلاحية
حساب إدارية ليس إذناً بتعديل إعدادات GitHub. لا تملك شيفرة الكشف
أو البناء أو مراجعة الأثر صلاحية نشر أو دفع أو دمج، ولا تعطي هذه
التجربة رابط متابعة. تُحفظ مدخلات الفحص وسجلاته خارج Git العام.
لا يُقبل أي محتوى لمجرد صدوره على اسم فرع معروف.

تسمح [الفروع المحمية](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
و[مجموعات القواعد](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
بتطبيق ضوابط على المستودعات العامة حتى في الخطة المجانية. لا
يفيد ذلك أن الضوابط فُعّلت على هذا المستودع. قبل اعتماد فحص
مطلوب، أثبت صلاحية هوية التطبيق المصدِر، وما يُنفذ على رأس
التكامل النهائي، وتوفر نتيجة حديثة واسم مستقل لا يختلط بمهمة
أخرى. يقبل GitHub بعض النتائج المتخطاة أو المحايدة بوصفها غير
مانعة؛ لا نعتمدها نجاحاً لاختبار إلزامي. راجع
[حدود الفحوص المطلوبة](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks).

**سياسة مقترحة غير مفعّلة:** يُرفض التحديث المباشر للفروع المحمية
والحذف والاستبدال القسري. يلزم مسار مراجعة لا يصرّح للمؤلف
بالموافقة لنفسه. تُقارن النسخة المراجعة بأحدث رأس بعد أي تغيير،
وتُختبر نتيجة التكامل قبل اتخاذ القرار. تبقى مسارات العمل
المصرّح بها منفصلة عن هذه الفروع. ما دامت الهويات تتشارك حساباً
واحداً، لا تُحتسب تعددية سجلات الفريق تعددية مراجعين على GitHub.
لا نفعّل شرطاً يستحيل تحقيقه، ولا نسمح بتجاوز تلقائي بديلاً عنه.
يُختبر أولاً في نطاق معتمد قبل تغيير سياسة المستودع.

## ما يضمنه التثبيت وما لا يضمنه

[تثبيت npm من القفل](https://docs.npmjs.com/cli/v11/commands/npm-ci/)
لا يُنشئ عقد اعتماديات جديداً عند نقص القفل. تعني
[خيارات التشغيل](https://docs.npmjs.com/cli/v11/using-npm/config/)
هنا منع طلبات الشبكة من مُثبّت npm وتعطيل مراحل التثبيت التلقائية،
لا عزل كل شيفرة npm أو منع تشغيل برنامج طُلب صراحة. لذلك تُشغّل
أوامر المشروع من المرجع الذي رُوجع فقط، ويُرفض مدخل بديل قبل
التشغيل. لا توجد حاوية مستقلة أو هوية موثوقة مستقلة بمجرد حذف
متغيرات البيئة. يُستخدم [سرد Playwright](https://playwright.dev/docs/test-cli)
لإثبات مخزون الحالات، وليس لتنفيذها.

## G2-W03-C2 · 2026-12-13 12:18 UTC · author correction, not reviewer acceptance

[Original RETURN at RC-04](../memory/worker-1/review.md). The G1 review was correct: an end-of-line assertion could accept a terminal LF inside the run value, and direct byte reads treated links to equal content as if they were independent descriptors. This was a defect in the check, **not** evidence that the builder produced such an output. Do not replace the earlier failures with this rerun.

The original private output was unavailable. Re-fetched the exact package-lock dependencies into a private cache without install scripts, then ran the pinned builder offline on the reviewed Git source above. Its runtime fingerprint is still `483773493a0629fd7c274b15f976318deb3908201bb31782b729eab072461e5b`. Installation (182 packages), typecheck, lint, compilation and test inventory succeeded. The same 112 files, 4,562,825 bytes, artifact manifest and 270-case inventory matched. Playwright discovery did **not** execute the 270 cases. No deployment or approval.

Re-ran the documented isolated CLI on six disposable copies, checking file types, link counts and content fingerprints before and after. Only the specified entry changed in each copy. All sample fingerprints matched across the two rounds. Re-create these controls outside Git, never in place on a real result. Use fresh private directories and the identical expected runner.

| Input on a copy | Original test exit | C2 exit |
|---|---:|---:|
| Unmodified | 0 (19/19) | 0 (21/21) |
| 32 hex digits then LF inside JSON run value; canonical JSON | 0 | 1 |
| Same-byte link replacing receipt.json | 0 | 1 |
| Same-byte link replacing inventory.txt | 0 | 1 |
| Same-byte link replacing artifacts.sha256 | 0 | 1 |
| 33 hex digits | 1 | 1 |

The additional two regression methods first failed against the old logic: seven reported failures (run, three symbolic links and three hard links). C2 requires full string matching and reuses the bounded single-link regular-file reader for every descriptor, including when preparing controls. It checks the descriptor bytes against the actual recomputed manifest. All 21 methods passed both normally and with Python optimization enabled. On invalid inputs the process fails, sometimes at multiple dependent methods; those errors are not independent trials.

SHA-256 receipts for the local test records (not authentication):
- Original CLI matrix: `cdfc4b0537391a0f3fbe82ebeddd2995b72ec6ce7110c1a174c4fa5152c120e1`.
- C2 CLI matrix: `64da708c69af91bb21004c768c9d8c737772006c05526762ff1bf90497b516f3`.
- Initial seven failures: `39816739ccb7b24e34fc72604bfdf0e87c3bf5a28e4659017a28e00e488147af`.
- Optimized test run: `fd0686d67405758a231a3e94a62bc23b522c79995f4cbecec0b764b5c04b6fe6`.
- Corrected test module: `f060a1ff97cb9db5740b56ce539a43983971feb20c02466b7e1d87b9202fa499`.

Worker 1 must independently review this correction and the pinned result before a review decision is consumed. This check still assumes a private, quiescent, trusted lab and the W03 demo profile only.
