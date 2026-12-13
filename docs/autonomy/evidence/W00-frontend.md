# W00-FE · What the public UI proves

**Scope:** Worker 2. Independent reviewer: Prime. The source under test is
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

### Scope of the browser inventory

Every discovered case is in [tests/e2e](../../../tests/e2e). In particular,
`phase01.spec.ts` contains 44 English and 15 Arabic desktop routes, 24
secondary desktop checks, 35 narrow routes, 45 responsive checks and 2
shared behavior checks. A test can inspect many routes or both languages;
the count is **cases**, not pages, state permutations or unique screenshots.
The four local-store tests run in a browser. There is no separate unit,
database-backed integration or operational journey suite in this baseline.

The five standalone utilities do not add cases to the Playwright total:

- `guest-device-audit.mjs` and `presentation-audit.mjs` read historical
  crawl files absent here. The latter requires 241 original routes and
  101 original framed routes. Do not regenerate a supposed baseline
  from the version under test.
- `surface-audit.mjs` is a separate breadth-first link census. A new crawl
  cannot certify historical parity or reach states that require input.
- `inspect-layout.mjs` selects Microsoft Edge, not available here.
  `reference-review.mjs` targets an external presentation, outside this
  local baseline. Neither was used to claim a pass.

### Visual checks and asset footprint

In the first run, a 320 px English showcase screenshot shows the broken
hero image and a dark-on-dark fallback in the property thumbnail. The
three-column gift shortcut breaks “occasions” mid-word. This remains a
layout issue even when the document itself has no horizontal overflow.
At 320 px in Arabic dark mode, the guest menu header wraps the property
name onto three lines. The full-page screenshot also contains the fixed
bottom bar in mid-capture; that artifact alone cannot prove a blocked
control. Verify live keyboard and touch reachability before changing it.

The menu has a separate **content mismatch**, not a missing-file error.
[The drink fixtures](../../../src/features/hotel-commerce/seed.ts) assign
both iced coffee and fresh mint tea to the same local `coffee.webp`, a
table setting with juice, a cup, metal pots and a croissant. This is not
the distinct breakfast asset. Sparkling water explicitly selects
`jiwar-fallback.svg`, an abstract coastal scene. The
[menu card](../../../src/features/guest/anywhere-dining.tsx) uses the item
name as alternative text. Use accurate, rights-cleared item images or
an explicitly generic, decorative fallback with the item name in text.
Check the content, not just the image's HTTP status and dimensions.

On the Arabic 390 px cashier screen, the reference remains left-to-right
inside a right-to-left form; the sample disclosure distinguishes review
from actual redemption. In the English mobile towel confirmation, the
success icon sits above a disclosure that **nothing was sent**. Keep the
distinction explicit in demo mode and reserve operational success for a
server receipt. Arabic dark staff screens show the request tab, filters
and empty state. The framed Arabic guest campaign and its hotel context
are separate from the native staff layout.

The 112-file build from Prime was checked against its manifest before
measurement. All 35 JavaScript chunks total 968,322 bytes (294,132 bytes
compressed separately with gzip level 6), the entry chunk 323,686
(103,661); all eight CSS files total 253,777 (47,476). The variable
Alexandria font is 126,424 bytes. These are **file sizes**, not initial
network transfer, cold-start performance or field measurements.

### Full suite, unchanged test sources: run-01

The runner attempted all **270** cases in 1,661.7 s and returned a nonzero
exit status: **237 passed, 33 unexpected, 0 skipped and 0 retried**.
Of these, **258 reached the test body** (237 passed and 21 failed). The
other 12 failed during browser launch and are counted as environment-blocked
rather than executed assertions. This is one run, not a union of reruns.
All 270 unique IDs, titles and source lines matched discovery. Playwright
classified 29 unexpected outcomes as `failed` and four as `timedOut`.
The failure analysis below uses the actual error messages and traces;
a case that reports a timeout can still receive the runner label `failed`.

The following rows partition the original run. Spec names omit `.spec.ts`.
The last three numeric columns are disjoint and sum to the 33 unexpected
outcomes.

