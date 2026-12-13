# مرجع الأدلة الهندسية

هذه مراجع للتعلّم والتحقق. أعد فحص الإصدار والخطة والحدود بتاريخ تنفيذ الدراسة. السعة والمهل وحجم الملفات والتكاليف المقترحة في هذه الحزمة ليست ضمانات من الشركات.

## تصميم التشغيل

- [OpenAI Harness Engineering](https://openai.com/index/harness-engineering/) — معرفة المستودع وقيود قابلة للقياس وتغذية راجعة.
- [Anthropic long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) و[تصميم التقييم](https://www.anthropic.com/engineering/harness-design-long-running-apps) و[التقييمات](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) — تفكيك المهام واستعادة السياق وفصل التقييم.
- [Stripe Minions 1](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) و[الجزء الثاني](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) و[Cursor](https://cursor.com/blog/scaling-agents) — خطوات حتمية مع تنفيذ مرن ومراجعة. هذه تجارب فرق محددة، لا إثبات لضمان التشغيل المستقل الكامل.
- [Temporal](https://docs.temporal.io/) و[Codex غير التفاعلي](https://developers.openai.com/codex/noninteractive/) و[العزل](https://developers.openai.com/codex/agent-approvals-security/) أمثلة للآليات لا تبدّل اختيار النموذج ولا تثبت دعم Astra لها.
- [Git worktree](https://git-scm.com/docs/git-worktree) و[الفروع المحمية](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) و[حدود CI](https://docs.github.com/en/actions/reference/limits) و[OIDC](https://docs.github.com/en/actions/concepts/security/openid-connect) و[معاينات Cloudflare](https://developers.cloudflare.com/pages/configuration/preview-deployments/).

## بناء المنتج

- [Martin Fowler](https://martinfowler.com/bliki/MonolithFirst.html) و[Shopify](https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity) — الفصل ضمن تطبيق واحد.
- [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) و[المعاملات](https://www.postgresql.org/docs/current/transaction-iso.html) و[الاستعادة](https://www.postgresql.org/docs/current/continuous-archiving.html) و[ترحيلات GitLab](https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/).
- [AWS retries](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) و[Idempotency](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) و[Outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) و[اختبار الاستعادة](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_periodic_recovery_testing_data.html).
- [PMS وPOS](09-integrations.md) يتضمن مرجعي Oracle كمثالين، ويجب الرجوع للمزود الفعلي قبل بناء موصل.

## التحقق والتشغيل

- [هرم الاختبار](https://martinfowler.com/articles/practical-test-pyramid.html) و[Testcontainers](https://node.testcontainers.org/) و[Playwright](https://playwright.dev/docs/best-practices) و[المحاكاة](https://playwright.dev/docs/emulation).
- [k6 أنواع الحمل](https://grafana.com/docs/k6/latest/testing-guides/test-types/) و[حدود النجاح](https://grafana.com/docs/k6/latest/using-k6/thresholds/) و[النموذج المفتوح والمغلق](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/).
- [Google SRE SLO](https://sre.google/workbook/implementing-slos/) و[المراقبة](https://sre.google/sre-book/monitoring-distributed-systems/) و[فرط الحمل](https://sre.google/sre-book/handling-overload/) و[الإطلاق التدريجي اللاحق](https://sre.google/workbook/canarying-releases/) و[OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/).
- [Core Web Vitals](https://web.dev/articles/vitals) و[WCAG 2.2](https://www.w3.org/TR/WCAG22/) و[OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/).

[فهرس التشغيل](README.md)
