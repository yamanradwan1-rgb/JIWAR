# معمارية قابلة للنمو وتخفيف تعقيد الكود

ابدأ بتطبيق خلفي واحد منظم إلى وحدات مستقلة Modular Monolith داخل Monorepo، وعامل خلفي منفصل التشغيل عند الحاجة. انقل المسارات تدريجياً خلف عقود، وحافظ على الواجهات الموثقة. لا تفصل خدمة موزعة إلا عند قياس اختناق مستقل أو حاجة عزل أو إصدارات مختلفة مع حساب كلفة التشغيل والتعافي. لا تفترض Kubernetes أو Kafka.

## خريطة مستهدفة، تنشأ عند الطلب

| الموقع | الملكية والحدود |
|---|---|
| apps/guest-web وhotel-web | تجربة الهاتف والموظف. يمكن البدء بتطبيق React الحالي بمسارات مستقلة حتى تبرير الفصل |
| apps/merchant-web وrestaurant-web وhq-web | إضافات معزولة وإدارة داخلية خاصة. لا تُضمّن صلاحيات الإدارة في حزمة الضيف |
| apps/api وworker | تركيب المسارات وحالات الاستخدام، تشغيل تسليم الأحداث وإعادة المحاولة |
| packages/ui وdesign-tokens وi18n | مكونات مشتركة، هوية جِوار وتخصيص الفندق واللغة |
| packages/contracts وapi-client | OpenAPI وأنواع نقل مولدة وفحص توافق. لا تصدّر نماذج قاعدة البيانات للمتصفح |
| packages/database وobservability وtesting وconfig | اتصال وترحيلات ورصد وبيانات اختبار وقواعد أدوات، دون نقل قواعد الأعمال إلى مجلد مشترك عام |
| modules | حدود الأعمال أدناه |
| tests | contracts وintegration وe2e وaccessibility وperformance وresilience وregression |
| infrastructure وscripts وtooling وautomation وdocs | إعداد بيئات، أدوات المشروع، تشغيل الوكلاء، وثائق وقرارات |

الوحدات المقترحة: identity وtenancy وproperties وrooms وstays وstaff وdepartments وservices وservice-requests وdining وmenus وpricing وorders وpromotions وdelivery-locations وnotifications وanalytics وgifts وpartners وvouchers وbilling وaudit وintegrations. لا تنشئ مجلدات فارغة أو billing فعلياً قبل قرار النطاق.

داخل orders مثلاً: domain/order وorder-status وorder-rules للقواعد الخالصة، application/create-order وcancel-order وassign-order للحالات، infrastructure/order-repository وorder-events للتخزين، api/routes وschemas للنقل، tests وindex.ts للعقد العام. تعتمد البنية الخارجية على الداخل. لا React أو Fastify داخل domain. لا يصل نطاق إلى الجداول أو التفاصيل الخاصة بنطاق آخر دون منفذ معلن. تجنب الارتباط الدائري وافحصه آلياً.

## الأدوات المرشحة

حافظ على React وVite وTypeScript Strict وReact Router. TanStack Query لحالة الخادم، Zustand لحالة UI معقدة عند الحاجة، React Hook Form وZod للتحقق، Node.js وFastify وPostgreSQL وOpenAPI. قارن Drizzle وKysely. اختبر pnpm Workspaces قبل ترحيل npm ولا تعتمد قفلين. Turborepo عند قياس فائدة. قارن وظائف PostgreSQL مع BullMQ وRedis. تخزين S3-compatible للوسائط عند الحاجة. Docker للبيئات القابلة للإعادة. CI سحابي مناسب، Terraform بعد اختيار الاستضافة فقط. الأدوات مرشحة ولا تستلزم تثبيتها كلها. راجع [الدراسات](plans/README.md).

## ميزانية الصيانة

- مؤشرات تنبيه تقريبية: دالة 40 سطراً وملف 300، ومراجعة مبررة بعد 500، تعقيد دوري 10، تعشيق 3، تكرار جديد أقل من 3%. لا تقسّم شكلياً لاسترضاء أداة. استثنِ المولّد والترجمات مع سبب.
- صفر دورات اعتماد أو any غير مبرر أو كود جديد ميت أو اختبارات متروكة بلا تتبع. لا تُكرّر حساب السعر أو الإذن. ابحث قبل إضافة مكوّن أو مكتبة، وسجّل بدائلها وحجمها وترخيصها. افصل إعادة الهيكلة عن المزايا.
- ESLint وTypeScript وPrettier للتنسيق والصحة، Knip للكود الميت، dependency-cruiser للحدود، jscpd أو Sonar للتكرار، StrykerJS للطفرات عند الحاجة. اختر أقل مجموعة تثبت الشروط. لا تعفِ الكود من بوابة بسبب أخطاء تاريخية في مجلد العروض.

## الانتقال من الموجود

ابدأ من src/features/hotel-commerce/{store,pricing,selectors,seed,types} وواجهات guest وhotel. ثبّت السلوك باختبارات توصيف، انقل القواعد الخالصة للخادم، ضع واجهة بيانات تسمح بالتبديل بين fixtures ومصدر الخادم في الاختبار فقط. انقل مساراً رأسياً كاملاً ثم أوقف بيانات المثال فيه. لا تستخدم fallback صامتاً إلى بيانات مزيفة عند فشل API. ارفض إصدار تشغيل يحتوي زر نجاح وهمي أو ساعة ديمو تتحكم في الإنتاج.

[فهرس التشغيل](README.md)
