# W13 · Towel recovery: one compatible service contract

**14 December 2026 UTC · Prime · synthetic hotel verification, not a roll-out.**

[Case definitions](../acceptance/scenarios-v1.json) · [Functional criteria](../acceptance/functional-v1.json) · [Manual journey](W12-journey.md) · [Transport](W13-delivery.md) · [015 reader](W13-staff-history.md) · [Staff UI](W13-staff-chronology.md)

## 016 · bounded local retry, 03:25 UTC

The corrected manual history parent b844c91f passed [hosted CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49204167988/job/151368407054): 125 contracts, 83 PG groups, 15 operational cases. The legacy job did not run. The connectivity reproduction remains local.

Second parent 58042035: [retry evidence](W13-notice-retry.md). Worker 2's unchanged two-source probe put a healthy peer 3,062 ms after the second failed attempt before the correction, 10 ms before it after ordering by eligibility (4,612→1,540 ms from enqueue in one pair without subscribers). Worker 2 checked nine supplied and four independent cases, plus 23 controls on the new 92-case floor.

Clean combined tree before four documentation changes: `036c74840768ed0cb051b861fd1daffaf846f6a0`. Worker 1 matched all 542 blobs and modes before and after the supplemental checks. 199 locked packages offline; types, lint before and after builds, 34 guards, 125 contracts, 92 PG and 15 operational cases passed without skips. All 112+18 artifacts match the previous correction. 277 legacy cases listed only.

Supplemental 8/8 on the same assembly: C 24 clock probes, 21 queue comparisons, 6 refusals, 7 orders, 14 effects. E 8 write locks, zero deltas after interruption, one order after explicit retry. L 5 versions, 29 responses and 13 exact recipient tuples. E/L each checked 20 markers. R four pending-order reloads. T 40 commands, eight rounds, 104 correlated screen opportunities; pooled p50 [66.31,67.77], p95 [118.10,119.65], p99 [146.81,148.50] ms. Same method and limitations below. Timing log SHA-256 `2756151b604628a13be30bd293ea6fa780b438d712f0b94bf823daad91565384`.

**Disposition:** bounded retry supported locally, default off. Keep dedicated supervisor reminders, manual remediation policy and integrated retest open. No broader FR-20, capacity, deployment or promotion claim.

## Candidate and decision boundary (before 016)

First parent `0035f064767555371a51b907aa7edd67727b4d43` (tree `e576e9926c88ba0b78d84fb958f6126ff6cc7689`) passed [the hosted job](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49199314972/job/151352845741): 34 guard, 122 contract, 83 PostgreSQL and 14 operational cases. Second parent `2e6398c7ce446510e44b1d804f3874f5bc6b49ee`, tree `27ea68534404822c9f377f03b2b3b339fbcbf777`, contains only the five reviewed chronology files and two Worker 2 records. Prime added an independent browser/ledger test and raised the two applicable CI floors. Worker 2 reviewed this case and the rotation controls. Worker 1 independently checked the CI delta (68 shell controls), fault witnesses, recipients and timing arithmetic.

