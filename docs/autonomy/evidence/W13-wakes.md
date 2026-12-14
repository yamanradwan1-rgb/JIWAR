# W13 · Scoped, short-lived service wake index

G2-W13-WAKES · Worker 1 · 2026-12-14 · base `e76cac6a8bc6db7d97f4823aa0c6cf40ffef9364`, isolated `recovery/g2-w13-wakes`. This is the database/adapter portion of [FR-20](../05-requirements.md), [S11](../plans/S11.md) and [S12](../plans/S12.md), not a delivery guarantee.

## What changed

[013](W13-notices.md) already answers an authorized question: “is my applied cursor still current?” Querying it constantly for each open view would repeat authorization work even with no change. Looking only at new effect tokens misses both an empty starting stream and a superseded reception reset. [014](../../../database/migrations/014_service_watches.sql) therefore indexes the **prior** cursor when a committed stream advances or resets.

- The trigger covers an initial reset on departure, a prior materialized position and a previous reset boundary. A new empty stream for a suppressed recipient does nothing. Matching records commit or roll back with their source. No replay on migration, network call in a transaction, extension or broker.
- Each temporary witness holds only organization, property, a domain-separated SHA-256 digest of the prior canonical UUID and an expiration instant. No raw cursor, subject, room, event, request, message, grant or subscriber list. Forced row isolation and the dedicated projector login protect access; it can call the scoped function, not read the table directly.
- [Server-only interface](../../../modules/notifications/infrastructure/watches.ts): register `noticeBucket` only after checking the current cursor under live authority. `changedNoticeBuckets` takes a trusted property and at most 256 digests including duplicates. A successful result lists only matched, distinct keys in first-input order. Unavailable is not a negative receipt. Recheck authority on each affected connection before any signal; never send the digest to the browser. The index does not grant access.
- Readers do not consume one another’s signal. Five minutes is the logical match window, **not** a physical deletion promise. Each call, including an empty idle tick, prunes up to 128 expired rows within that property and skips locked rows. Inactive properties require periodic cleanup; size and monitor cleanup against sustained churn. A disconnect, lost hint, old cursor or elapsed lease still needs an authenticated 013 read and, when indicated, a new protected snapshot. An unchanged cursor is not a renewal of occupancy or duty rights.

## Evidence and limits

These checks support [TWL-010, TWL-014 and TWL-015](../acceptance/scenarios-v1.json); they do not by themselves prove browser convergence or combined API/consumer restart. The [four scoped groups](../../../tests/integration/service-watches.test.ts) first found a missing hash function and table. After adding the read path, application-level checks still observed empty matches after projection and first departure. The transactional trigger corrected both. Tests include competition, forced late rollback, hidden staff assignment, prior resets, current-head exclusion, deduplication, locked expiry, isolation and restart. [The nine earlier notice groups](../../../tests/integration/service-notices.test.ts) passed on the same overlay.

Additional private disposable checks, not extra checked-in test groups:

1. A late migration-ledger rejection rolled back 014, including its trigger. Two competing migrators then applied it once. Digests for 17 populated data relations and 13 earlier migration records survived the upgrade and database restart. No retrospective hints appeared. A previously pending assignment and a preexisting departure reset woke the correct earlier cursors on their next actual changes.
2. Twelve reads during an open projection saw no pending match. A deliberate abort left the heads unchanged. Twelve readers after committed retry saw the same two matches, retained through restart. An identical digest in an unrelated organization remained isolated.
3. Prime independently verified the four pinned files, reran the four groups, then compared all 13 role-specific head changes to the matches in a five-stage synthetic service journey. Two independent reads per stage, duplicate commands and restart were checked. After expiring the hints, the durable reader still distinguished changes from current heads.

### Bounded timing sample

Local loopback on shared cloud CPU, PostgreSQL 17.12 and Node 24.24.0. Two disposable clusters, one per schema. Pre-seed 100 service requests per cluster, three recipient effects per request. Alternate the order of 013/014 projection calls on each pair. Omit the first ten warmups; measure full projector calls, not submission time. Separately measure each lookup batch for 40 calls after two warmups. Milliseconds, median / nearest-rank p95:

| Operation | Samples | Median | p95 |
|---|---:|---:|---:|
| 013 projector | 90 | 6.224 | 13.362 |
| 014 projector | 90 | 6.686 | 16.015 |
| Single hit | 40 | 3.332 | 8.195 |
| 256 misses | 40 | 3.876 | 6.697 |
| 256 hits | 40 | 4.431 | 8.574 |
| Empty cleanup | 40 | 2.209 | 3.010 |

The 300-row lab table averaged 80 bytes per tuple and occupied 163,840 bytes including indexes. This small, variable sample shows an added projection cost. It does not establish large hotel fan-out, sustained cleanup, notification latency to a device, protocol preference or capacity for 5,000 users.

## Repeat the repository checks

Use isolated loopback PostgreSQL 17 with `JIWAR_PG_BIN` set to its binary directory, and `JIWAR_CHROMIUM` set to the local browser. No existing hotel database, public listener or production connection.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --test --test-concurrency=1 tests/integration/service-notices.test.ts tests/integration/service-watches.test.ts
npm run typecheck && npm run lint && npm run test:boundaries && npm run test:contracts
npm run build && npm run test:database && npm run test:office
python3 -I -B docs/autonomy/acceptance/check-v1.py
```

To roll back the isolated lab, restore the pre-014 database snapshot together with the matching checkout. Do not edit the migration ledger or replay historical events to fabricate hints. This branch does not include a live relay, HTTP changes, outbound messaging, deployment, hosted Preview or end-to-end W13 acceptance.

**Local candidate checks · 2026-12-14 01:38 UTC.** Clean offline installation (199 locked packages, scripts disabled), Node 24.24.0, npm 11.21.3, PostgreSQL 17.12, Chromium 158.0.8127.0. Typecheck and lint passed; 112-file build and both private app entries built. 111/111 contract tests, 34/34 architectural tests, 80/80 PostgreSQL groups and 10/10 office/guest groups, no skips. The original office scenarios still use explicit protected reads, not a streaming client. The planning checker rejected 55 mutations; this is a structure check only. No additional overlays were applied.
