# W00-I · Application dependency map

**Question:** Can one safely enable an operational towel request by replacing the
guest confirmation page alone? **No.** Both views read separate fixtures; the
shared provider itself gets the selected hotel from fixture data. This assessment
measures the existing application, not an approved future architecture.

Scope: [S02](../plans/S02.md), [S05](../plans/S05.md), [FR-01–09 and FR-20–22](../05-requirements.md).
Prime, 2026-12-13, unmodified application at `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`.
Related [domain audit](W00-backend.md) and [UI inventory](W00-frontend.md).

## Reproduce on the exact source snapshot

Run from a clean checkout containing the [read-only analyzer](W00-architecture.mjs)
and the same source, using Linux, Node 24.24.0 and the locked TypeScript 5.9.3.
The analyzer intentionally refuses source drift. It is a historical measurement,
not a permanent restriction on editing the application.

```sh
npm ci --no-audit --no-fund
find src -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
./node_modules/.bin/eslint --no-ignore docs/autonomy/evidence/W00-architecture.mjs
node docs/autonomy/evidence/W00-architecture.mjs
```

- Source manifest: `1244b1fb27a7dd913de20920b547481755413fcd90000915df7c46d7fd5384cb`.
  The independently sorted filesystem list and Git file list agree.
- Analyzer: `807a290de8b97ffe7581d04c87890b714e14c77ac684dab029a9c9a960c3b973`.
  JSON stdout: `ec11a9662e16a166941dd31373f1514542259f18d218a92e2929a3795ac70e91`.
- The normal lint command ignores the docs directory, so the analyzer is linted explicitly.
  No additional dependencies. In-memory controls recognize a three-node cycle and a
  self-loop, excluding a one-way inbound edge; the acyclic control reports no group.

## What the graph says

| Metric | Observed |
|---|---|
| Inputs | 83 files below src, including 65 TS/TSX files parsed. CSS/JSON imports can be leaves; their contents do not produce TS edges. |
| References | 506 expanded import/re-export references: 361 local and 145 package references. 72 local references are whole-declaration type-only. |
| Distinct directed local pairs | 277 eager, 285 with lazy edges, 334 with types. Duplicate references to the same file pair count once in each column. |
| Lazy loading | Two literal imports and one Vite glob matching eight entries. Two of the glob entries overlap the literals. These are possible dependencies, not a measurement of first-paint downloads. |
| Cycles | No mutually reachable group or self-loop in the measured file graph, including types. No resolution issue reported. This does not prove domain separation. |
| Demo coupling | 33 non-fixture modules import fixtures directly at runtime. Ten modules directly import the commerce store. Eight are in both sets, leaving 35 distinct direct consumers. |
| Files for manual review | Three TSX sources over 300 lines after trimming terminal whitespace: guest/anywhere-dining (383), demo-controller/index (352), hotel/promotions (320). Length is not cyclomatic complexity or a reason for a mechanical split. |

The first analyzer draft omitted Vite's glob and consequently missed the router's
direct relationship to the demo controller. Comparing the graph with the
[router](../../../src/app/router.tsx) exposed this. Only the observed literal glob
is expanded in this audit. No claim about computed calls, style dependency cycles,
runtime bundle reachability, dead code, or third-party internals. A separate, durable
boundary check belongs to W04. Both configured TypeScript projects are strict, but
the root project references only `src` and the Vite/Playwright configuration files,
not the full test tree. Passing `npm run typecheck` is not proof of typechecking
all 16 specs.

An independent Worker 1 review used a different parser (Babel 7.29.15), the
TypeScript 5.9.3 Bundler resolver, and topological elimination. The resulting
counts and consumer sets matched the JSON above, including the eight glob
targets and the two overlapping lazy targets. Nineteen CSS import references
and one JSON import reference are leaves.

## Which seams to test first

1. [The app provider](../../../src/app/providers.tsx) gets hotel identity from
   `getProfile`. Separate presentation language and theme from authenticated
   stay/property context. A URL, demo persona or saved theme does not grant access.
2. [Service screens](../../../src/features/guest/services.tsx) use local catalog,
   department data and example references. [Hotel requests](../../../src/features/hotel/requests.tsx)
   use a separate request dataset plus a browser-local dining integration.
   Prove the guest receipt, assigned queue entry, audited state transition and
   guest activity all project **one stored request**. Do not key by translated name.
3. [The store](../../../src/features/hotel-commerce/store.ts) imports React, seed
   creation, selectors and pricing. Keep deterministic rule tests portable. Do
   not move hook subscriptions, local time controls or example seeds into a
   server domain, and do not leave an offline fallback that fabricates success.
4. [The existing test](../../../tests/e2e/journeys.spec.ts) requires the guest note
   **not** to reach the hotel and checks empty browser storage. Keep that explicit
   simulation contract intact; give the operational vertical slice a separate
   entry point, separate acceptance suite and a build-time check excluding demo
   modules. If the API fails, the user needs a recovery path, not an example receipt.

**Unverified:** a successful full compile and an acyclic file graph are not an
implementation of cross-stay isolation, idempotency, production packaging or a
hosted preview. The W00 dependency map only informs the later [migration plan](../07-architecture.md).