The [verified two-parent recovery checkpoint](https://github.com/yamanradwan1-rgb/JIWAR/commit/0f63378582a61a309128804abe7e3f3900c9a000) has tree `a1cf9b496278c52432f7ce904bcee51160bd74e8`. The isolated combined tree before Prime's evidence updates is `b0b7b60ad03be833b48e91809fe3792ca5eef94f`. Reproduce with the repository commands below. Private controlled experiments used the same application and migrations, not a model of the product. Across 388 non-document paths in the combined tree, 387 matched the final private harness workspace byte-for-byte; the remaining file is the hosted workflow, not a runtime input. The five Worker 2 files matched manifest `abd83d5152bbb85aa3713dff2192866800e4a059d7602b50bbe0486070f41322`. The additional instrumentation, temporary certificates and inputs are not application files. Neither raw credentials nor personal or hotel data are included.

**Disposition.** This is evidence for the named TWL checks in the synthetic hotel profile. FR-06 here means authorized service activity only: ordered status, timeline, user-visible state, delayed or duplicate wake, and foreground resynchronization. It is not a claim about dining, gifts, vouchers or production timing. FR-20 is limited to request and update events, their recipient effects and recovery; an effect does not mean a human acknowledged it. There is no claim here about every hotel policy, other products, or unsupervised operation. A recurring local delivery failure still needs the separate bounded per-job recovery increment, and delay and intervention need separate supervisor authority. Keep those gates explicit. Neither the 277 legacy cases nor the single owner-accessible private Preview are passed by this work.

## Manual history correction and compatible recheck

[Hosted 0f633785](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49202306302/job/151362475476) failed the staff heading comparison in the [chronology test](../../../tests/office/chronology.test.ts) at its original line 173. PostgreSQL 83, contracts 125 and guards 34 had passed; the operational result was **14/15**, not a successful run. The job uses isolated networking, a loopback server and Chromium headless shell 159.0.8154.6. It did not expose the browser's network hint.

**Two distinct local failures.** Against the unchanged build in UTC, the ordinary test passed. A static false browser network hint with a real successful protected loopback reply hid the first staff step immediately, failing the same heading comparison. That is a controlled reproduction, not a claim that the hosted cause is known. Separately, the earlier client could reopen a successful, delayed history read after an offline and online event occurred before the reply was applied. Worker 2 reproduced that second defect with actual browser network transitions and held decoding. No role, HTTP response or stored order was overridden.

**Correction.** A connectivity hint is not an authorization decision. The [manual panel](../../../apps/hotel-web/src/service-queue.tsx) now requires a successfully validated, protected read unbroken by a loss event. A loss advances a local generation and closes a displayed history. Responses spanning the change are refused both on receipt and before paint. An online event does not reopen a view. The original 30-second disclosure limit still starts when the read begins. There is no authority in this generation counter. Live watches, action rules, session checks, network isolation and existing error assertions are unchanged.

**Review.** Worker 1 checked the exact three-file correction and receipts. Worker 2 independently observed zero exposed steps through a real browser loss during an otherwise successful read, dismissal after display, no automatic return, subsequent manual access, expiry measured from request start and a genuine blocked POST with the view sealed. The ordinary durable test keeps all five ledger snapshots, adds a held v5 response with browser loss/return events, requires a cleared screen, reopens by a new explicit protected read and verifies a later loss clears the open history. Controlled network failures were not exempted from the ordinary suite.

**Isolated corrected tree** `f5435fe5e46ba8fe1c01d84435b7863352ef5083` before records. Only the manual staff screen, chronology harness and bilingual towel test differ from 0f633785. The service, database and all integration groups are unchanged. CI must independently run the entire resulting tree. A fresh locked install passed typecheck, both lint checks, 34 guards, 125 contracts and **15/15** operational cases; the 112 legacy files matched and the 277 legacy tests were enumerated only. Both application entries now hash to `5574f609eeda9412a4ad548752db2e197ce13a34f7e91a808ff4d7578a871ece` together. The guest manifest is `c9cd4a3542d32664423d223a83ea558fcccb7dea1f99fe7483bbe16b7d7bb22b`. The five private controls C, E, L, R and T below were then replayed with the same scripts and this exact pair. All eight cases passed. Worker 1 independently checked those result files and recomputed all five timing groups. The later 104 display observations gave nearest-rank p50 61.67–63.45 ms, p95 126.37–127.69 ms and p99 152.24–153.69 ms. The two timing samples are separate local runs, not a performance comparison. The initial timing results and script fingerprints are preserved rather than overwritten.

| Corrected run | SHA-256 of local result |
|---|---|
| Matched normal + false hint, first run (1/2) | `cc4606d6ec07a0f6d64b6b6dbab91c69014563175e4b08d1aed46cc543e24972` |
| Interrupted held read on previous client (0/1) | `84f856eb185e63198386185b6dc232806be67ed396157c4ef70c9fabbf60ff12` |
| Corrected chronology + false hint (2/2) | `0ab58a0b6ea7d04de14c49dbb3a8907f6063b77521615a61de4ebc5f6e93f633` |
| Worker 2 native transition | `e5e01da10f0745752407e6644c2bddcf0e4e69ef18a27869ed47b871a72d2de9` |
| Worker 2 initial hint and actual failed read | `0d58da866c9e1c14d7957cc6874e3b82533d529b9a1d6e33a0b6b6d73a0f6315` |
| Operational suite | `909ba0ff8ff462948a3a97a1f29cd8141a2282ace9a8956c890e3f83ed62d3c4` |
| C | `7dd871796d74d75f5fe17937395214228edf4a49569f50504758502a503580e5` |
| E | `346fdd417a985d36505cd8a58c9182b09d298f143fac5e5c52f651dec9e2746d` |
| L | `9770de90c7b079e03588740db72b6a62ea225c8a7f704d8008686f17ff6fb79a` |
| R | `29ede1e769fe51375a4bad0629d080e003384e1d1fa621f2efc77f04e00c4102` |
| T | `2c56e87fe961a12e9d2a4ac3f51078a76343d1582b8ed7940b13771333eb0822` |

## Reproduce the checked-in part

Use Node 24.24.0, npm 11.21.3, PostgreSQL 17.12 and Chromium 158.0.8127.0. Set `JIWAR_PG_BIN` and `JIWAR_CHROMIUM` to local test tools. The database helper creates a new disposable cluster. No live database, external delivery channel, remote identity or existing session is needed.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run lint
npm run test:boundaries
npm run test:contracts
npm run test:database
npm run build
find dist -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
python3 -I -B docs/autonomy/acceptance/check-v1.py
./node_modules/.bin/playwright test --list
npm run test:office
npm run lint
find build -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
```

Original combined candidate, local checks before the hosted discrepancy: locked offline install, 199 packages. Typecheck, lint before and after build, 34/34 boundary checks (145 sources, zero import errors), 125/125 contracts, 83/83 PostgreSQL groups and 15/15 operational host/browser checks passed. Zero skipped, failed, cancelled or todo. The planning checker rejected 55 structural mutations; it does not adjudicate the product. The 112 demonstration outputs retain manifest `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`. Both nine-file application entries together match `bd56a9d13e9c0b2b3ea7b6eda629c67b109160cdafe133ba2a513780bf940fd0` in the clean and supplemental runs. The separate 277-case historical suite was enumerated here, not executed. The [earlier red result](W03-transition.md) stands.

The following labels refer to [guest eligibility](../../../tests/integration/guest-access.test.ts), [catalog and command API](../../../tests/integration/handover-api.test.ts), [receipt store](../../../tests/integration/service-store.test.ts), [staff actions](../../../tests/integration/service-activity.test.ts), [notice projection](../../../tests/integration/service-notices.test.ts), [four journeys](../../../tests/office/towels.test.ts), [two-screen chronology](../../../tests/office/chronology.test.ts), [live refresh](../../../tests/office/live-notices.test.ts) and [namesake rooms](../../../tests/office/isolation.test.ts). C, E, L, R and T identify supplemental private controls below. A row describes the tested boundary, not a certification of the whole feature.

## JRN-A · 18 cases

| Case | Exercise and observation |
|---|---|
| TWL-001 | Guest eligibility and four journeys: a handover on a current stay established a scoped guest cookie. Early, expired, withdrawn and replaced occupancies could not issue or continue an eligible grant. Reusing the room sign did not inherit the first receipt. |
| TWL-002 | The actual localized catalog showed the published free offer, responsible department and hours. Move the service interval away from the current property-local hour, refresh, observe the closed state and absent choose action with zero sends. Restore availability. B also re-read after an actual closing minute without changing the publication. C checked half-open and overnight rules separately. |
| TWL-003 | Select two, review an Arabic/English note, edit it once, verify the old text is gone and compare the second bilingual draft and quantity. Explicitly confirm. No early send; the committed note, one operation key and the server reference matched after recovery. |
| TWL-004 | Catalog API refused zero and five units, invalid client fields and a review after reception closed the stay. A changed price needed review. Refusals produced no receipt, assignment or acceptance. C exercised one and four as positive boundaries. |
| TWL-005 | Four journeys used an independent admin-pool connection with asserted `REPEATABLE READ READ ONLY` transactions after the acknowledged receipt and at completion. The scoped stay, reviewed service, note, quantity, operation key, origin, destination and outbox matched. This is not a separately provisioned reporting account. |
| TWL-006 | The server-owned map routes towels to housekeeping. The API refused an unrouteable service at publication and confirmation, with zero drafts, keys, receipts, histories, outboxes, destinations or later task effects. C cross-checked other departments. This does not test an editable routing engine. |
| TWL-007 | Staff in an independent session opened the department queue through its own entry. They saw the new reference and note without a guest link. A separately authenticated desk observer had no task or watch. C checked two other scoped departments. |
| TWL-008 | Staff action tests raced two managers against each first version in ten rounds. Each pair had one winner and one stale result with the current version and assignee; versioned events and reassignments preserved the decision chain. |
| TWL-009 | Assignment was a separate event, not acceptance. Accept, start, explicit delivery and repeat commands preserved one effect per transition. An attempted backward step after start did not rewrite history. |
| TWL-010 | In T, deliver an older and a duplicate fixed wake after newer states, re-read authorized views and assert current identity and status without a second command or extra public stage. L reconciled recipient tuples independently of T's display timing. |
| TWL-011 | The same completion after a lost response replayed once. The active list excluded the terminal request, its guest timeline retained completion, and the attempt to reopen was refused. |
| TWL-012 | The two-screen test read actual guest and staff responses and reconstructed five committed versions in five independent snapshots. Actor class, action, department, reference, time and state matched. The guest saw four public stages, not assignment details. L and E checked specific log sinks and marker controls, not every conceivable log encoding. |
| TWL-013 | Receipt store: ten paired attempts in each of three race classes: same command, different keys for one draft and different drafts sharing a key. One record per race; a changed payload conflicted. The API also allowed a deliberate distinct draft. |
| TWL-014 | E interrupted an actual uncommitted request. L interrupted the response after commit; the same receipt survived. Staff offline during a change saw no usable stale work, then re-read current state. No second request or duplicate transition. |
| TWL-015 | L restarted the disposable server and projector process, then PostgreSQL, before projecting a committed order. Newly opened, independently authenticated contexts recovered the original request, timeline and scoped effects. API and consumer shared one process, not two independently deployed services. Separately, [the projection test](../../../tests/integration/service-notices.test.ts#L214) dropped the projection acknowledgment **after** commit; restart gave idle, one invalidate then current, and exactly three materialized effects. |
| TWL-016 | Namesake rooms: two populated organizations, identical property and room labels, then a new occupant in the first. Peer and successor could not see or act on the first guest's data. Rows, protected replies, redaction, UI, unchanged cursors and six intended effects matched. No request export endpoint exists; its future isolation remains untested. |
| TWL-017 | Full EN/EN, EN/AR, AR/EN and AR/AR manual journeys exercised both themes, direction, translated statuses, authored text and isolated references. [Guest handoff](../../../tests/office/guest.test.ts) restored device preferences for the next stay. R covered pending portrait/landscape/reload, not physical hardware. |
| TWL-018 | Distinct guest, dispatch, fulfillment and forbidden staff browser contexts, separate cookie jars, actual HTTP grants and no shared request IDs. The reference came from the committed command. Synthetic local issuance is not a real hotel sign-in. |

## Supplemental experiments, interpretation and first failures

**B · Two literal case checks.** The first passing four-pair browser test edited English into an Arabic/English note. The case text requires a bilingual first draft. The strengthened [journey](../../../tests/office/towels.test.ts) now checks both bilingual previews and zero early sends. The four guest/staff language pairs passed independently with the same application build. In a separate disposable check publish a short property-local interval, verify the open action, and revisit after the natural close minute **without republishing**. PostgreSQL's Asia/Amman clock read 187 ms and 225 ms past the minute before the respective EN and AR refreshes. Both returned closed, no choose action, zero submission attempts or requests. This is a fresh-read result, not an automatic timer in the guest UI. The clock experiment is private, not an additional slow case on every CI run.

**C · Routing and boundaries.** For property-local service windows, compare the same-day and cross-midnight clock decision at six instants for each of four intervals (24 comparisons). In the isolated database, seed independent assistants in three departments. Refuse six invalid commands before any of nine record classes changed. Seven genuine orders produced 14 projected effects. Check the literal towels → housekeeping, maintenance → maintenance and reception → reception rules as well as the exact original guest, occupancy and authorized dispatcher for each effect. All 21 audience-by-order queue reads matched their expected owner or empty result. Synthetic composed text at 199, 200, 201, 239 and 240 UTF-16 units round-tripped; 241 was refused. The catalog limit here is 240, not a promise to an operator or a change to older fixture values.

**E · Before COMMIT.** In an isolated child, stop after all inserts including destination but before sending COMMIT. An independent observer saw the specific backend idle in transaction and eight write locks, but zero new rows across nine counts. End that disposable child only, observe the backend disappear, and verify zero again before and after database restart. The browser had no success receipt. Two byte-identical deliberate sends with one interruption gave one acknowledged order and two authorized effects. This differs from merely rejecting an insert.

**L · After COMMIT.** First reject the last destination in a controlled transaction and prove no partial writes. Then withhold projection, drop a successful response body after actual upstream acceptance, exit the disposable process and restart the database. Start a new server PID on the same loopback origin and open fresh isolated contexts. The original command replayed, offline staff recovered and the request completed. A separate observer compared both screens at every version and 29 allowed or refused HTTP reads. The five processed source jobs materialized exactly 13 effects: dispatch at v1–5, the assignee at v2–5, the original guest at v1/3/4/5. Compare recipient, scope, purpose and version, not just totals. The observer outside housekeeping subscribed to no stream.

E and L scanned the controlled server's stdout and stderr, test database log and browser console at shutdown. The L scan covered 56, 50, 2,929 and 335 bytes respectively. The controls detected inserted markers, including a known refusal; 20 exact synthetic marker or digest checks found no targeted note, proof or credential in the observed sinks. No statement about third-party logs, arbitrary transformations or universal redaction follows.

**R · Emulated rotation while an order response is pending.** Hold only the first successful order response. Verify that the independent dispatcher sees the committed order but the guest does not see a receipt. Move 390 × 844 → 844 × 390, reload, confirm a single aborted request and no automatic resend, re-read the authorized recent list and exact detail, then return to portrait. Check language, direction, theme, decoded mark, local storage and note/quantity/reference in the database.

Two of the first four schedules reported an unclassified transport failure. A delay before the initial visible list was not a reliable diagnosis. Holding the follow-up notice for 600 ms after the second recent read reproduced a cancelled probe in all four schedules. Waiting for the HTTP 200 stream enrollment covering the latest protected read and notice epoch before opening detail passed all four with the same delay. The no-delay run also passed all four with two recent and two exact detail reads each. Only the original held submission and an actual watch cancellation could be expected aborts. The epoch barrier witnesses a tested transition, not every network schedule.

**T · Local observation interval, not an SLA.** Eight sequential rounds at one synthetic property made 40 accepted changes. The issuer and authorized API were real local code. Capture the actual COMMIT send and acknowledgement bracketing each database change. Relate each browser's monotonic clock to the server with six midpoint samples before and after, retaining the uncertainty. Compare reference, visible state, geometry and a double animation-frame opportunity, not hardware scan-out. For each event the interval runs from frame lower estimate minus COMMIT acknowledgement to frame upper estimate minus COMMIT send. Nearest-rank milliseconds:

| Display opportunities | n | median | p95 | p99 |
|---|---:|---:|---:|---:|
| Two guest screens | 64 | 54.99–56.32 | 94.55–96.79 | 111.76–113.37 |
| Dispatcher | 40 | 70.11–71.25 | 129.41–130.86 | 151.08–152.55 |
| All observations | 104 | 63.31–64.60 | 107.35–108.88 | 134.15–137.31 |

The combined p95 upper observations for wake, wake-to-probe, protected read, application and frame were 36.05, 7.88, 22.70, 9.20 and 30.40 ms. They are not additive or a complete decomposition. Replay eight earlier and eight duplicate content-free signals. Check no regression from the actual rows and command sequence, not an unused counter. The **104 display observations** are two guest surfaces plus the dispatcher; the separate **104 database effects** were one guest, the dispatcher and a carrier. The equal totals do not imply equal populations. These are correlated loopback samples, not independent traffic, capacity, field timing or proof of 5,000 users.

**Chronology regression.** Before the new UI, a first probe failed at the absent View history control. It also caught a TypeScript widening in the test fixture, fixed by retaining the literal department. The final strict case failed on the old compiled entry waiting for the corresponding detail response. Its current version checks the actual response even when the public status is visually unchanged, followed by detachment of the previous list, the new reference and the re-read ledger. No stripped assertion or skipped failure. The ordinary suite is separate from Worker 2's deliberate refusal during watch admission; that explicit negative returned an empty 403 and kept its strict no-error check red as documented in the [UI record](W13-staff-chronology.md).

### Private evidence fingerprints

These SHA-256 digests identify separately retained synthetic harnesses and receipts. They are not links or extra repository tests. Do not use private test artifacts as deployment inputs.

| Control | Harness | Sanitized result |
|---|---|---|
| B · bilingual | `b7b151966e79d04d765641d352d8981cff26835d824895b0af9840987e985ab5` | `b4f701b57160bf32f624593df568d0eee78b002b5efa61f036cf1134d2943eaa` |
| B · natural close | `27a69e1482eb08f68bf0870cd34a60e4ab77097b640b31b59e7870c2223c4d0c` | `63f46a1f881974f66d1aa6a135d8d45d9894a09cd605e66b0ba405c6f9d202f4` |
| C | `ef262ae76e49995b46bbf8bf104cc2c81dbcd7a33f3b1496b49898302dab719f` | `b7f8eded088576eed918339556e5e844a9b1379017c28a3787aace92ded50a10` |
| E | `a50fbafef2ede90b5f99861c91d61a1da9ede75dffeefb8bfafc62ab34b0dc6f` | `1f96fb55af9b86d28877ac4112da9f4e0588293067a37a6aecc69c824f79bce3` |
| L | `6e16da65203cc52f7d67785e03c3f33a0800cf89262bfe27ff48f2874ccd41d5` | `531b31555ee9f227fc8139eb5a83ad42e22dfc24ddb3ccb4a92cfbd23233ccf8` |
| R | `bf4d335addbc90e2d7cadfe10f323f9d9cdf0e9e5a9ce10a9237ecbfcbbbd90e` | `4cdd35bac7949a4a94c0d9f1df2c3549941f420cd42366f7725a4b5ab2924bfa` |
| T | `03023a26d57a58cbaa4e7fe5c6d739f76a49dbc9afe10017393475801b633e72` | `c2532034ab8cb3daed59701027880c855a28c0d8206dc03f47b3fe3a41de43f7` |

The injection child for E and L was `d8e4d20d177376123aec796e064be40ac69dd3dbe8c3fec7b109708dbf0d643f`. R paired refusal and correction receipts: `285cdbf9345d12969f87221268381dfee2614b7ef17f47e1332ac78c628f1253` and `168501a10f2d2fd1c08973e52bf0e708ac30baab1ce54ae56378e4e47c353896`. The first strict manual chronology case had source `6bda85d697c01427785adb5f6559c4db63c0b664d1d7ae1ee2d2dc7c4639d8ad`; old and new builds returned `1fabb79110ee9ca65036c9301c4a69d9c8211112326b82d378e4577d56443a00` and `79bd9c575320bc488a8e6c26b7feffef8bf3127b2214773c843b34bf7d8180b4`.

## Recovery

If the new staff UI needs withdrawal, prefer a reviewed forward correction. Restore the compatible, previously verified reader and client as one approved pair, preserving 015 data, the signed-in scope and all prior records. Never roll back by rewriting history, dropping rows, or suppressing a check. Do not treat the demonstration, laboratory entry, actual owner access, official promotion and production as the same outcome.
