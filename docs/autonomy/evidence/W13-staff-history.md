# W13 · Staff history for one authorized service request

**Worker 1 · G2-W13-STAFF-HISTORY · 2026-12-14 UTC**
[FR-05 / FR-20](../05-requirements.md) · [TWL-012](../acceptance/scenarios-v1.json) · [S10](../plans/S10.md) · [S11](../plans/S11.md) · [Existing command and queue contract](W12-service-activity.md)

This is the server side of reconciling a towel request. A dispatcher can distinguish an assignment from acceptance and a handoff from delivery. **It is not proof that both visible timelines agree or that every operational log is clean.** No guest or staff UI, new endpoint, transport, real hotel account, external service or deployment is part of this change.

## Read contract and evidence boundary

- Use the existing authenticated `POST /api/v1/staff/queue` with exactly `{reference, includeHistory: true}`. The server supplies the organization, property and department. The opt-in cannot be combined with status, paging, scope or other fields. Ordinary queries retain their old shape and cost path. An unassigned former carrier cannot look up the new carrier's task.
- Only a full, currently authorized task can include `history: {version, earlier, steps}`. The parent reference is the correlation handle. Each step contains **only** version, action, actor class, server time in milliseconds, state and department (`version, action, actor, at, status, department`). No person or operation identifiers, free text, rooms, links or session material in steps. The normal operational fields of the authorized parent have not been removed.
- [Migration 015](../../../database/migrations/015_service_history.sql) projects the committed guest origin from 002 and staff events from 012 through the existing exact-reference department queue. No new ledger, event writes or general table grants. The function uses a fixed search path; PUBLIC has no execute grant. The reader takes the same per-request transaction lock as the writer, then reads a fresh statement snapshot. [The application](../../../modules/service-requests/infrastructure/activity.ts) rechecks current duty after waits and applies the final stay and assignee cutoff. A redacted task stays redacted without history.
- Return the newest 64 entries in increasing version order. `earlier` means an older prefix exists. The first visible event can be a reassignment of an already accepted task. A scoped count checks prefix continuity; the visible suffix must agree with its parent version, state, first acceptance where observed and final time. Bad or missing event sequences are not synthesized. The 64-step limit bounds response size, not all work for a very long prefix.

## Observations

1. Before implementation, the new contract case failed. The first isolated fixtures needed correct property binding and a fresh observer snapshot for database waits. With these fixed, the no-detail implementation failed all three database scenarios: two missing histories and one missing lock. Separate ordinary and exact-history query types kept existing queue consumers compatible.
2. [Four contract cases](../../../tests/contracts/service-activity.test.ts) and [three PostgreSQL cases](../../../tests/integration/service-timeline.test.ts) passed on the candidate. Three hotel scopes deliberately share the same reference. Tests cover denial outside the department, replay without another step, reassignment, old carrier exclusion, a read waiting on an actual writer, shift expiry during a wait, changed occupancy, closure and missing origin. At version 64 the origin is present. At 68 only versions 5–68 remain. A damaged prefix or visible gap cannot masquerade as truncation. The direct event witness includes both assignments, even with unchanged state.
3. Additional disposable checks, **not extra repository test counts**: 22 adjacent activity, notice and wake cases passed. During 30 alternating committed assignments, 90 overlapping and 60 steady reads did not mix identities and versions. In a populated 014 database a forced final ledger failure rolled back the 015 function. Eighteen data-table digests and previous schema controls survived. Two upgraders applied the migration once; repeat migration was a no-op. Prior assignment replay and pending notice projection survived without duplicated effects.
4. Prime independently repeated the seven focused cases. In a separate combined test after API, projector and database restart, Prime compared 29 authorized and deliberately unauthorized HTTP reads with five independent read-only repeatable-read snapshots. No extra fields or history on ordinary queries were observed there. Private review receipt SHA-256: `9559ff166126418d5115c0810abb99e7a1621674aa43e2af85786015970ebd13`. That host exercise does not replace inspection of final rendered guest and staff panels.

## Repeat and recover

Start from parent `db18f8be06a7b6649f92755faaa56328ae35cfa9` plus the six listed source/test changes on `recovery/g2-w13-staff-history`. In a clean checkout set `JIWAR_PG_BIN` to the PostgreSQL 17 binary directory for disposable loopback-only clusters. Never point the fixtures at a live hotel.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --test tests/contracts/service-activity.test.ts
node --test --test-concurrency=1 tests/integration/service-timeline.test.ts
npm run typecheck && npm run lint && npm run test:boundaries
npm run test:contracts && npm run build && npm run test:database
python3 -I -B docs/autonomy/acceptance/check-v1.py
sha256sum database/migrations/015_service_history.sql packages/contracts/src/service-activity.ts \
  modules/service-requests/domain/activity.ts modules/service-requests/infrastructure/activity.ts \
  tests/contracts/service-activity.test.ts tests/integration/service-timeline.test.ts | sha256sum
```

Source/test manifest: `75cf3ed9ae380974fac41d482eb6d2119450474716531a1c992a1444a8cff743`. For lab rollback restore a matched pre-015 database snapshot and the parent checkout. Do not delete ledger rows, rewrite events or reissue commands.

**Local candidate · 02:10 UTC.** Clean offline install, 199 locked packages, Node 24.24.0, npm 11.21.3, PostgreSQL 17.12. Typecheck, lint and 112-file build passed. 34/34 architecture and 122/122 contract tests passed. The first full database run stopped after 65 positive group results and no completion receipt. That run is not counted. After verifying the same hashes and an inactive prior process, the separate complete database run passed 83/83 with no skips, retries of individual cases or cancellations. The acceptance checker rejected 55 planning mutations; it is not a product gate. The legacy and office browser suites were not repeated on this server-only branch. Integrated UI reconciliation, operational log review, load testing and release acceptance remain separate.
