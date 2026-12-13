# JIWAR | جِوار

ابدأ من [AGENTS.md](AGENTS.md) في كل جلسة ومهمة. [دليل العمل السحابي](docs/autonomy/README.md) و[المتطلبات](docs/autonomy/05-requirements.md) و[الدراسات](docs/autonomy/plans/README.md) و[حالة الجاهزية](docs/autonomy/14-status.md).

## الوضع الحالي

محاكاة محلية بواجهات React وTypeScript وVite. الطلبات الداخلية والعروض تعتمد على بيانات متصفح تجريبية. لا توجد مصادقة فندقية إنتاجية أو تسوية مالية أو مزامنة خادم معتمدة. لا تدخل بيانات حقيقية. المعاينة الخاصة للتطوير فقط. لا نشر للعميل من هذا المستودع.

## تشغيل محلي

استخدم إصدار Node.js مدعوماً ومتوافقاً مع Vite وملف القفل (تم الفحص على Node 24). من نسخة نظيفة شغّل npm ci ثم npm run dev -- --port 4173. افتح http://127.0.0.1:4173/. المسارات الأساسية /guest و/hotel و/restaurant و/restaurant/cashier و/merchant و/demo و/design-system. واجهة HQ غير مطروحة في العرض.

- npm run typecheck ثم npm run lint ثم npm run build.
- npm run test:e2e بعد تجهيز متصفح Playwright. على Windows يمكن ضبط PLAYWRIGHT_CHANNEL على msedge عند توفره. لا تستخدم خادم اختبار مجهولاً على 4173.
- بعض الاختبارات تكتب صوراً في docs/reviews. المخرجات المولدة مستبعدة من Git. تبقى [قواعد استيراد الصور](docs/reviews/phase01-4-premium/hilton-final/IMPORT.md) و[سجل الموافقات](docs/reviews/phase01-4-premium/hilton-final/APPROVALS.md) مرجعين للحقوق. وجود صورة تجريبية لا يجيز نشرها.

## العمل الجماعي

main للنسخة المعتمدة وintegration للتكامل، مع فرع منفصل لكل مهمة. [تسليم المهمة](docs/autonomy/16-handoff.md) و[التنبيهات ونقاط GitHub](docs/autonomy/17-monitoring.md). لا ترفع ملفات الأرشيف أو الأسرار أو النصوص الشخصية.

## Local preview photography

The public repository omits the 21 private presentation images in public/images/hilton-preview/. Use approved local assets for the corresponding screens and image checks. A fresh clone will not display those photographs. Keep the local folder out of public commits and public builds.
