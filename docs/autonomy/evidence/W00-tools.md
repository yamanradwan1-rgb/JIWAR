# W00-TOOLS: فحص تشغيل PostgreSQL في مساحة الاختبار

Worker 1، التشغيل، 2026-12-13 UTC. أساس المشروع `f3ab518`؛ نقطة استلام المهمة `cb083bd` في `checkpoint/w00-backend`. [سجل التشغيل](../memory/worker-1/operations.md) · [معيار التحقق](../10-verification.md) · [حدود S06](../plans/S06.md). المراجع: Prime.

**التخزين الفردي يعمل؛ اتصال العملاء محجوب.** أعادت محاولتان منفصلتان لتشغيل خدمة عبر مقبس Unix الخطأ `Operation not permitted`. نجح اختبار حفظ علامة واستعادتها بعملية PostgreSQL واحدة تستقبل SQL من الدخل القياسي، بلا خادم اتصالات. لا يصلح هذا الوضع لاختبار API أو تطبيق الصلاحيات أو تزامن معاملتين. لا بد من بيئة تسمح باختبار عملاء مستقلين قبل اعتماد تلك النتائج.

| الفحص | النتيجة في هذه البيئة |
|---|---|
| أصالة الحزم والقابلية للتشغيل | PASS: فهرسان موقّعان، ثلاث حزم متطابقة بينهما، ست أدوات بالإصدار نفسه |
| بدء خدمة Unix فقط | BLOCKED: صفر من محاولتين. لم يُفتح مستمع IP، ولم تصل التجربة إلى كتابة علامة بعميل |
| حفظ وفتح نظيفان بلا اتصالات | PASS: 19/19 في مجموعة جديدة ثم 19/19 في أخرى، بالنتيجة نفسها |
| عملاء متزامنون أو ترحيل أو استعادة بعد حادث | لم تُنفّذ. لا اعتماد لترحيل أو صلاحيات أو عزل عقارات أو سعة |

## المصدر والقيود

Linux amd64، Debian 13، glibc 2.41، حساب غير جذري. لم تكن `docker` أو `postgres` أو `initdb` أو `pg_ctl` أو `pg_isready` أو `psql` في PATH. وُجدت مكتبة libpq المطابقة، وأثبت `cmp` تطابقها مع المستخرجة. استُعملت أدوات sqv 1.3.0 وdpkg-deb 1.22.22 وPython 3.12.16 محلياً. هذه ليست صورة CI أو اختيار نسخة إنتاج.