| Spec | Cases | Pass | Photo | Other failure | Launch blocked | What it covers |
|---|---:|---:|---:|---:|---:|---|
| `brand-identity` | 7 | 6 | 0 | 1 | 0 | Asset hashes and geometry, typography, palette and clearance |
| `catalog-consistency` | 4 | 3 | 0 | 1 | 0 | Gift catalog parity, voucher eligibility and unavailable services |
| `demo-launcher-slot` | 1 | 0 | 0 | 1 | 0 | Single top-bar launcher and narrow layout |
| `foundation` | 1 | 1 | 0 | 0 | 0 | Guest and staff composition, direction and dialogs |
| `guest-device` | 20 | 17 | 0 | 3 | 0 | Real iframe rendering, native fallback, state, drafts, history, dialogs and motion |
| `guest-scrollbar` | 12 | 0 | 0 | 0 | 12 | 25 routes in each mode, theme/locale scroll, keyboard, touch and cleanup |
| `hotel-photos` | 3 | 1 | 2 | 0 | 0 | Manifest integrity and hero/guide decode requirements |
| `journeys` | 7 | 6 | 0 | 1 | 0 | Simulated QR, service confirmation, vouchers, cashier, tracking and reset |
| `legal-footer` | 8 | 7 | 0 | 1 | 0 | Legal links, obsolete controls, locale, width and palette |
| `modal-focus` | 2 | 2 | 0 | 0 | 0 | Dialog dismissal, restoration and drawer transitions |
| `phase01` | 165 | 156 | 8 | 1 | 0 | Route rendering, responsive layout, navigation and reduced motion |
| `phase02-journeys` | 7 | 7 | 0 | 0 | 0 | Hotel dining, campaigns, pricing review, service points and local fulfillment |
| `phase02-store` | 4 | 3 | 0 | 1 | 0 | Local eligibility, snapshots, duplication, delivery, status and reset |
| `presentation-experience` | 20 | 19 | 0 | 1 | 0 | Navigation, device, compact arrival, vouchers, inspection and keyboard |
| `removed-experience` | 6 | 6 | 0 | 0 | 0 | Six presentation destinations; obsolete persona absent |
| `theme` | 3 | 3 | 0 | 0 | 0 | Persistence, frame inheritance and phone controls |

- **10 photo failures.** The two [hotel photo cases](../../../tests/e2e/hotel-photos.spec.ts)
  fail at line 34, before reaching the guide assertions. Another 8
  [Phase 01](../../../tests/e2e/phase01.spec.ts) showcase cases fail on the
  broken loaded image list (2 desktop cases, 5 responsive widths and 1 reduced-motion case).
  Each failure has a matching network trace. Vite returned HTTP 200 with
  **HTML**, not WebP data. A status-only check would miss it. Do not map
  all 21 absent assets to 21 failed tests.
- **11 other timeouts:** 6 test deadlines and 5 assertion deadlines.
  These are not attributed to missing images. Other jobs overlapped the
  run on this host; that is not proof of the cause. Test duration is not
  a measure of guest-facing latency.
- **12 environment blocks.** [The scrollbar spec](../../../tests/e2e/guest-scrollbar.spec.ts)
  replaces launch options to remove the browser's default hidden-scrollbar
  flag. This superseded the fallback executable, so all twelve launches
  looked for the absent pinned shell. No scrollbar assertion ran in this
  pass.
- **Evidence:** 33 original failure traces, 21 runner failure screenshots
  and 377 separately generated legacy PNG files retained privately.
  Original JSON report SHA-256:
  `71483937e3dd69c649cbe1fc501a5d63ba22c6b981e645847740b8cf667a38e1`.
  There is no earlier comparable full cloud run here to establish which
  defects, if any, are new. The baseline has unresolved failures.

### Targeted diagnostics

Each diagnostic uses another clean export, with the original test and
configuration files untouched. `npm ci --offline --no-audit --no-fund`
installed 182 packages in each. Both matched the original 258 source blobs
and discovery list. Export the exact selected titles to a private test
list and compare discovery, IDs, source lines and actual reports. Use the
same test command with `--workers=1 --test-list="$SELECTION"`. There were
no timeout changes, approved image updates or fixture replacements.

**Run-02** (325.4 s, exit 1): all 21 previously executed failures reached
test bodies; 10 passed and 11 failed, with no skips or launch blocks. All
ten photo failures reproduced. Ten timing cases passed on repeat; those
results do not erase the original failures. The remaining case,
[brand artwork at line 93](../../../tests/e2e/brand-identity.spec.ts),
reached its 30 s deadline in run-01. On this cold repeat it instead hit
the 5 s main-heading wait on the hotel dashboard while the loading
screen was still present. The trace shows two hotel module requests
lasting 4.22 and 4.89 s. This is not a failed geometry assertion.

Prime independently reran that exact case with one worker against the
verified compiled build (`npm run preview -- --port 4173 --strictPort`).
It passed in **25,535 ms** within the unchanged 30,000 ms limit. This
does not establish one cause or clear either development failure.
Independent report SHA-256:
`3d1e58c360aa7380ebce81b941f0863742e19c654dbe38b64f54bf0adfd71ea6`.

Run-02 retained 11 traces, 11 failure screenshots and 54 legacy PNG files.
Report SHA-256: `58d1fb491607b5b7298f4b25cb1a8761795f1ed5fbb2b89043a7927aabbace6d`.

