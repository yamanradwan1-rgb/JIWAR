# W13 · Isolated recovery for one service notice

**Worker 1 · G2-W13-RETRY · 2026-12-14 UTC · synthetic PostgreSQL profile**
[FR-20](../acceptance/functional-v1.json) · [S12](../plans/S12.md) · [Source projection](W13-notices.md) · [Wake hints](W13-wakes.md) · [Service delivery](W13-delivery.md)

A failed local projection must not publish half a delivery or hold up unrelated orders. The new policy is **off by default**. No real property, human reviewer, timing agreement, alert channel, provider or external message is configured. This is not acceptance of all FR-20 operations.

## Contract

[Migration 016](../../../database/migrations/016_service_notice_retry.sql) adds two forced-RLS tables for an explicitly seeded laboratory policy and the history of **failed** attempts. There are no default rows, no new application table grants and no general-purpose recovery API. The private helper has no application execute grant. The existing projector call, receipt and public reads are unchanged. Earlier migrations, including 013, remain intact.

- The server selects the organization and property. One call locks at most one eligible job. A source version cannot overtake a pending lower version; with the policy present, it also cannot overtake one in review. This constraint is per request, not per department. The original request, outbox, event identity and approved recipient list are never recreated.
- The locked job stays outside a subtransaction. The enclosed 013 projection locks current grants, occupancy and recipient streams before deciding. With a policy it checks the job age after waits and again at the end. A classified failure rolls back *all* candidate effects, heads and wake hints together. A database rollback never authorizes an external send.
- A deliberate local transient signal (`JNR01` in the disposable sender fixture) can defer. A synthetic unsupported version (`JNR02`), the exact named check `jiwar.service_notice_effects.notice_delivery_contract`, missing paired evidence, age cutoff or exhausted attempt budget sends the head to review. A generic failure or unrelated check is not a per-job fault. It remains an ordinary unavailable transaction. A lost commit acknowledgement stays unknown until reconciliation. The synthetic fault trigger and named test constraint are **not** installed by this migration.
- The test-only administrator provisions one finite policy per property before processing. Maximum attempts include the first attempt; allowed bounds are 1–16. The exponential delay has bounded additive jitter and a cap. A retry whose due time would reach or exceed the deadline is not scheduled. Failure history carries the scope, request/version, ordinal, policy revision, review queue, timestamps and enumerated reason, not exception text or a guest note. Successful delivery is derived from the processed job and its scoped effect decisions, not an attempt count.
- A deferred attempt commits a failure record but returns no projection (`idle`). A terminal review reports zero materializations and the number of withheld effects. Neither is an acknowledgement of delivery. A later call may resolve the same request only when eligible, including current authority checks. A held head does not implicitly release its successors.
- Among eligible heads, rank a retry at its **last recorded due time**, and untouched work at creation time, then use reference and version as tie-breakers. The current relay ends a batch on idle. If a short backoff elapses before its next scheduled poll, already-ready peers therefore keep their turn. Conversely, fresh arrivals do not permanently precede an older eligible retry. The claim rechecks the last failure after acquiring the row lock. The disabled path uses the original 013 selection and pending index without reading attempts.

## Evidence and limitations

1. In the first isolated test, the absent retry ledger caused the intended failure. With only the tables installed, the default/error control passed and six positive cases failed. R1 passed seven cases but still ordered retries by original creation time. Both new busy-queue and sleeping-relay controls failed on R1. On the final SQL, all **nine** [targeted groups](../../../tests/integration/service-notice-retry.test.ts) passed, including rollback after tentative effects, independent scopes, contention, revoked authority, restart, lost acknowledgement, deadline after a wait, named versus unrelated errors and ordered recovery.
2. Worker 2 independently passed those nine, four additional disposable tests and one matched relay observation. The latter used the unmodified no-subscriber relay, no nudge, four attempts and 45–90 ms synthetic backoffs. On R1, an already-waiting peer completed 3,062 ms **after** the second failed attempt. On R2 it completed 10 ms **before** that attempt. The observed peer delay was 4,612 ms then 1,540 ms. This is one paired observation, not a percentile, traffic guarantee or device measurement. The checked-in test verifies causal order, not a fixed latency.
3. Compare normalized 013 and disabled 016 claim statements with `EXPLAIN (ANALYZE, BUFFERS)`, on 24 pending jobs in each of two synthetic scopes, eight deferred in the enabled scope. Generic and custom plans before and after statistics refresh matched for the disabled pair in node types, indexes, row counts and loops. Enabled selection examines the latest attempt per candidate and sorts on eligibility; the small sample used primary-key lookups or small sequential scans. One claimed row does **not** bound scan cost. Larger backlogs remain a capacity question.
4. The final upgrade rehearsal started from two populated 015 scopes. A fixture aborting the final migration receipt restored the old function and left no policy, attempts or helper. Two concurrent upgrades applied 016 once. The old loader refused later history. Digests of 15 prior migration records and ten populated business/projection tables matched before and after database restart. The runtime, issuer and projector could not execute the private helper. Old work drained in both scopes with the policy still absent.
5. These controls do not implement mutable policy administration, an intervention queue UI, manual replay, automatic escalation, an alert recipient or an external dispatcher. A held job requires an authorized recovery decision. Do not clear it by changing historical rows. A production decision still needs accountable ownership, retention, operational limits and explicit recovery procedures. The disposable superuser is a trusted fixture, not evidence of protected policy editing.

## Reproduction

Parent `0f63378582a61a309128804abe7e3f3900c9a000`, tree `a1cf9b496278c52432f7ce904bcee51160bd74e8`. The two-file review pin was `b45995ad23c309015941bcc1fe1f36af8bb9844cc03273d079a94481b9685bf6` (relative SHA-256 list: migration, then test). It was reviewed on `0035f064`; the later parent changed no migration, service module, integration test or database driver. Fresh gates used the later parent plus these same two files.

Use Node 24.24.0 and a private PostgreSQL 17.12 test binary directory via `JIWAR_PG_BIN`, without production credentials. The test helper creates loopback-only, disposable clusters.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --test --test-concurrency=1 tests/integration/service-notice-retry.test.ts
npm run test:database
npm run typecheck
npm run lint
npm run test:contracts
npm run test:boundaries
npm run build
npm run lint
find dist -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
```

The manifest here covers Vite demonstration files in `dist`, not the two served application bundles produced separately by the office suite. Fresh isolated verification: 199 packages installed offline; 92/92 PostgreSQL groups, 125/125 contracts, 34/34 boundary checks, no failures, cancellations, skips or todos. Types, lint before/after build and the build passed. All 112 demonstration files retained the sorted SHA-256 list digest `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`. The office browser suite belongs to Prime’s integrated verification. No historical browser suite, owner Preview, supervisor alert or production deployment is claimed here.

For a failed migration, roll the transaction back and verify the prior ledger and function. For lab rollback after acceptance, restore the matching pre-016 snapshot and application together. Never drop ledger rows or replay service commands to reconstruct work.
