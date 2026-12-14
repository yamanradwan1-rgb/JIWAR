# W09 · Comparing a front-desk stay with a synthetic source

G2-W09-PMS · [S16](../plans/S16.md) · [NFR-11](../acceptance/quality-v1.json) · [source policy](../09-integrations.md). Base and code rollback: `3cfa4e30d1f0d59063324b7605e5e099ec7b7613`. No migration, runtime activation or provider credentials. This is a **read-only contract test**, not a live connection, payment, receipt, authorization decision or operational synchronization.

## Who can decide what?

- [Reception](W09-stays.md) remains the only staff-command path here. The [manual reader](../../../modules/stays/domain/arrival-source.ts) accepts an already authorized, complete desk sample. The fake reader accepts a complete independent reference plus changes in delivery order. Neither loads a booking system, issues a guest grant, sets a room, closes a stay, grants a meal, chooses an adapter by default, or turns a missing row into a checkout. [Guest authorization](W09-guest-access.md) remains separate.
- A caller selects organization, property and one connection generation. A stay reference is the **source's visit**, not a room label, booking number or person. Manual samples may use the local visit identifier. For the fake sample its external identity is scoped to this connection and visit. Changing the source invalidates the old cursor. A version-1 observation carries only the visit, nullable room, state, start/end, version, event and correlation references, occurrence and receipt instants, and source coordinates. No customer profile or financial details.
- `readOne` distinguishes found, missing, stale and manual review. Source observation and freshness deadline are supplied test facts, not commercial SLAs; the permitted interval includes its start and excludes its end. A recent source snapshot is **not** proof that the stay itself is active. Room assignment can be absent for a scheduled stay. Duplicate visit mappings, unknown scope or inconsistent records require review.
- Manual paging is explicitly unsupported. The fake reader returns at most 50 changes, each with a scoped read position. Supply a fresh opaque cut ID for every replacement sample, even at equal clock time. Keep the exact same cut immutable. Positions are comparison hints, not signed capabilities or persisted progress. Never advance a durable watermark over an unresolved item. The consumer must compare the next event with the previously confirmed visit; it cannot infer completion from an empty page.
- `compareArrival` reuses the [007 receipt classifier](../../../modules/stays/domain/commands.ts). Event identity comes from version, event, correlation and business content, not the receipt timestamp. Consecutive compatible observations can **propose** only. Identical redelivery is a duplicate. Changed content under one event, a gap, another visit, or a conflicting post-closure update requires manual review. A prior nonterminal version is stale. No last-write-wins based on clock.

## Reproduction and outcome

Node 24.24.0, npm 11.21.3, Linux x86-64, PostgreSQL 17.12 in the [disposable local harness](W05-database.md). No external I/O in the contract. With the lockfile installed and the test-only PostgreSQL binary directory configured:

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --test tests/contracts/arrival-source.test.ts tests/contracts/reception.test.ts
node --test --test-concurrency=1 tests/integration/reception.test.ts
npm run typecheck
npm run lint
npm run test:boundaries
npm run test:contracts
npm run build
python3 -B docs/autonomy/acceptance/check-v1.py
```

- A preliminary private run without dependencies failed on missing pg. With locked dependencies, the absent export failed first. The initial four synthetic groups passed but an additional [replaced-sample case](../../../tests/contracts/arrival-source.test.ts) returned a page instead of manual review **before** binding the immutable cut. The new case failed (4/5) and passed unchanged after correction (5/5), including simultaneous and later replacements. Private result digests: `723b30a3ffa607aeb7b74e8a4c0c31f580d9e8ef06654e567b5a323dda812591` negative and `5e6207bd9593e23e35a37049a52d77381803e45e09e9ba50e247f224ff7d58e1` corrected including the three existing contract groups.
- Check the independent reference against all six arrival/move/close permutations and the missing move. Only the complete ordered chain reaches a matching close without intervention. The others stop at a discontinuity; they are not corrected automatically. Coverage also includes late delivery, scoped namesakes, duplicate mapping, expiry, replay and changed content.
- Candidate three-path manifest `5679e9056e6d2195e4d4e8222b5745cb0457b5c86a74d2d28f52dff7c958021a` (SHA-256 list ordered by entry point, source and test). Offline install 199 packages. Type checking, lint and demo build passed; 72/72 contracts (67 existing plus five), 34/34 boundaries with 84 tracked legacy edges. All 112 demo output paths and bytes matched the prior manifest `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`. Planning structure rejected 55 mutations, not product acceptance.
- Targeted 007 PostgreSQL regression: 6/6, zero skipped. The same module entry retains receipt replay after a lost commit acknowledgement, rejects partial transfer, and separates adjacent occupants through restart. No broad database, browser or hosting result is inferred here.

Independent review and publication are separate steps. Durable inbox/outbox application, restartable synchronization, provider outage and quota handling, replay windows, field ownership and any live provider remain outside this W09 slice. A test sample cannot establish that a particular hotel accepts manual operation. Leave real connectors disabled.
