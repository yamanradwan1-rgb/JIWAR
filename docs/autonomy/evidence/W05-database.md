# W05 · isolated PostgreSQL transaction boundary

G2-W05-DB · 2026-12-13 UTC. Independent work while broader imaging, hosted Preview and branch controls are open. **Not an accepted W05, staff login, production migration, throughput claim or request journey.** [S06](../plans/S06.md) · [server intent](W04-boundaries.md) · [recovery](../RECOVERY.md).

## Smallest tested dependency

Keep one PostgreSQL driver and explicit transactions. Compared pg 8.23.1 directly, Kysely 0.29.9 and Drizzle ORM 0.45.4 over the same driver connection, two synthetic organizations sharing a property ID, pool max=1, PostgreSQL 17.12. For each of the three: two commit and two rollback paths, same backend process, scoped reads on successful transactions and zero visible rows outside each transaction. All four outcomes held per adapter; this was not a full ORM acceptance test or a speed comparison. Private test and result hashes 62895d1d805b52436e0fa60b7abc7123751486304ed318e7cf27bd0ce3818521 and e76e93b3ed5c17333b64c1d0335d5bc781d965a5da2575e812d5606506f5612e.

The installed top-level packages alone measured 102,632, 1,751,101 and 10,517,974 B respectively, not browser transfer sizes. Additional builders still needed explicit locking and transaction-local context. No benefit demonstrated at this seam. Only pg and its development types, both 8.23.1 MIT, enter the application lock. Fifteen additive lock entries, MIT/ISC, no prior dependency changed. Reassess complexity at the first repeated query shape. The database package owns the dependency. Removing it means replacing the driver and transaction implementation, not deleting already applied data.

[One client per transaction](https://node-postgres.com/features/transactions) and [pool cleanup](https://node-postgres.com/apis/pool) underlie the [scope helper](../../../packages/database/src/scope.ts). Never bind trusted identity from a submitted form. Read authoritative grants and resources inside each transaction. The four local settings control row visibility, not authentication. The application login must inherit the non-owner runtime grant, never be a superuser, bypass or belong to the owner. [PostgreSQL row policy semantics](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) are defense in depth. Schema and relation references are explicit; no session-wide context. The configurable production pool and environment are intentionally not provisioned.

## Reproduce only on a disposable test host

Use Node 24.24.0, npm 11.21.3, trusted PostgreSQL 17 binaries including initdb, postgres and pg_ctl, and an unprivileged local account with loopback access. This revision used PostgreSQL 17.12. No shared database connection string is accepted.

1. Run npm ci --ignore-scripts --no-audit --no-fund.
2. Set JIWAR_PG_BIN to the absolute bin directory from the trusted local installation. Run npm run test:database. The helper boots an ephemeral new cluster, random SCRAM credentials, no Unix listener, 127.0.0.1 only. Each lab is stopped and removed; the test bootstrap is not a provisioning script. Absence of a required executable fails rather than skipping.
3. Run npm run typecheck, npm run lint, npm run test:contracts, npm run test:boundaries and npm run build separately. The existing hosted job does not prove these PostgreSQL tests.

[Migration entry](../../../packages/database/src/migrate.ts) expects a separate authorized migrator able to assume jiwar_owner. It serializes a short, transaction-compatible sequence, checks every previous filename and source hash, and records the new entries in the same transaction. The first migration adds organizations and properties with composite keys and scoped indexes supplied by the primary keys. The runtime role has SELECT on visible properties only. Do not edit applied files or run against a production database. Test replay on fresh and prior versions; keep any forward repair separate from restoring a synthetic snapshot. There is no implicit down migration.

## Evidence and limits

The initial PostgreSQL 17.12 checks passed. Additional controls found two errors: an interruption with a five-letter transport code was misclassified as SQL, and a malformed Unicode scope could be silently converted during encoding. The original failure was retained. After correcting classification and input checks, four test suites passed (zero skips or retries at runner level), including:

- empty boot, migration replay, actual stop/start, unchanged property rows, same single connection across A and B, missing context, owner refusal, restricted update, savepoint and lock timeout cleanup;
- bounded whole-transaction retries on server serialization/deadlock and declared uniqueness conditions only, not unrelated application errors;
- one inserted test row persisted through a simulated loss of the reply after a real COMMIT, no automatic retry or false success, uncertain connection discarded;
- swallowed failed transaction cannot acknowledge success, malformed scope refused before writing, changed applied migration ledger rejected.

These are controlled tests, not an end-to-end network failure experiment. The next checked migration must exercise cross-scope grants, two-key races, original-price replay, status and audit consistency, and independent review. Larger upgrades, real recovery from backups, staff security and capacity remain unverified.

## Independent database review · G2-W05-DB-R · 2026-12-13 UTC

Worker 2 checked the exact eight changed files at 454480f4. A fresh locked install on PostgreSQL 17.12 passed four repository cases and four independent cases, no skips. Four overlapping scopes, including Arabic text, reused both connections with no leftover context on commit or exception. A real deferred unique constraint at COMMIT demonstrated one versus three attempts as configured and no partial write. Simulated interruption before and after COMMIT discarded both connections; only the sent marker survived restart. In a separate disposable migration fixture, failure rolled back DDL and ledger together, concurrent runners appended once, the previous runner refused newer history and older property reads continued to work. Private test/result SHA-256: 2dee1aa1262d2004441581a7efa333f65b1ae01344cd228bfeb7370b431ea338 / 8b711730303662d19fe9e1fff4421a8188692764a8c5a4a8fb759bc787933050.

Prime checked the combined 51ac6ad4 + 454480f4 export: fresh offline install, typecheck, lint, boundary 34/34, contracts 27/27, database 4/4, zero skips, 55 planning mutations rejected and 277 browser cases discovered (not executed here). Build digest over all 112 paths and content remained 012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c. This accepts the isolated bootstrap, not the complete database or operational authorization.
