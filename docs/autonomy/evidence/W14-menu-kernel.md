# W14 · In-house menu rules and one-line selection

**G2-W14-MENU-KERNEL · 2026-12-14 UTC** · FR-13 subset, [S13](../plans/S13.md). Parent `d0c96810f0db75c56826133d98c7e4865c204f80` records the [common service recovery gate](W13-journey.md). This increment defines the shared [data shapes](../../../packages/contracts/src/dining.ts) and [module entry](../../../modules/menus/index.ts). It adds no staff entitlement, storage, endpoint or ordering screen.

## Behavior and trust boundary

- A publish command replaces a whole bilingual edition. Validate every category, item, modifier group and choice, including hidden entries. Reject unknown fields, conflicting identifiers in the same scope, impossible group limits, malformed labels, non-integral prices and unsupported currency. The caller must still compare the expected revision with a locked authoritative edition. The parser does not make that comparison.
- The item cap is 128 across at most 16 categories. There are at most eight groups per item, 24 choices per group and 512 choices per edition. Group totals include multiplicity **per portion**. Item and option quantities are separately bounded. Prices are integer minor units, not customer-supplied selections. These are technical parsing limits, not a hotel's selling policy.
- The server must supply current, authorized property and coverage facts and a scoped review token. The existing property-hours helper evaluates minutes in the property's time zone, including overnight hours. Hidden venues and mismatched currency are not offered. A paused venue, a closed venue and one with no coverage are distinct. Hidden choices disappear; if a required minimum becomes impossible the item cannot be selected.
- Decode a stored edition again before projecting it. Reject invalid or enriched rows; never spread staff metadata into a guest result. A publication needs an explicit registry; an empty registry permits text only. Missing or withdrawn media permission makes the guest image null, not the text. No image assets ship here. A future caller must bind any authorized key to its exact property, usage and approved variant before supplying it.
- Reproject inside the authorized operation before checking a line. Never accept a browser-supplied snapshot as current. A stale review token calls for review; unavailable items are not silently replaced. A successful check confirms only a valid selection now. It is not a quote, reservation, order, stock change, charge or payment.
- Compact UTF-8 limits are 128 KiB per publication and 32 KiB per selection, after structural parsing. They do not limit raw HTTP bytes. A future transport needs independent, route-specific limits; no existing route limit changed here.

## Evidence and reproduction

The exact four-file manifest is `2d562e04e89a98528c81eb5d5379208d003ac81360e5d73ba05f47865abdc6eb`. Reproduce its digest from the checkout root:

```sh
sha256sum packages/contracts/src/dining.ts modules/menus/domain/catalog.ts modules/menus/index.ts tests/contracts/dining.test.ts | sha256sum
```

During private preparation, an absent registry could approve a publication or interrupt reading it. The corrected tests distinguish explicit approval from a readable text fallback. A 131,073-byte command initially passed despite the intended aggregate limit. The [contract cases](../../../tests/contracts/dining.test.ts) now accept 131,071 and 131,072 bytes and refuse 131,073 even when the two largest inputs have the same number of UTF-16 code units. A valid selection can exceed 16 KiB. A larger allowance never overrides choice counts or per-portion limits.

An earlier projection trusted a typed source row. Eighteen enriched-row controls failed before the entry point decoded the complete edition and passed afterward. Worker 2 independently compared the two private versions: 0/58 refusals before, 58/58 after; the corrected view also stayed detached in 58/58 source-change checks. These are focused synthetic controls, not additional CI case counts.

Run in an isolated export, with Node 24.24.0, npm 11.21.3, a hydrated lockfile cache and `JIWAR_PG_BIN` pointing to a trusted PostgreSQL 17.12 installation for the last command:

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
node --test tests/contracts/dining.test.ts
npm run test:contracts
npm run test:boundaries
npm run typecheck
npm run lint
npm run build
npm run lint
node --test --test-concurrency=1 tests/integration/service-supervisors.test.ts tests/integration/service-follow-up.test.ts
```

The clean role run installed 199 packages. All 12 focused cases (included in 145/145 contracts), 34/34 boundary checks and 17/17 prior supervisor and follow-up database groups passed with no failures, cancellations, skips or todo. The import scan reported 154 sources, 570 pairs, 423 runtime, 84 tracked legacy edges, no violations. Types, lint, build and post-build lint passed. The 112-file demo output retained the [parent digest](W13-journey.md) `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`. Worker 2 confirmed the four-file input and independently ran the focused, contract, boundary, type and lint checks on this parent. No full database or browser rerun is claimed by this role.

**Next:** separately authorized F&B editor appointments, property-bound persistence and current guest and staff reads. Keep restaurant service separate from external providers. This is not FR-13 completion, a pricing decision, a preview or a deployment. Until consumers are integrated, the parent checkout is the rollback point; there is no migration in this change.
