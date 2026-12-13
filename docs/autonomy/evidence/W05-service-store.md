# W05 · one submitted service intent on PostgreSQL

G2-W05-STORE · 2026-12-13 UTC · Worker 1 candidate, **independent review pending**. Base `454480f4edd393650a4b0359d80d39555872f642`; dependencies, tenancy, transaction helper and disposable test harness from [W05 database](W05-database.md). Scope: [S06](../plans/S06.md), [S10](../plans/S10.md), [S12](../plans/S12.md). This does not accept W05, implement an authenticated session or deliver the complete towel workflow.

## Transaction and data boundary

[Migration 002](../../../database/migrations/002_service_requests.sql) adds five service-owned tables to the existing schema. All use forced row policies on organization, property, stay **and** subject. The restricted runtime can read a visible draft and lock it with the revision privilege; it can insert and read, not rewrite, a visible receipt, key, event or outbox row. Only synthetic test setup provisions drafts here. The actual stay, grant, routing and service catalog must come from trusted server adapters, not UI data.

| Relation | Parent and index purpose |
| --- | --- |
| service_drafts | Property FK. One draft ID per stay; a second scoped unique key enforces the owner in the child FK. Revision begins at 1. |
| service_requests | Owned draft FK. One confirmation per stay/draft/revision, regardless of transport key. Opaque UUID reference unique in the property; full scoped PK for child references. Immutable price, route, note and review snapshot; generated integer total. |
| service_keys | Fully scoped receipt FK. Organization/property/subject/operation/key PK; a new equivalent key can point to the original, never to two receipts. |
| service_history | Fully scoped receipt FK. Scoped event PK and unique version per receipt. Only guest submission v1 is supported here. |
| service_outbox | Scoped event FK and PK. Exactly one pending row per recorded event in this transaction. No delivery worker or network call. |

The [store](../../../modules/service-requests/infrastructure/postgres.ts) rechecks trusted facts **before** resolving either prior key, with the same PostgreSQL client on each whole-transaction attempt. The injected function must read and lock those facts and supply server time. The test-only projection is not a production fallback. The draft is read under a shared row lock. The business intent digest uses an ordered JSON tuple of draft, revision, canonical service, reviewed revision, quantity and exact note or null; it excludes transport key and presentation language. Replays return the original submission receipt, **not** current staff progress. A valid new stay reusing the same subject's unavailable prior key receives only a generic conflict after bounded retries. A missing or revoked grant is denied before lookup.

The first event records guest subject, department, time, reference and version without note or key. The outbox carries only scope, event ID and readiness time. The full submission holds private content: retention, deletion and privileged operational access are not established by this experiment. No production data is used.

## Reproduction and results

Linux x86-64 cloud, Node 24.24.0, npm 11.21.3, PostgreSQL 17.12, pg 8.23.1. Follow [the isolated bootstrap](W05-database.md#reproduce-only-on-a-disposable-test-host) on a disposable host only. Use the committed lock and a trusted PostgreSQL 17 bin directory. No connection to an existing database. Per connection acquisition 2 s, transaction lock 1 s, statement 3 s, idle in transaction 5 s. Migration statement cap 10 s. No test-runner retries. Reproduce the checks:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run lint
npm run test:contracts
npm run test:boundaries
npm run test:database
npm run build
```

This run used a prefilled, lock-matched npm cache with `--offline` (197 installed). Typecheck, lint and build passed. 19/19 service contracts, 34/34 architecture cases, 73 modules / 342 import pairs / 290 runtime pairs / 84 existing exceptions and no new violations. All 112 browser artifacts (4,562,825 B) matched the prior independent W03 build by path, size and SHA-256. No claim of browser, photo, hosted CI or Preview coverage from that equality.

[PostgreSQL tests](../../../tests/integration/service-store.test.ts): six service cases plus four shared database cases passed, 10/10 in 25.61 s, zero skipped. Each is a disposable loopback cluster, not a mock of SQL. Synthetic seed: two organizations × two properties, reused identifiers, two successive stays, a test guest, test housekeeping offer, fixed millisecond clock and integer JOD minor amounts. The grant/offer projection and simulated transport loss exist only in tests.

1. Independent reader joins receipt, event and queued record. Two units at 1,234 yield 2,468. A real database restart and a price change preserve the original reference and values. Changed quantity conflicts. Revoked grant cannot replay.
2. All four properties create distinct references with identical local IDs and keys. A one-connection pool sees only its authorized rows and none outside context. A different subject or stay sees none. Cross-property revision update affects zero rows, restricted receipt update and cross-property queue insert fail with 42501, local orphan with 23503. Four receipts, keys, events and pending rows remain.
3. Failure after all writes but before commit leaves no visible receipt, key, event or pending row. Stale review, missing draft and stale revision also leave none. A later valid submission succeeds.
4. An instrumented response throws EPIPE **after** a real COMMIT. One attempt, unknown outcome, one stored request. A fresh authorized retry recovers its exact reference without repeating any effect.
5. Hold two PostgreSQL sessions after both read an empty ledger. Ten same-key races, ten alternative-key races on the same draft and ten different drafts competing for the same key. First two groups: one creation and one replay with identical receipt. Last group: one creation and one conflict, with no assumed winner. Check winner’s full join, distinct session IDs, three total authorization reads and cumulative counts. Changed quantity always conflicts. Final independent totals: 30 requests, 40 keys, 30 events and 30 outbox rows.
6. An independent writer revokes a grant while submission is queued. Observe the actual blocking PID before releasing the writer. Denied after release, zero effects.

Negative controls: the new Unicode contract failed on the prior input guard (18/19). A private PostgreSQL round trip rejected NUL (22021) and altered a lone surrogate. Both now return invalid before storage; Arabic combining marks and emoji survive intact. Removing **only** the draft uniqueness constraint in an isolated copy (mutated SQL SHA-256 `362f141d5e025c262165ba8fd12cef237d23ac16d112925d0310b88cf3f8e618`) yielded two creations instead of a creation and a replay. No mutation is present in the candidate.

A separate tiny plan sample inserted 40 real submissions on one synthetic stay, analyzed the three input tables then ran `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` on the exact scoped draft lock and prior matches queries. LockRows over a sequential scan: one row, 0.030 ms. Hash join on key plus draft matches: two rows for the same receipt, 0.096 ms; no match: zero rows, 0.052 ms. The planner chose sequential scans on those small tables. These are single observed server executions, not service latency, index-at-scale or capacity evidence. Reassess plans and write costs with representative distributions before sizing.

## Handoff

002 SHA-256 `034ee9a5c979f60686ec38ee3f0c2e6b99ff055131c84536e848078080c33775`. Adapter SHA-256 `8d03cdb697c69dcb49edaf871056006c753bdbfbdbcc2275f9d1f2606cf5fcad`. Keep this branch isolated pending Prime's upgrade, restore and independent store review, plus Worker 2's separate client check. Re-run on the integrated source. For code rollback, retain the candidate and use the verified base, never drop data or edit an applied migration. If applied, repair forward or restore a checked isolated snapshot under authorization. Restart is not backup restoration.

Still open: real authority and occupancy, staff writes and transitions, department routing adapters, data lifecycle, notification dispatch and deduplication, migration recovery review, separate authenticated guest/staff journeys, AR/EN browser evidence, and representative capacity testing. No deployment or payment.
