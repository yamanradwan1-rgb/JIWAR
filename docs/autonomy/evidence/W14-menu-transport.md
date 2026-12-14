# W14 · In-house menus over a protected local host

**2026-12-14 05:15 UTC · Scoped engineering acceptance.** This step connects [the immutable editions](W14-menu-storage.md) to an opt-in service. It does not release the guest or editor controls, activate a restaurant, place an order, authorize images or deploy a site.

## Contract

[API](../../../apps/api/office.ts) and [document host](../../../apps/api/office-page.ts) use an explicit server composition, `dining: 'lab-v1'`. With it absent, four same-origin HTTPS POST routes are unavailable (404). A room sign, browser marker or opaque comparison value never grants access.

| Path under `/api/v1/` | Scope and check | Raw body limit |
|---|---|---:|
| `guest/menus` | Active in-house session, list or exact visible venue | 16,384 B |
| `staff/menus` | Appointed F&B editor, list or exact current edition | 16,384 B |
| `guest/menus/select` | Recheck the current choice, not an order | 32,768 B |
| `staff/menus/publish` | Whole edition, quoted If-Match editor context and expected revision | 131,072 B |

The limits apply before JSON interpretation to declared and streamed bodies. Existing field and canonical limits remain. No other route gets a larger body budget. The tenant is server-selected. A guest and staff cookie can coexist without substituting for each other. The guest response has a review revision, not the editor context. The condition on publish cannot replace a current appointment.

## Evidence

- [Disposable TLS and PostgreSQL](../../../tests/integration/menu-https.test.ts): initial red `24603df227158ae79c0ff1158960153f998e49754f0310d526d0c51a77cde1c4` followed by 2/2 `a0de45fda7a276ea73a71631f8763b6b562657376e25be812cd3ad94061c94d1` on the first core. The same routes were included in the final run. Wrong origin, wrong audience, unappointed dispatcher, client-supplied tenant, absent or stale condition and obsolete selection have distinct negative controls. Oversize rejected before any edition existed. The boundary fixture used legal JSON with padding, both Content-Length and chunks: four successful publishes, zero service requests.
- [Document witness](../../../tests/office/menu-composition.test.ts): omitting the marker yielded 763 instead of 812 bytes in the first mismatched document, red `b1e9c3c978632a304fd1bdb2da22d730f3d86e3c1c2c5b709576da0eca3f8ab8`. The corrected host emits one `jiwar-hotel-dining` marker when enabled and preserves the independent update and staff-only follow-up markers. Four compositions × three routes (staff, guest, room entry) × GET/HEAD produced 24 exact replies, including byte lengths, empty HEAD, no cookies, no-referrer and private no-store. Raw artifact pin unchanged. This check belongs in the built office lane, not the database-only mount.
- Final four-file manifest `c575787a0d226658f3e863049eee002faacc5cc853510313ad7b752b516aa879`. The focused 5/5 receipt including the adjacent entry tests was `8dbc905ea9bf0c0bfd4e2d4de61fd64544989dd466a13b909ac0a06d15481fed`. W1 reviewed the implementation, staging closure and exact marker checks. W2 independently exercised the HTTPS cases, reviewed the workflow and compared the final archive and receipts. Separate browser trials of unpublished controls are not acceptance of the screens here.

## Exact assembly

Parent `e52d0939c20131930cbce4a8342ab74d011922e7`, source tree `e18c95fe3afd5c2958deedddbdc31195c6bb19d2` (583 tracked paths before transition records). The four paths above plus the [workflow](../../../.github/workflows/jiwar-g2.yml) are the only source delta. Full unfiltered database and office minimums increase from 124/17 to 126/18. Fresh locked install, typecheck, lint before and after builds, 34 boundaries, 150 contracts, 126 disposable PostgreSQL checks and 18 office cases passed locally, 328 in all with no skipped, failed, cancelled or todo. Digest of the four basename-sorted SHA-256 log lines: `f4021e3f3563da4905d142e143b6a26263ba7ed572dec8f60a949f5bdb0e5b44`.

From the project root, sorted sha256sum lists for 112 demo outputs (`dist`) and 18 operational outputs (`build`) remain `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c` and `b3a7a7b0734e0d54af0e74cf42c614fb7123fa53ade978ef904a95d8db2738f8`. The document test independently checks what is served. Reproduce via the locked project scripts in the workflow with disposable local PostgreSQL, local test TLS and the pinned Chromium. The [hosted parent](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49217192419/job/151410260069) tested the storage step, not this delta.

Leave the feature uncomposed to withdraw this route set. Keep schema 020 and all edition history. The next step is the separately reviewed text-only guest and editor UI. No claim of real account issuance, physical device coverage, public or hosted Preview, legacy promotion, capacity, or dining transactions.
