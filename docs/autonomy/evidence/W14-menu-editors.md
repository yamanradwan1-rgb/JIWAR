# W14 · Who can edit a hotel menu?

**G2-W14-019 · 2026-12-14 UTC · FR-13 authorization only.** Parent `0947633244e675c5f080e321e3b5290a8bd67699`; [menu rules](W14-menu-kernel.md), [service appointments](W13-service-supervisors.md), [follow-up decisions](W13-follow-up.md). This change adds a separate designation for in-house menu duties, not a menu publisher or a real hotel's appointments.

## Decision

A server operation may request `{kind:'manage_menu'}` only in its own property’s `food-beverage` department. Nothing is inferred from a queue action, a service supervisor appointment, an office role or a browser form. The same person can hold both kinds of appointment without either replacing, conferring or withdrawing the other. No role or grant is seeded.

Use the [staff transaction](../../../modules/staff/infrastructure/postgres.ts) and the current server-selected scope. It validates a staff session with recent MFA, holds the scoped membership and identity, then locks the distinct appointment. The resource callback is for locks and reads only. After that wait, the transaction rechecks current session status, MFA, membership, duty and appointment at one database instant **before** invoking the apply callback. Return any authorized view only after commit. Keep external effects out of both callbacks; a transaction can retry.

The menu callback receives `access.actor.revision` and `access.menuEditor` with subject version, appointment revision and an exclusive display ceiling. Unlike a service supervisor, it does not receive `access.supervisor`. The ceiling is the earliest end of membership, shift, appointment, session and the existing five-minute recent-proof window. It cannot authorize another request or renew a view.

[Migration 019](../../../database/migrations/019_menu_editors.sql) keys an appointment by organization, property, department and person. It reuses the 017 provisioning trigger unchanged: trusted activation must name the current subject and membership generations. Changing either cannot restore a historical appointment. Withdrawal remains possible after underlying access has changed. Do not delete or reuse revisions. The new table has forced row policies and no direct application grants. Only the internal runtime role can call the scoped lookup among the application roles. The lookup alone does **not** authorize access.

## Evidence

- Before implementation, [two pure cases](../../../tests/contracts/menu-editors.test.ts) failed, and the [single-factor check](../../../tests/integration/menu-editors.test.ts) observed generic denial instead of the required step-up. The same checks passed after the change. The integration cases include distinct and combined appointments, a separate property and organization with the same local names, a reissued identity, return to duty, writer/reader serialization and actual resource waits across expiry or MFA cutoff.
- Worker 2 separately reviewed the unchanged six inputs, ran the two new contracts and five database cases, and checked 48 reads before and 48 after restart with a two-connection pool. The independent trial covered dual duties, two scopes, session limits, renewal and withdrawal. Private synthetic source SHA-256 `5526f782bec8441a6ad4b2fd980ed365bd7f458cefd1bfc4a88b52645f58caff`; receipt `213eda8472aff0cefc27edda4f96485f66ac8c5c6f2c2331a43db18b0e6d2731`.
- Separate disposable 018→019 proof on the reviewed kernel tree `cb43c3194be14af65a24e26deaed395e980d4174`, with these exact 019 inputs. Its only differences from the release parent are the workflow and five record files. A tester forced late registration to fail; both the new relation and function rolled back. Two simultaneous migration calls then applied 019 exactly once. The first 18 ledger entries and 35 pre-existing relation digests (27 populated) were preserved through restart. Neither existing supervisor became an editor by default. After explicit appointment only one could edit; an earlier acknowledgment and the other supervisor’s still-pending alert remained readable to their respective recipients. Private harness SHA-256 `b6e4be50b9c8ccbfbd47de4a8015eb4dc9136e5fc8300a04811a5d60f4a4ad8b`; receipt `663d200cf723580d0e04475a9de2f5151a26d681e3a215b1ee1c3628bc711c34`. This is a lab drill, not a production restore.

## Reproduction

From an isolated clean checkout, Node 24.24.0, npm 11.21.3 and a populated dependency cache. Point `JIWAR_PG_BIN` to a trusted PostgreSQL 17.12 bin directory. Use only the disposable loopback fixture.

```sh
sha256sum database/migrations/019_menu_editors.sql modules/staff/domain/access.ts modules/staff/infrastructure/postgres.ts modules/staff/index.ts tests/contracts/menu-editors.test.ts tests/integration/menu-editors.test.ts | sha256sum
npm ci --offline --ignore-scripts --no-audit --no-fund
python3 -I -B docs/autonomy/acceptance/check-v1.py
npm run test:boundaries
npm run test:contracts
npm run typecheck
npm run lint
npm run build
npm run lint
npm run test:database
```

Six-file digest: `724c210db3dcb063bf655441390d9f241d3058ce13f97742e43f0282bc396ab6`. The isolated role run used 199 locked packages. All 34 boundary checks, 147 contracts and 114 PostgreSQL groups passed without skips, cancellations or todo. This includes the two new contracts and five new integration cases, not an extra seven. Type checking, build and both lint passes succeeded. The planning checker rejected 55 altered examples; that is structural evidence only. The 112-file demonstration output kept its existing digest. No new browser run is claimed here. Private aggregate receipt SHA-256 `77ec3638f964c4c7aabeffa230a32a3861b9d401eb744b120f75c6b6681794ce`.

**Limits and rollback.** No editor UI, external login, hotel data, real appointment policy, venue publication, ordering, pricing or payment is approved by this gate. A caller must supply an independently trusted scope, compare the current property and venue facts after waits and protect read and publication separately. For rollback before rollout, do not enable a menu operation. Retain existing appointment history and restore matched source and schema in isolation if needed; do not rewrite or remove an applied migration.
