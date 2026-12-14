# W13 · Who may supervise a service department?

**G2-W13-SUPERVISE · Worker 1 · 2026-12-14 UTC**

[FR-08 and FR-20](../acceptance/functional-v1.json) · [Identity](W06-identity.md) · [Staff scope](W07-staff.md) · [Roster](W08-roster.md) · [Retry policy](W13-notice-retry.md)

A dispatcher may assign work without being a supervisor. A supervisor may have no queue duties at all. [Migration 017](../../../database/migrations/017_service_supervisors.sql) and the [staff adapter](../../../modules/staff/infrastructure/postgres.ts) enforce those distinctions. **There are no default appointments**, no menu or roster editing rights, no new browser claim, endpoint, external delivery or deployed policy. The later follow-up signal must still prove delivery and reauthorization independently.

## What is authorized

1. The server selects organization, property and department and passes only `{kind:'supervise'}` to the existing staff transaction. The four eligible departments are reception, housekeeping, maintenance and food & beverage. Marketing and office are not service-supervision scopes.
2. A trusted administrator in the isolated fixture explicitly appoints an **active** staff subject with an **active** membership at these exact coordinates. An active write locks and compares both live generations; an inactive withdrawal remains possible even after the subject was disabled. The retained row cannot move to another key, be deleted through ordinary row operations or reuse a revision. This is not an operator provisioning interface. Do not edit a previously applied migration.
3. The runtime has no direct table grant. The forced row policy and execution-only reader restrict the result to the acting subject, selected service scope and an empty guest and target context. The reader locks the matching active appointment and staff generation; it is **not** a standalone authorization check.
4. The callback must use the locked staff session and current on-duty membership. [The domain decision](../../../modules/staff/domain/access.ts) requires the same actor and scope, exact membership revision and valid membership, shift and appointment in half-open intervals. No appointment, ambiguous input, stale generation or withdrawn membership means no authorized action. A transfer back or a new login after global deactivation does not revive an old appointment.
5. The adapter checks recent MFA and current authority before the resource lock and again after its waits. The result includes the membership revision on the actor; the separate supervisor stamp contains the appointment revision, subject generation and `validUntil`. This is the earliest of appointment end, membership end, shift end, session end and verification time plus 300,000 ms, per the current sensitive-action check. It is a **display ceiling, not a lease**. Do not add time on receipt or infer current authority from a stored signal. A subsequent operation must reauthorize. Ordinary staff results have no supervisor stamp.

## How the decision was tested

- [Two pure tests](../../../tests/contracts/service-supervisors.test.ts) cover scope, exact input, absence of inherited rights, malformed or stale generations, temporal endpoints and the shorter of the three scope windows.
- [Eight PostgreSQL groups](../../../tests/integration/service-supervisors.test.ts) exercise separate identities, organizations with the same property name, different properties and departments, direct grant boundaries, signed-out and single-factor sessions, transfer out and back through a restart, deactivation and reappointment, waiting past expiry or recent MFA, both lock orders during withdrawal, and independent shorter session and proof deadlines. A re-read returns the same deadline, not a new one.
- Before implementation the pure checks failed, the relation was absent and adding DDL alone still refused a valid supervisor. The first implementation passed five database groups but an additional active-provisioning case **incorrectly accepted an inactive membership**. The corrected invoker trigger requires exact active generations and still permits withdrawal. The extra case then passed.
- A first reviewed version returned only the scope deadline. Under two separately issued sessions it outlasted a short session or recent MFA (0/2 correct). The final server decision intersects those deadlines; both cases passed. The shift control still makes the shift the first deadline. The pure function still computes only what it can know from the locked appointment and membership.
- Worker 2 independently checked both pure cases and all eight database groups on the final six-file candidate. The identical two-group independent comparison interleaved sessions and varied appointment, membership, shift, proof and session deadlines: 0/2 before and 2/2 after. Earlier mapping checks (five scoped assignments on one subject, connection reuse, restart, blocked reads crossing deadlines and concurrent provisioning) were on the first version, not counted again as fresh final groups.

