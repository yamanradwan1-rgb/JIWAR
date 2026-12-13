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

## Independent verification · G2-W05-STORE-R · 2026-12-13 UTC

Prime matched all six code and test files at fdaeba55 to the isolated review copies. A clean combined export with 726ba537 passed 28/28 contracts, 34/34 architecture cases, 10/10 database cases (11.712 s, zero skips), typecheck, lint and build. Import scan 74 sources, 343 links, 290 runtime, 84 existing exceptions. Frontend 112-file digest unchanged from 51ac6ad4. Planning checker still refused 55 mutations. Browser discovery was 277; no full browser rerun implied.

### Upgrade, restore and limits

1. Start only the prior migration 001 from 454480f4 on a disposable 17.12 instance. Insert two synthetic organizations with the same property identifier. Verify the former property reader still works. Add a deliberate SQL error at the end of **a throwaway copy** of 002. The failed transaction retained one migration record and no new draft table. Concurrent runners on the exact, unchanged 002 then applied it once, and the earlier runner refused newer history. Prior property reads remained scoped.
2. Use the real repository with injected current synthetic grant and offer. Submit the same bilingual completed draft three times concurrently with two keys. One creation, two replays and a common receipt. Verified counts: 2 migrations, 2 organizations, 2 properties, 1 draft, 1 request, 2 retry keys, 1 history event and 1 outbox event. No-scope and other-organization reads returned no requests.
3. Export the jiwar schema only with PostgreSQL 17 pg_dump in custom format into a private temporary directory. Restore using pg_restore with exit on error and single transaction into a **different empty database** owned by the same existing owner role. Compare deterministic row digests of all eight tables, six policies, 94 runtime column grants and seven forced RLS settings to the source. Re-read from both databases after stopping and starting PostgreSQL. Recheck migration no-op, no-scope, wrong-organization, reauthorized replay and all digests. All checks matched. Removed synthetic archive and shut down the disposable cluster.
4. This single 26,254-byte synthetic dump took 87 ms, restoration including creation of the second database 59 ms. Not an RPO/RTO, off-site recovery, secret recovery, role reconstruction, production retention or capacity test. Snapshots of future identities must **not** re-enable revoked access. Test/program digest ffff2b1d8d8ca510c1f13e5e1a4250bedee9d184e0835452dedd1510fb58ce3d, result bd9a3d046838cb6f8300567177c114847d7ad8a3d76392c3a2ff63e46014cbc0.

### Independent browser client and database path

Worker 2 exercised the minified 51ac6ad4 client in Chromium 158 with an injected JSON transport to submitServiceRequest and this PostgreSQL adapter. Seven grouped lab checks covered stale review, triple tap with missing response, original price after restart, changed note, revoked or missing grant, reused identifiers across scopes, two contexts and database sessions sharing a draft, and another lost acknowledgement with restart. Twelve sends and thirteen locked grant reads ended at five requests, six keys, five events and five outbox rows. No browser network or page errors. Private study/results: a3873e7c0965458676b429cc6850fade9e9d07a0d41fbc299c23d2399b3efb46 / bc58da17135311cd19ee2bef3947c6c634763f4b1b5b18648d0e0a785577bdde.

The offer and grants were synthetic test inputs. No live HTTP service, staff session, hotel data, actual guest stay, production authorization, hosted PostgreSQL check or W12 claim. Replace those inputs with reviewed session and stay resolution, routing and catalog adapters before any operational use.