اخترنا [حزم التوزيعة الرسمية](https://www.postgresql.org/download/linux/debian/) من [Debian](https://packages.debian.org/trixie/postgresql-17) و[عميلها](https://packages.debian.org/trixie/postgresql-client-17)، بلا إضافة مستودع أو تشغيل مثبّت أو تعديل نظامي. اتبعنا [سلسلة تحقق Debian](https://manpages.debian.org/trixie/apt/apt-secure.8.en.html) بمفاتيح المضيف، وقارنّا هويات الموقّعين مع [مفاتيح الإصدار](https://ftp-master.debian.org/keys.html). تحققت ثلاثة تواقيع على [الفهرس الثابت](https://deb.debian.org/debian/dists/trixie/InRelease) بتاريخ 2026-11-21، منها مفتاحا أرشيف وإصدار trixie. تحقّق توقيعان على [الفهرس الأمني](https://deb.debian.org/debian-security/dists/trixie-security/InRelease) بتاريخ 2026-12-12، منهما مفتاح أمن trixie. كان صالحاً عند القياس حتى 2026-12-19.

هذه بصمات اللقطة عند الفحص، لا بديل عن إعادة مصادقة الفهارس المتجددة. طابقنا الأصل والاسم الرمزي والصلاحية والحجم وSHA-256 لفهرس `main/binary-amd64/Packages.xz` ثم لكل حزمة، واسم الحزمة والإصدار والمعمارية قبل الاستخراج. اتفق فهرسا Debian على الحزم الثلاث `17.12-0+deb13u1`، amd64.

| المادة | بايت | SHA-256 |
|---|---:|---|
| trixie Packages.xz | 9,679,304 | `be3d7d96a040eda0505c1808cccc67f183bbc05dff0842c50f88e6c396557412` |
| trixie-security Packages.xz | 328,776 | `cc6a6395c3d63d4f4ecdfe3a5495a14d13ab2497e943092c1cb1bcf600f106c4` |
| postgresql-17 | 16,760,112 | `72443dcedfa0bdfa79dafdf414c18498b89929eeee1555e987c87154f3082fea` |
| postgresql-client-17 | 2,066,524 | `53466b127f3f6e95c7a30352db7fcdd7b83d2143a03efbdcd005032b5047aa83` |
| libpq5 | 235,572 | `b93ae6e06672919c28eb018e7e13af34f1a94fc357f21e28488d339faf53ec98` |

أهم الأوامر، بأسماء متغيرات بدلاً من المسارات الخاصة. `KEYRING` حلقة الثقة المحلية الخاصة بالتوزيعة، و`ROOT` مجلد التجربة الفارغ المحمي 0700، و`DEB` إحدى الحزم التي تحقّقنا منها. [sqv](https://manpages.debian.org/trixie/sqv/sqv.1.en.html) يكتب المحتوى المتحقق منه إلى ملف مُسمّى؛ [الاستخراج](https://manpages.debian.org/trixie/dpkg/dpkg-deb.1.en.html) ليس تثبيتاً.

```sh
umask 077
sqv --keyring "$KEYRING" --signatures 3 --cleartext InRelease --output Release
sqv --keyring "$KEYRING" --signatures 2 --cleartext InRelease-security --output Release-security
sha256sum Packages.xz Packages-security.xz "$DEB"
dpkg-deb --field "$DEB" Package Version Architecture
dpkg-deb -x "$DEB" "$ROOT/local"
B="$ROOT/local/usr/lib/postgresql/17/bin"
export LD_LIBRARY_PATH="$ROOT/local/usr/lib/x86_64-linux-gnu"
for tool in initdb postgres pg_ctl psql pg_isready pg_controldata; do "$B/$tool" --version; done
```

## نتيجة المحاولتين عبر Unix

كل محاولة في دليل عمل جديد، مع HOME اختباري وبيئة تشغيل محدودة ومسار أدوات مقيّد و`LC_ALL=C` و`TZ=UTC`. `D` مسار بيانات غير موجود مسبقاً و`U` مجلد مقبس فارغ بصلاحية 0700. سجّلنا الإعدادات في ملف التهيئة الجديد قبل أي بدء: `listen_addresses=''`، `unix_socket_directories` للمجلد الخاص وحده، `unix_socket_permissions=0700`، `port=56439`، `jit=off`، `shared_buffers='16MB'`، `max_connections=12`. الرقم جزء من اسم المقبس؛ لا اتصال TCP. [العناوين والصلاحيات](https://www.postgresql.org/docs/17/runtime-config-connection.html) · [المصادقة المحلية](https://www.postgresql.org/docs/17/auth-peer.html).

هذه الأوامر توثّق المحاولتين، وليست دعوة لتكرارهما في بيئة تمنع إنشاء المقبس. لم نغيّر وجهة الاتصال عند الرفض.

```sh
"$B/initdb" -D "$D" --auth-local=peer --auth-host=reject --no-locale --encoding=UTF8 --data-checksums
# بعد تطبيق الإعدادات المعزولة والتحقق منها حصراً
"$B/postgres" -D "$D" -C listen_addresses
"$B/postgres" -D "$D" -C unix_socket_directories
"$B/pg_ctl" -D "$D" -w -t 20 -l "$LOG" start
"$B/pg_ctl" status -D "$D"
"$B/pg_isready" -h "$U" -p 56439 -t 2 -d postgres
"$B/pg_controldata" "$D"
```

نجحت التهيئة وفحوص ما قبل البدء الخمسة في الحالتين. استغرقت التجربتان 12.952 و9.810 ثانية من التهيئة حتى الفشل. أُعيد الفحص مرة واحدة بإذن بيئة التشغيل. تعذّر إنشاء مقبس Unix وأعاد `pg_ctl start` الرمز 1 في المرتين، وتوقف الخادمان تلقائياً. لم يُثبت سبب أدق للرفض. تحقّقنا بعدهما من الرمز 3 لـ[حالة الخادم](https://www.postgresql.org/docs/17/app-pg-ctl.html)، والرمز 2 لـ[فحص الاستجابة](https://www.postgresql.org/docs/17/app-pg-isready.html)، وحالة `shut down` من [ملف التحكم](https://www.postgresql.org/docs/17/app-pgcontroldata.html)، وعدم بقاء مقبس أو ملف عملية. لم نجرّب مستمعاً شبكياً بديلاً.

## ما الذي أثبته تشغيل التخزين الفردي؟

بموافقة Prime، بدأنا من جديد مرتين بـ[initdb](https://www.postgresql.org/docs/17/app-initdb.html) والأعلام أعلاه، مع تعطيل مساري الاتصال معاً: `listen_addresses=''` و`unix_socket_directories=''`. لكل تجربة ثلاث عمليات منفصلة بالأمر `"$B/postgres" --single -D "$D" postgres`. أُرسلت كل تعليمة على سطر منفصل، ثم أُغلق الدخل بـ`EOF`، وفُحصت الحالة النظيفة بعد كل خروج. لم ننشئ جدولاً أو دوراً أو مخططاً. عملت عمليات الحفظ بالقيم `fsync=on` و`synchronous_commit=on` و`data_checksums=on`.

1. قرأنا [التعليق](https://www.postgresql.org/docs/17/functions-info.html) الأصلي لقاعدة postgres وحفظناه. تأكدنا من اختلافه عن العلامة قبل تثبيتها، ثم قرأناها بعد [التثبيت](https://www.postgresql.org/docs/17/sql-commit.html).
2. أعدنا الفتح وأثبتنا بقاء العلامة. غيّرنا [التعليق](https://www.postgresql.org/docs/17/sql-comment.html) مؤقتاً، ولاحظنا الاختلاف داخل المعاملة، ثم أثبتنا رجوع العلامة بعد [التراجع](https://www.postgresql.org/docs/17/sql-rollback.html). استعدنا التعليق الأصلي.
3. أثبت الفتح الثالث غياب العلامة وتطابق القيمة الأصلية بالبايت. انتهت المجموعتان بحالة `shut down` دون أي مقبس أو ملف عملية. لم تُستخدم أي بيانات أعمال أو كلمات مرور.

نواة الفحص، وليست تعليمات لتغيير قاعدة محفوظة. نقرأ القيمة عبر الاستعلام الأول بين كل خطوتين. استعملنا قيمة البداية المقروءة من كل مجموعة لاستعادة نص التعليق. كانت القيمتان مطابقتين للنص الظاهر أدناه.

```sql
SELECT quote_nullable(shobj_description(oid,'pg_database')) FROM pg_database WHERE datname=current_database();
BEGIN;
COMMENT ON DATABASE postgres IS 'W00-TOOLS::inert::v1';
COMMIT;
-- إغلاق نظيف، إعادة الفتح، فحص بقاء العلامة أولاً
BEGIN;
COMMENT ON DATABASE postgres IS 'W00-TOOLS::rollback';
-- قراءة تؤكد تبدّل العلامة في المعاملة
ROLLBACK;
-- بعد التحقق من عودة العلامة: استعادة التعليق الذي قُرئ من هذه المجموعة
COMMENT ON DATABASE postgres IS 'default administrative connection database';
-- إغلاق نظيف، فتح ثالث، مقارنة النتيجة بالأصل ثم الإغلاق
```

استغرق الفحصان 10.507 و4.702 ثانية؛ لا تمثل هذه الأوقات اختبار أداء. تطابق مخرجا الفحوص الـ19 بـ`cmp`، وSHA-256 لملف النتائج المنقّح `0a2cd615326e5cbbc03e900a7ee7863e57b90c68c016b31967dfade3fb63de31`. الأداة الخاصة `single.py` ببصمة `c139328029242f65a13b6dfc22506a94a11251c7f72f81717102386af35a9cb8` متاحة للمراجع خارج Git. لم تُضف ملفات تشغيل أو حزم أو قواعد إلى المنتج.

**المراجعة المستقلة:** تحقّق Prime من تواقيع اللقطتين وبصمات الفهرسين وأحجام الحزم الثلاث وبصماتها في كل منهما. ثم أعاد الاستخراج والاختبار الفردي في مجموعة منفصلة: 19/19 في 6.936 ثانية، ببصمة النتائج نفسها. لم يكن ذلك إعادة اختبار لوضع العملاء المحجوب.

**قرار المتابعة:** [الوضع الفردي](https://www.postgresql.org/docs/17/app-postgres.html) لا يحاكي الأقفال بين العمليات أو مصادقة العملاء. في بيئة اختبار مصرح بها تدعم مقبساً خاصاً، يعيد المراجع فحص بدء الخدمة وإيقافها، ويثبت الحفظ وإعادة الفتح وعميلين مستقلين قبل أي استنتاج للتزامن. عند نجاح بدء خدمة تجريبية يكون إيقافها بـ`"$B/pg_ctl" -D "$D" -m fast -w -t 20 stop` ثم التحقق من ملف التحكم وغياب المقبس. لا تتوقف أعمال التخطيط المستقلة، ولا يُستبدل الاختبار المحجوب باختبار فردي أو تخزين متصفح.
