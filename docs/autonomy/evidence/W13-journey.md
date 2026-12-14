# W13 · Common recovery decision for the in-house towel journey

**Scope: FR-06 and FR-20 service updates, not every hotel process.** [Requirements](../acceptance/functional-v1.json) · [18-case evidence map](W13-recovery-gate.md) · [Bounded retry](W13-notice-retry.md) · [Appointments](W13-service-supervisors.md) · [Delayed requests](W13-follow-up.md) · [Client](W13-supervisor-ui.md)

**Decision: JRN-A accepted for the next synthetic in-house engineering increment only.** All 18 TWL scenarios were reconciled against one compatible client pair and schema. The service delivery subset is not global FR-06 or FR-20 acceptance. W14 may begin after this reviewed record is saved; no release or promotion gate is relaxed.

## What the evidence shows

One guest on a current stay requested two towels, reviewed and edited a bilingual note, and obtained one durable receipt even with an interrupted reply. An independently scoped dispatcher assigned the request. The assignee accepted, started and confirmed delivery. The staff history had five versions including assignment. The submitting guest saw only four public stages. Neither a second guest in the same room nor later occupancy gained the first guest’s history.

When the request waited too long under a **synthetic** policy, a separate supervisor could see the reason and time without the note or room details. Acknowledging that alert did not accept, assign or complete the request. Revoked or expired authority could not record a new acknowledgment. No hotel-specific thresholds, production accounts or external notification system were configured.

## How to verify