## Migration and recovery

In a separate disposable 016 database, a forced failure recording migration 017 rolled back the table and both functions. Two concurrent migrators then applied 017 exactly once, a later call was a no-op, and the previous source refused the advanced schema. All 16 previous ledger hashes, seven populated tables and the existing notice projector definition matched through a restart. Two same-named property queues under distinct organizations remained available to the previous and current ordinary readers; neither acquired supervision. One explicit appointment survived restart without changing its peer.

This drill used the identical final SQL and the first adapter **before** the display-only correction. It establishes schema continuity, not a repeated final client run. For a laboratory rollback restore the matched pre-upgrade database and source together. Do not delete ledger rows, force an old migrator over new data or replay a service order to restore access.

## Reproduce in a private disposable lab

Role parent `610d44f340ff8a15abe03c32e20d585c5a9737ec`. Node 24.24.0, local PostgreSQL 17.12 and the locked offline package cache. Point `JIWAR_PG_BIN` at a compatible test tool directory. The test helper creates disposable loopback clusters; do not use a live database.

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
node --test tests/contracts/service-supervisors.test.ts
node --test --test-concurrency=1 tests/integration/service-supervisors.test.ts
npm run test:database
npm run test:contracts
npm run test:boundaries
npm run typecheck
npm run lint
npm run build
npm run lint
```

The clean non-browser release gate was run on the parent plus the six identified files (documentation only was added afterward). The offline install resolved 199 packages. All 100 PostgreSQL groups, 127 contracts and 34 architecture guards passed without cancellation, skip or TODO. Strict TypeScript, lint before and after the demo build and the build itself passed. The 112-file byte-sorted `dist` checksum index still hashes to `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`. No UI, API, existing migration, role configuration or lockfile was modified. This is **not** a new browser, hosted CI, production, supervisor inbox or capacity result.

## Receipt identifiers

Hashes are SHA-256. The six-file digest is the hash of `sha256sum` output in the order below, relative to the project root. Test receipts identify the private lab runs; the reproducible assertions are in the linked tests.

```sh
sha256sum database/migrations/017_service_supervisors.sql \
  modules/staff/domain/access.ts modules/staff/infrastructure/postgres.ts modules/staff/index.ts \
  tests/contracts/service-supervisors.test.ts tests/integration/service-supervisors.test.ts | sha256sum
```

| Scope | Digest |
|---|---|
| Six-file R1 candidate (before session deadline correction) | `442b31e57a74671419b7f1bd50dc325fccfc445b83f0153e74d46559af59fdf3` |
| Six-file R2 candidate | `7962589b51205f05434cea29b5567bed039a205b3fa552256d2f424e1fe84de1` |
| Final migration 017 | `330ef3a1da069a2e4a5baf1cb69686a2cb8ad06ab8ad1cd12ebfac7aa3168b50` |
| Isolated upgrade | `c936863cb54ba4c1b4e9fbf01631c43fb9d579f5f9229d4a82aa1167d77b0a96` |
| Independent R2, ten supplied checks | `0ee8c7090a1ded7917aec3a3062f902d41d17468a97e8eedf74a296c9887abc5` |
| Independent deadline comparison, failing R1 | `dd2f5b4b0c5ebe7265c9c3a34eb0e967dbd9e9269d3e0db5cdc6ad2a10da0e78` |
| Same comparison, passing R2 | `9332025cecf147cf81d79b6fe25e3f0eb2dfef46ea873efd395cb72b5754366f` |
| Full synthetic PG log | `086d90d108c486bff4c3358275291b67240a58be304c3176e6d92c5ea50437f4` |
| Contract log | `8ae0ac8c8a701e28815310d4b81574cd0be594e210fdd33971d57633aa80ad02` |
| Boundary log | `469b1ea803e9bff3f46f855cc6842d7e6b51f3505b6fc243341b21e495e0b99b` |
