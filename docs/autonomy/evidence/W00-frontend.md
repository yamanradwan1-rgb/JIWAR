# W00-FE · What the public UI proves

**Scope:** Worker 2, reviewed separately by Prime. The source under test is
`f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. This is an inventory of a
browser-local demonstration, not a certification of [FR-01–28](../05-requirements.md).
No product, fixture, assertion, expected image, timeout or runtime configuration
in the repository was changed for this audit.

## Route and state map

The [root router](../../../src/app/router.tsx) exposes the showcase, design
system, legal notices and asset credits; `/demo/*` and `/scenarios/*` alias
the guide. It also loads the presentation controller. A 404 screen handles
unknown destinations. No internal platform administration route exists. Keep
that domain separate from the public bundle (FR-28).

There are **77 nested declarations**, counting each index, alias and parameter
pattern once and excluding wildcards. These are screens, not 77 working
services. For example, a restaurant cashier is part of the restaurant router,
not a sixth independent authority. Paths below are relative to each group.

| Surface | Declared paths and useful behavior | Operational gap and acceptance target |
|---|---|---|
| [Guest](../../../src/features/guest/index.tsx) (31) | Index, activate, home, explore, activity, orders, help, info and policies. Four-way navigation, property information, stay warnings and localized help. | FR-01/02/06/21/22: the guest context comes from fixture profile and query string; unknown stay states default to active. Do not treat the URL or room number as authorization. Reissue a room to a different stay and verify that history and pending actions do not carry over. Show only reachable property support channels during outages. |
| Guest services | Services, category, item, review, confirmation and request tracking. Search, complimentary/paid labels, department, quantity, note, edit and sample timeline. | FR-03–06: [confirmation](../../../src/features/guest/services.tsx) renders a fixed fixture reference, not a write. Tracking reads default quantity, room and example times. Preserve the demo as a separate mode; require a real receipt and versioned updates in the service path. |
| Guest commerce | Promotion detail; dining, resort venue, menu/cart/checkout and dining order; partner detail, offer and voucher; occasions, product, checkout/review, confirmation and gift tracking. | FR-10–18/23/25–27: hotel commerce uses a local store. Gifts and independent offers are visible by default in guest home, explore, activity and elsewhere. Gate discovery, direct URLs, APIs, reminders, choice lists and activity by property entitlement and eligibility. With partners off, hotel dining must remain fully usable. |
| [Hotel](../../../src/features/hotel/index.tsx) (20) | Overview, requests and detail drawer, rooms and detail, stays, QR, departments, services, team, partners, properties, branding and settings; promotions, dining, locations, notifications, activity and analytics. | FR-05/07–12/18–20/27: separate fixture service requests from the local commerce tab. Staff, QR, assignment, notifications and audit need authenticated, scoped operations. Revoke a role mid-session, race two assignees and verify changes independently as guest and staff. |
| [Restaurant](../../../src/features/restaurant/index.tsx) (14 with cashier) | Overview, offers, new/detail/edit/publish, redemptions and detail, reports, branches and detail, team, settings. | FR-25–27: this is the optional external offers business, not the hotel's kitchen or a POS. Preserve branch-specific terms and eligibility, but require actual permissions. Disable the entire module in the default core, including retained links. |
| [Cashier](../../../src/features/restaurant/cashier.tsx) (one of the 14) | Cashier form, branch selector, outcome examples, validation, confirmation dialog and sample receipt. | FR-26: existing validation and confirmation are independent UI steps; a sample receipt does not consume a voucher. Require validation to be read-only, atomic one-time redemption and branch-scoped history without guest room information. |
| [Merchant](../../../src/features/merchant/index.tsx) (12) | Overview, catalog, new/detail/edit, order list/details, delivery, coverage redirect, team, reports and settings. | FR-23/24: shared gift imagery and catalog are useful; editor drafts, delivery/staff previews and sample orders are not fulfillment. Enforce separate provider scope, coverage and authorized handoff point. A requested time is not a delivery promise. |

The two PRD 1.0 originals were read from DOCX including all ten tables in
each language. Both describe 28 matching requirement IDs, five journeys
and hotel-first scope. Their optional settlement examples are **not** approval
to collect money, charge a room or enable a provider. Operational contracts
must follow the [owner decisions](../01-decisions.md), not the historical
[demo contract](../../ui/PHASE_02_CONTRACT.md).

## First operational proof: towels

1. Preserve [the legacy journey](../../../tests/e2e/journeys.spec.ts), which
   explicitly verifies that the edited note **does not** reach the hotel and
   no request is stored. A pass there proves the simulation boundary.
2. Define one service identifier and routing source before wiring the UI:
   guest `extra-towels` and hotel `towels` currently differ. Room 305 can
   be active in the commerce preview while hotel fixtures list a scheduled
   and a past stay. Never join real operations by display strings or reuse
   the static sample reference as an identifier.
3. In a distinct operational test, use independent authorized contexts.
   Submit a non-default quantity and bilingual note; verify a single stored
   request, housekeeping routing, staff acceptance, assignment, state history
   and guest timeline. Exercise response loss, retry, reload, server restart,
   reassignment, stale update, expired stay, re-occupancy and another property.
   No cross-guest draft, phantom success or duplicate. No silent fixture
   fallback when the service is offline.

## What to retain and reconcile

- [Guest presentation](../../../src/app/guest-presentation.tsx) uses one React
  tree and a same-origin iframe portal, not a second application. A requested
  device frame needs a fine pointer, at least 1024 CSS px width and 690 px
  height. It mirrors locale, direction, theme and styles. Its 24-entry in-memory
  draft history spans presentation changes, not durable recovery. Retain the
  modal focus loop, skip link and native mobile fallback. Test real devices
  separately from the framed demonstration.
- [UIProvider](../../../src/app/providers.tsx) synchronizes language/direction
  with the document. The theme persists via browser storage; the initial
  language and property are in-memory defaults. Preserve mixed-direction
  references and [JOD formatting](../../../src/lib/format.ts). Property
  timezone/locale must eventually come from the authorized property rather
  than a fixed Amman date/offset assumption.
- The [commerce store](../../../src/features/hotel-commerce/store.ts)
  serializes both profiles into one browser key. The module's subscribers
  are not separate browser sessions. An in-memory update can outlive a
  failed storage write for that tab only. Preserve price re-review, destination
  checks, immutable snapshots and non-stacking discounts as characterization
  tests, not evidence of database idempotency or isolation.
- [Campaign observation](../../../src/features/guest/promotions.tsx) records
  an intersecting card once per stay/campaign key, or immediately if the
  observer API is absent. [Current analytics](../../../src/features/hotel/commerce-analytics.tsx)
  count exposed pairs and attributed non-cancelled, non-rejected orders;
  delivered value is separate. Define visibility duration, ordering,
  attribution window, cancellation treatment and zero denominators in S14.
  Do not equate attribution with incremental revenue or payment.
- [Tokens](../../../src/styles/tokens.css) include Alexandria, both color
  schemes, a 4 px spacing scale, motion and the six PDF primitives. The
  [manifest](../../../public/brand/manifest.json) matched all 33 listed
  artwork hashes, and its source hash matched the actual 14-page guide.
  **Package integrity is not design equivalence.** The current primary
  [Threshold SVG](../../../public/brand/threshold-primary.svg) uses a
  630×701 mark, stroke 116, dot diameter 170, scaled inside 652×748,
  with #101B25 and #BB946C. The [historical reconstruction](../../ui/BRAND_IMPLEMENTATION.md)
  specifies 652×748, 114, 172, Near Black #161616 and Bronze #B58863.
  The light semantic action is #101B25, not the PDF's Near Black. Preserve
  both references; resolve the intended latest master with evidence before
  replacing artwork, snapshots or branded UI. The current brand test pins
  the revised geometry, not visual equality to the PDF.

## Photography: known baseline dependency

[The mapping](../../../src/features/guest/hilton-preview-photo.tsx) describes
16 primary WebPs and five responsive variants. **0/21** are present in the
public checkout, as intended. The separate [approval manifest](../../../src/lib/hotel-photos.generated.json)
is empty. Its integrity test has no active entries to validate. The
[showcase](../../../src/features/showcase/index.tsx) hardcodes pool and sunset
URLs. The guest image component returns its fallback (normally null) on
decode failure, so a clean DOM inspection can still miss a failed request.
A gallery link or source credit is not a license.

1. Do not restore or distribute private photos, fetch replacements from a
   hotel website, or substitute generic images under property filenames.
2. Separate the historical private-presentation fixture from the distributable
   fictional catalog. Use original imagery or individually licensed local
   assets with an evidence ledger, rights scope, hash and subject-accurate
   AR/EN captions and alt text. Remove any venue-specific caption from an
   illustrative fallback; retain independent-presentation disclosures.
3. Give missing media an intentional reserved aspect ratio and text-safe
   fallback. Check actual image decoding, foreground contrast, mobile/desktop
   crop, both themes and no broken requests. Keep the original failing
   property assertions visible pending authorized assets or a separately
   reviewed product/test contract. Do not suppress failures to appear green.

## Reproducible QA boundary

The dedicated Git archive matched **258/258** tracked blob IDs at the source
SHA. This kept hardcoded legacy screenshot paths out of the working tree.
Node 24.24.0 / npm 11.21.3, Debian 13 x64. A clean `npm ci --no-audit --no-fund`
with a writable private cache installed 182 packages. Playwright 1.65.1
discovered **270 tests in 16 specs**. Five other standalone scripts are
not discovered tests; the external reference collector was not run.

The system Chromium launcher had no executable behind it. Two bounded
installation attempts for Playwright Chromium 159.0.8154.6 failed (403 /
connection reset). A separate, integrity-checked test-tool directory provided
`@sparticuz/chromium@158.0.1` (Chromium **158.0.8127.0**). Its executable
SHA-256 is `78af8b346e62fd075f14f898754c867a217302095cac0efb5560f9307aff3121`.
An external config imported the original and only fixed **the executable**
and resolved its original test/server directories against the export.
Before and after that selection, `playwright test --list --reporter=list`
had the same SHA-256 `bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d`.
Use the locked official browser again when available; the fallback is not
a claim about its behavior.

```sh
# In a verified disposable export; never reuse an unknown server.
CI=1 PLAYWRIGHT_JSON_OUTPUT_NAME="$RUN/report.json" npm run test:e2e -- \
  --config="$LAUNCHER" --workers=3 --output="$RUN/output" --reporter=list,json
```

The ordinary Vite server binds strictly to loopback. Retain traces,
screenshots and original failures privately. No shared Preview or deployment.

### First-run status

In progress. Do not infer a pass count or classify all failures as missing
photography. Reconcile the final JSON against discovery and the individual
failure traces before closing W00-FE.