**Run-03** (189.8 s, exit 0): all 12 previously launch-blocked cases
executed and passed, no skips. A temporary Playwright `launchServer`
bound only to loopback used the same hashed Chromium 158 executable and
the spec's `ignoreDefaultArgs: ['--hide-scrollbars']`. The helper verified
the actual version and absence of the flag before allowing the runner to
connect; it did not install 158 under a 159 alias. The original tests
exercised 25 routes in both the iframe and native layout, plus language,
theme, wheel, keyboard, navigation cleanup and emulated touch.
Report SHA-256: `abb298402fe669066aae54a088e18a429da28c5e2dec95fcc262be6bb5753765`.

All 33 originally unexpected cases now have separate, ID-matched
diagnostic outcomes. None remains unexercised because of the missing
browser. **This is not a green full run** or evidence for the pinned
Chromium 159. Retain the cold-development failures and repeat the
protected suite on the approved browser before relying on it.

### Separate build sample

Not part of the 270-test denominator. A private Playwright helper checked
all 112 file hashes before serving the same compiled build from memory,
on an ephemeral loopback port. Only same-origin reads were allowed. No
service worker, external requests or real accounts were needed. The
local link census could run concurrently; these are not performance
measurements. All times below are UTC on 2026-12-13.

**Method.** Fix the page clock at 16:30, 2026-11-30 in Asia/Amman. Use
reduced motion. Start each route separately in a touch-enabled and a
regular desktop context. Switch the app, not the browser locale, through
EN light, AR light, AR dark and EN dark. Wait for fonts and two animation
frames at each size. Record the HTML language, direction and theme,
nonzero heading dimensions, Alexandria font load and horizontal document
overflow (limit 2 CSS px). These checks do **not** evaluate all text,
controls or imagery. Screenshots were retained privately; samples were inspected in
both directions.

- Six primary routes: `/`, `/guest/home`, `/hotel/requests`, `/restaurant`,
  `/restaurant/cashier` and `/merchant`.
- Chromium: 320×740, 360×800, 390×844, 430×932, 768×1024, 1024×768,
  1366×768, 1440×900, 1920×1080, 844×390 and 740×320.
- Two anchors: 390×844 and 1440×900. Chromium also sampled guest
  services, extra towels, help and the hotel restaurant menu, plus staff
  promotions, dining, locations and analytics at both anchors.

| Engine | Time | Scope | Cells observed / planned | Captures |
|---|---|---|---:|---:|
| Chromium 158.0.8127.0 | 03:45:52–03:52:14 | Six × 11, eight × 2 | 328 / 328 | 32 |
| Firefox 159.0 | 03:52:18–03:54:33 | Six × 2 | 48 / 48 | 14 |
| Playwright WebKit 27.2 | 03:54:35–03:57:05 | Six × 2 | 48 / 48 | 14 |

All **424** planned cells were unique and met those narrow checks; none
had horizontal document overflow. No page exception or attempted external
or non-read request was logged in the 52 route contexts. **All 60 showcase
cells had a broken image** (56 had two at measurement, four had one).
The checks could pass even when a headline was difficult to read.

**Visual and accessibility findings**

- The static server returned **404** for absent WebPs, unlike Vite's HTML
  response. The showcase retained broken hero and thumbnail images.
  In the [guest home](../../../src/features/guest/general.tsx) desktop
  capture, the pool caption remained under a blank panel after the
  missing image element disappeared. Couple the caption to availability.
- On Chromium the failed thumbnail in light mode inherits #142536 on #101B25, a
  computed contrast ratio of **1.12:1**. In dark mode the same pair of
  roles uses #F5F1E8 on #0D1822 (15.91:1). The English “occasions”
  label split across lines at 320 px in both schemes. All 24 sampled
  menu image instances (three drink cards × eight settings) decoded with the
  mapped item names; that confirms the content mismatch described above,
  not a missing file.
- **WebKit theme transition:** Arabic 390 px captures just after switching
  to dark showed low-contrast headings in hotel requests and cashier.
  Eight separate 390 px comparisons checked initial and settled colors
  without suppressing animations: WebKit AR and EN with reduced motion,
  WebKit AR with no motion preference, and Chromium AR with reduced
  motion on both routes. The WebKit reduced-motion cashier subheading
  initially used #142536 on #1B2D3D in both languages (1.11:1).
  After at least 1.5 s it used #F5F1E8 (12.51:1). All eight main headings
  had the expected color at the settled and reload checks. This is an
  interim readability risk, not proof of sustained failure on Safari.
  Test switching mid-task as well as the settled theme; inspect the
  [global reduced-motion rule](../../../src/styles/globals.css) before
  changing it.