The exact pre-evidence tree is `236ca2e11d7f8573bebe1dfe12c911c1376a398c`. The only additional files in the subsequent recovery commit are role, review and status records. Checkout a clean copy of the resulting commit. Use Node 24.24.0, npm 11.21.3, PostgreSQL 17.12 and the pinned test browser. Provide local disposable executables via `JIWAR_PG_BIN` and `JIWAR_CHROMIUM`. Use no live property or personal data.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run lint
npm run test:boundaries
npm run test:contracts
npm run test:database
npm run build
TZ=UTC npm run test:office
npm run lint
python3 -I -B docs/autonomy/acceptance/check-v1.py
```

The first three functional suites and the operational browser and host suite require zero failures, skipped cases, cancellations or todo. The planning checker concerns structure, not product acceptance. The private supplemental harnesses listed below are separate from the published tests. Their results are synthetic evidence, not part of the CI count. The application’s browser suite does not replace the historical 277-case gallery and demo suite.

## Evidence boundary

TWL-001–009, 011 and 013 use the request, guest, role, stay, service and staff tests, including the four [Arabic/English pairings](../../../tests/office/towels.test.ts), the clock and routing checks and the independent database witnesses. TWL-010 concerns authorized foreground convergence under delayed or duplicate wake frames, not a wake as proof of receipt. TWL-012 compares guest and staff progress with independent read-only snapshots on an isolated lab administration connection. TWL-014–015 include a process interruption before commit and a separate restart after commit but before projection. The [projection test](../../../tests/integration/service-notices.test.ts) separately loses the response to a committed projection, restarts PostgreSQL and checks no repeated materialization. TWL-016–018 cover property and occupant separation, bilingual device handoff and independently authenticated lab contexts. No export endpoint exists in this service slice.

The [original case map](W13-recovery-gate.md) records the exact interpretations and first failures. A change of occupancy, grant, screen lease or visibility can invalidate a prior view. A delayed read cannot renew a lease. Receipt, storage, presentation and deliberate human acknowledgment are separate observations.

## Final common run

- Recovery parents: `daebaa0012ea6eac4c1525ebe1e5b3a76c2e4987` and `70ba81ca92d96154de01604de208ef105cc2dba3`; only the CI minimums differ from the UI parent in the 562-file tested tree. All 11 host and eight UI paths match their independent pins. [Hosted parent](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49209541122/job/151385754058): 34 guards, 129 contracts, 109 database groups and 16 operational cases. This is separate from the assembled run.
- Fresh isolated build of the resulting 562-file tree: 199 packages, strict type check, lint before and after building, 34/34 architecture checks, 133/133 contracts, 109/109 PostgreSQL groups and 17/17 operational host/browser cases. No failure, cancellation, skip or todo. All 55 malformed planning variants were rejected. A separate populated database trial from 017 to 018 preserved 17 prior ledger rows and 30 relation digests (27 populated), including a rollback and simultaneous migration.
- File list SHA-256, ordered by path: legacy 112 (`012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`), guest 9 (`c9cd4a3542d32664423d223a83ea558fcccb7dea1f99fe7483bbe16b7d7bb22b`), staff 9 (`72e4f72aaccf75148f9305e572cc3002084466643c6dcfcd4eb8958a21b6e3c8`), combined 18 (`b3a7a7b0734e0d54af0e74cf42c614fb7123fa53ade978ef904a95d8db2738f8`).
- Across 104 observations the local median was 62.1–64.29 ms; p95 105.23–107.01 ms, p99 121.56–123.27 ms. This brackets transaction commit and the opportunity to display the new DOM after two animation frames on a single local machine. It is not independent field traffic, human perception or hardware instrumentation.

### Entry separation

An independent static walk including type references and three shared stylesheets saw 28 guest and 39 staff inputs. On a second isolated copy, entry → adapter → trial bridge → historical seed failed the import guard for both a static and a lazy import in each application. A generated glob was also refused. With the required adapter absent both the guard and actual Vite build refused. These are checks of the combined pipeline: the compiler alone is not the boundary.

The first rendered-graph check incorrectly assumed no files under `src`; it failed on exactly three existing CSS files linked by both HTML entries. The second check required each of those file names and exact baseline digests rather than permitting that directory. It found 21 guest and 30 staff non-dependency rendered inputs, no other legacy sources, no extra entry chunks and no lazy or external chunk references. Independently reconstructed outputs matched all 18 released build files byte for byte. This is not an audit of every third-party module.

### Separate application, recovery and supervisor evidence

Fourteen additional synthetic cases used the compiled pair above. No test source or UI fixture was introduced into that pair. The independent reviewer also checked all pre-existing blobs and modes after execution. The [mapping](W13-recovery-gate.md) describes B, C, E, L, R and T, including earlier negative controls.

- B (2): open the real localized towel choice, cross the property-local closing minute without republishing and revisit. Both choices closed, no request sent. This is a manual revisit, not a timer.
- C (1): 24 time comparisons, 21 queue comparisons, six invalid commands leaving the nine inspected classes empty, seven valid requests and 14 recipient effects in three departments.
- E and L (2): eight write locks observed before the controlled exit, nine empty classes at restart and one confirmed retry. In a separate lifecycle, a lost reply after commit, fresh server and database restart before projection, five storage snapshots, 29 protected reads and 13 precise ordinary recipient/version tuples. Each log sample was checked against 20 lab markers with positive controls. This is not an all-sinks guarantee.
- R (4): four language and theme combinations with viewport changes, interruption and reload. Each recovered two list and two detail reads and one intentional cancellation of the held send. This is browser emulation.
- T (1): eight rounds of five commands, two guest views and one dispatcher. Replayed eight older and eight duplicate wake frames. No guest assignment state or second operation; compare recipient identity separately from the 104 presentation samples.
- Runner (2): rollback, retry and pause on a bad dependency, progress in another hotel, explicit recomposition after repair, one protected read, bounded batches and shutdown. Direct drains exercised fault states without testing real timer spacing.
- Mixed browser (1): eight contexts representing six seeded sessions, one request, one deliberate supervisor acknowledgment with a withheld reply then an explicit receipt check, and four ordinary staff commands. The other recipient remained independent. The excluded appointment matched the same request. Final deadlines were issued once and suppressed twice. This recomposed the runner, not the whole server.
- Mixed storage (1): two runners raced; the database restarted after alert issuance and before a recorded acknowledgment. One recipient replayed its receipt and a second lost its appointment. Two exclusions, two recipients, one acknowledgment, five processed ordinary jobs, exactly 13 scoped ordinary effects. No outstanding due or review rows in this example. No real supervisor or external provider was contacted.

### Local receipt digests

| Experiment | Private source SHA-256 | Result SHA-256 |
|---|---|---|
| C | `ef262ae76e49995b46bbf8bf104cc2c81dbcd7a33f3b1496b49898302dab719f` | `9446ec7abc20c2425e620fe7904370dd8ef05ef977b272b42aab807700308275` |
| E | `a50fbafef2ede90b5f99861c91d61a1da9ede75dffeefb8bfafc62ab34b0dc6f` | `f1b44a87bf0ffd443df400118a66184038460fbc2538e575caef4f4f6c0a1a3e` |
| L | `6e16da65203cc52f7d67785e03c3f33a0800cf89262bfe27ff48f2874ccd41d5` | `de79888a6afff5d058768edc4b3a2f156fc75c8c947164b0b968be821e53cd18` |
| R | `bf4d335addbc90e2d7cadfe10f323f9d9cdf0e9e5a9ce10a9237ecbfcbbbd90e` | `f53bfff5d87f75c684808b32017c8ce178e43b219540b347f9eb9e054589adf0` |
| T | `03023a26d57a58cbaa4e7fe5c6d739f76a49dbc9afe10017393475801b633e72` | `947f7281d65280960621be9431b853a2883469692343746b0c8d8d519293b1f9` |
| Runner | `f1f0d9c834dbe6e5bfc52f217ac110e70247c1a794597f970e517aa1670cb573` | `7847bb3305ca14ae2b7928559e1d6cb6b4c5d7a3b52064bd297c78718627d8b7` |
| Mixed browser | `77e5c85fa14b8c2a0b17396b93253b6a1a5a310d4c1886f001bb45b06de69b0a` | `c6ee9f2398733e52b40c9072c6971c3589294d9be03214de5f090c4a547e977f` |
| Mixed storage | `f70ce9abc02fe5702a8b4bc67bda01aaeddaa9b23683603e8f3865d54c1eb44e` | `6891a65e19bdf7d287f0f980cb61aff7297e90c21a8820f97279ef38ad721640` |
| B | `27a69e1482eb08f68bf0870cd34a60e4ab77097b640b31b59e7870c2223c4d0c` | `4fb05caa9ca17619a3a1800bddf9f3e59d64a868f0a93947c6a4970bfca32b2f` |

Combined basename-sorted SHA-256 index of the four primary and nine supplemental log files: `fcc611e08dde8fc91fed37230c5fdb79491496bff057fd95df1eab6124e7256d`.

Shared exit harness child: `d8e4d20d177376123aec796e064be40ac69dd3dbe8c3fec7b109708dbf0d643f`. Entry-graph harness (second revision): `82c00c9444214875b78d86f78fe674dd4d0b96c57335c3a331bca3fb0248bb0d`; receipt: `c6cc1a8277762e845b1facb8fd0b608648f62780c7f8b2879677f4f2c06ada1f`.

No raw notes, device values, screenshots or session material are part of this repository evidence.

## Limits and recovery

This is a development decision for the in-house service path only. It does not prove real identity-provider onboarding, hotel-selected escalation or intervention rules, external delivery, promotion, a shared owner-accessible Preview, cancellation, exceptional reassignment, physical device results, capacity at 5,000 sessions, or an operational kitchen. No real orders or payments. Missing legacy photography remains a separate [promotion hold](../PROMOTIONS.md).

For the supervisor surface, disable the trusted host option and close its separate runner before closing application pools. Keep prior committed receipts. If an application rollback is needed, verify schema compatibility first and use a reviewed forward correction or matched isolated restore. Do not rewrite history or drop migrated tables as a rollback.
