# W04 · one server seam, one lock, two separate oracles

Generation 2, 2026-12-13 UTC. **Scoped review, not W04 acceptance.** Decision by Prime, graph/config independently reviewed by Worker 1; service candidate by Worker 1 independently reviewed by Prime. See [S05](../plans/S05.md), [S24](../plans/S24.md), [W00 graph](W00-architecture.md), [test input gap](W00-test-boundary.md) and [recovery](../RECOVERY.md).

## Decision

Keep the current React entry, npm lock, router, bundler and strict TypeScript. There is one actual UI and no demonstrated benefit from another package manager, task cache or separate services. Isolate one versioned wire contract under packages/contracts and server policy behind modules/service-requests/index.ts. The domain has no database, wall-clock or transport responsibility. The application asks an injected transaction to read facts and atomically record the approved operation. An acknowledgement is not a current-status read. The contract only describes a submission; it is not a deployed endpoint, production identity, generated OpenAPI client or persistence layer.

Do not implement a server outage by switching to the demonstration. Keep the legacy UI and its no-write assertion separate until an explicit operational composition has an authenticated API, isolated database, audit and recovery proof. An operational application must not import the existing demo, fixture clock or stored mock state. The application must stop before any real order if its authoritative input is missing.

The guard reuses locked TypeScript resolution plus built-in Node utilities, instead of adding a new parser. It addresses the W00 absence of an enforced boundary and direct legacy couplings. The enumerated [84 runtime/type exceptions](../../../tooling/architecture/legacy-edges.json) include edges internal to fixture code, its styles, store, seed and demo controller; they are **not** 84 consumers. Remove the corresponding entry when removing an old dependency. Reject new or stale exceptions rather than refreshing the list indiscriminately. Static analysis is a review aid, not capability isolation or proof of a safe bundle.

## Scoped verification

- SHA 1d6ab0d had a second successful [hosted run](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49110101553). That run predates these new checks. The revised workflow runs them in addition to existing build and discovery; inspect each actual successor.
- npm ci --ignore-scripts --no-audit --no-fund; npm run typecheck; npm run lint; npm run test:boundaries; npm run test:contracts; npm run build. Node 24.24.0, npm 11.21.3, TS 5.9.3. Existing ESLint 9.39.5 deprecation remains, no upgrade bundled here.
- W00 before browser edits: independent graph parity, 65 TS/TSX sources, 334 pairs, 285 runtime. The server candidate adds five production sources: 70 / 339 / 288. No cycles found. Both retain the same 84 enumerated exceptions.
- **RETURN retained:** the first 23 guard controls passed, but an independent 25-case trial found 13 wrong outcomes. Web entry names were not consistently recognized, design-token directions were wrong and clock/random sources could enter pure code. Two TSX probes were not selected. The stronger author suite reproduced ten failing tests before correction. Final [guard](../../../tooling/architecture/boundaries.mjs) SHA-256 34fcb7cb85a688890b2ffa165b8acadf83cd7a9ac0ba3e9156c15e60b243c354. All 34 supplied and 25 independent expectations now held, independent result digest 04fc5813e9497bbf4781f5de4779bf580aea68d6d562e70f2fb63c2d0532984c. Eight deliberate TS errors across three projects were selected and refused. Lint and clean rebuild passed independently with no difference in any of the 112 pre-FE output files.
- Root typecheck now includes the browser specs and server/contract tests. The first trial used Node settings for browser specs and exposed four missing alias errors. A separate project inherits app paths and DOM options. Browser packages and web applications are selected by the app project. Compare --listFilesOnly for all four configs; do not treat the five historical MJS utilities as Playwright cases or their old strict-JS diagnostics as resolved.
- [Server candidate 7083d78](https://github.com/yamanradwan1-rgb/JIWAR/commit/7083d78de3f29115ca418aa09e4ce6a1f3bc627d): 18/18 synthetic boundary tests rerun. A separate 31-step table varied each of four scope keys, six server-owned fields, service and grant windows, alias, revision, quantity, note, conflicting keys and two scopes. One insert at 3 × 125 minor units and one retry binding. The staff sequence allowed acceptance before assignment and rejected mismatched department, stale version, off-duty completion, missing delivery and repeat completion. Final status completed at version 5. Private script/result SHA-256 45956570c0e3e33606a81b834605746f8072226da120d4e77e2c1edd3455a591 / cb4d278ac830350ba58cf7560e85e709a252b44eb7e24c075a6459d12d559386. **No database call or product journey**. Grant locks, receipt integrity, cross-stay visibility, duplicate races, commit uncertainty and audit atomicity require separate PostgreSQL evidence.

## Paired early build measurement

Linux cloud, four-CPU affinity, alternating order, same lock (SHA-256 0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63). Three clean installs with a hydrated **offline** package cache and empty build output, then five retained-cache builds per arm. Warm means no explicit invalidation, not that every compiler cached its output. Median process wall / CPU seconds, median process peak RSS (KiB) and working export size (KiB):

| Arm | Build cache | n | Install wall | Build wall | CPU | Peak RSS | Disk |
|---|---|---:|---:|---:|---:|---:|---:|
| 1d6ab0d | clean | 3 | 5.268 | 16.339 | 24.084 | 591232 | 175864 |
| first service + typecheck | clean | 3 | 5.067 | 16.233 | 26.319 | 680596 | 175988 |
| 1d6ab0d | retained | 5 | — | 15.429 | 24.457 | 591740 | 175864 |
| first service + typecheck | retained | 5 | — | 16.518 | 27.724 | 680740 | 175988 |

These measurements compare the early combined tree af0b89341191ece2bf8c717a84d00eada195d96f before the web-root correction and any locale change. Shared host; no speed or network-performance claim. Samples SHA-256 4697d2d8f7d1ee9b459c806c1f945f3f3da07c193556130e0dfaca6f9ddbb55d. All 16 outputs: same 112 paths and hashes, 4,562,825 bytes, identical installed dependency lock. Rebuilding the prior tree in empty output verifies the code-only rollback option. There is no data migration in this change.

Still required: full browser results on the changed frontend, route-level measurements, actual client compatibility, operational integration, image rights, private Preview and enforced access checks. Do not credit earlier negative controls as product acceptance or historical failures as new regressions without comparison.