- Keyboard at 320 px in EN light and AR dark on Chromium: 30 tab stops
  per guest menu, 29 per staff request list and 14 per cashier view
  (146 observations). Five interior points in the visible part of each
  focused control hit it or its descendants. This did not reproduce a
  fully obscured control in those paths. It does not prove that every
  focus indicator or touch target is adequate.
- In a separate 320×740 Chromium sample, the Arabic gift shortcut also
  stranded its final letter on a line. The Arabic hotel name settled
  at three lines in a 92 px header on home and menu, both directly and
  after a 740×320 resize. One earlier resize estimate of seven lines
  did not persist. All six enabled menu buttons in both layouts passed
  Playwright trial taps and center hit checks; no item was submitted.
  The showcase gallery link was 15 px tall and three restaurant
  reference links were about 20 px tall. These merit a touch review;
  small bounds alone do not account for spacing or inline exceptions.
- axe-core 4.10.3, Chromium only: 28 scans (each of 14 routes in AR dark
  at 390 px and EN light at 1440 px), tags WCAG 2 A/AA, 2.1 A/AA and
  2.2 AA. **No automatic violations reported. Nine scans required
  manual review**: six for contrast and six for prohibited ARIA
  attributes, with overlap.
  A focused recheck of those nine settings identified eight ARIA node
  observations: labels on generic containers in the showcase preview
  and diagram, menu filters and [seven-day volume chart](../../../src/features/hotel/requests.tsx).
  Confirm meaningful grouping or visible headings with assistive technology.
  For 22 contrast observations the tool could not resolve the background
  or text (photo credits, service note and restaurant/analytics tables).
  These are review items, not 30 confirmed failures or a WCAG pass.

**Workflow observations**

- In all six towel probes (two languages × three engines), we opened a
  separate hotel context and changed quantity and note in the guest flow.
  The note appeared in review, not in the guest tracker or the reloaded
  staff dialog. The staff dialog text hash never changed. Confirmation
  explicitly described a simulation. The dark theme survived reload, but
  all three Arabic cases reset to English/LTR. This matches the
  [demo provider](../../../src/app/providers.tsx): theme is stored;
  language starts at English in memory. Set an explicit operational
  preference and re-occupancy policy for FR-21 rather than treating the
  reset as an acceptance requirement. With an expired stay after reload
  the review control was disabled and the review link absent. This is
  client presentation, not a server-side denial.
- Six simulated QR dialogs (EN light, AR dark × three engines) inherited the
  correct language and theme in a 390×844 frame. Six forward and six reverse
  tabs stayed inside each dialog, Escape returned focus to its trigger,
  and a 390 px host restored the unframed layout. In each engine the
  native guest skip link focused `guest-main`. The framed arrival image
  still failed to load.

In a separate Chromium comparison, two guest contexts initially showed
**Happy Hour**. In the first context only, a second page changed the
hotel demo clock from 16:30 to 18:01. The open guest page read **18:01**
from shared storage, but its primary offer still said **Happy Hour**
after a 2,731 ms observation. Reloading that page showed **Breakfast
tomorrow**. The independent context remained at 16:30 with Happy Hour.
This reproduces a stale view, not server propagation or a verified
isolation guarantee. Separately, the [service queue](../../../src/fixtures/hotel/index.ts)
uses a fixed 14:00 shift while [commerce](../../../src/features/hotel-commerce/seed.ts)
starts at 16:30. Do not join those fixture clocks as a single event
history.

**Gaps.** Headless browser engines and emulated input are not Edge,
branded Safari, a physical phone, native virtual keyboard, real screen
reader, zoom or hotel-user acceptance. No approved image-difference
baseline was available. The full original app suite was not repeated
across all engines. Recheck actual devices, incomplete accessibility
cases, the unresolved cold-start failures and rights-cleared replacement
media before relying on these flows.

**Evidence and handoff.** Private replay labels: `matrix-chromium-01`,
`matrix-firefox-01`, `matrix-webkit-01`; follow-ups `theme-webkit-01`,
`theme-chromium-01`, `narrow-01`, `axe-01`. Each log records the script
and build manifest hashes. Use the matching private Playwright runner
with the verified build directory, engine and a new output label. Check
the recorded settings and expected tuple set before comparing results.
The 124-entry private evidence index covers 60 sample captures, 22
follow-up captures, logs, analysis scripts, and the original run indexes
and reports. Build manifest SHA-256:
`94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59`.
Evidence index SHA-256:
`991858493e1e79bea025e536188c76ec80fe0532917ed9c7ca462c09b5d73d8b`.
No screenshots or raw logs are in this change. Prime owns independent
review and integration; this baseline is not a production readiness gate.
