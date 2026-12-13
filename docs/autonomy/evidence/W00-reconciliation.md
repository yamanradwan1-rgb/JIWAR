# W00-I · What the baseline actually demonstrates

**Inventory, not release acceptance.** Prime compared the original discovery,
case-level data and failure traces, then checked the compiled build separately.
All references below use the unmodified product at
`f3ab5182dfe1de64e681cf0b9f6ae8843041031f`. Only public-safe summaries belong
in this dossier. Raw results, profiles and screenshots stay out of Git.

## Regression ledger

The [initial report](W00-frontend.md) is a historical snapshot; its pending
lines are not a current task queue. The
[separate follow-up report](https://github.com/yamanradwan1-rgb/JIWAR/blob/a1c7670a05c0500069e4c29de96324dc26acd742/docs/autonomy/evidence/W00-frontend.md)
includes the precise launch overrides and per-spec breakdown. The
[baseline](W00-baseline.md) records inputs, recovery and configured tools.

| Run, in UTC on 2026-12-13 | What ran | What the result means |
|---|---|---|
| 03:08 full discovery set | 270 attempted in 16 files, 3 workers. 237 passed, 21 failed after launch, 12 blocked before launch; 0 skipped, 0 retries. | The only full run. 29 runner failures and four whole-test timeouts. The 33 unexpected results include all 12 missing-shell failures. |
| 03:36 diagnostic, one worker | The same 21 cases that failed after launch. Ten passed on repeat, ten photo cases still failed and one other failed. | All ten photo assertions reproduced. One timing case moved from a 30 s total timeout to the 5 s wait for the main heading. Do not call this a failed visual-geometry assertion. |
| 03:41 alternate launch, one worker | The 12 formerly blocked cases ran and passed with the scrollbar visibility option preserved. | The alternate executable can run these assertions. The pinned Chromium 159 installation is still missing. |
| 03:44 independent static comparison, one worker | Exactly the remaining timing case, [brand-identity.spec.ts:93](../../../tests/e2e/brand-identity.spec.ts), passed in 25,535 ms of 30,000 ms. | A compiled server is not a repeat of the cold development server. This does not prove a single cause or dependable timing. |

Matched case ID, source path, line, column and title across discovery and
repeats. The single compiled comparison matched ID
`2be5f82513aeb59a5477-2fa8a3e75df754a81bd8` on both earlier runs. The 21 and
12 groups are disjoint. All original cases have now reached a test body
at least once across configurations. **There was no green full run.**
There is no comparable earlier full cloud result for labeling new regressions.

For the compiled comparison, check all 21 test inputs and all 112 build files
against the baseline hash lists first. With `CI=1` and the original Playwright
configuration, use an external override for the verified executable, absolute
test root and a new local server: `npm run preview -- --port 4173 --strictPort`,
no server reuse. Select the single original test with a test list, compare
`--list` to that identity, then run `npm run test:e2e` with the external
config, original assertions, private output and `--workers=1`. No file in
the suite and no timeout was changed. The local server was temporary, not a
hosted preview.

## Supplementary read-only crawl

Ran the original [surface audit](../../../tests/e2e/surface-audit.mjs)
using the verified Chromium 158 executable in a fresh context at 1440 × 1000,
03:45:56–03:51:53 UTC. A separate private loopback controller served only
the 112 hash-verified files; client-side routes used the HTML entry point
for extensionless document requests. Unknown assets returned 404. Restrict
requests to this origin and GET/HEAD, set `JIWAR_AUDIT_URL` and
`JIWAR_AUDIT_OUTPUT` to the isolated origin and a new private file and
load the unmodified helper. The helper shares **one** page and browser
context across visits. No requests were blocked by the method or origin guard.

The helper exited **1**. It visited all 231 distinct destinations queued from
its eight seeds under its prefix and link rules. The cap was 400, with no
truncation. This is not all possible routes, roles or interactions. All
231 documents returned 200 and had a heading; no matched missing-page
marker, empty button name, horizontal overflow, cross-origin request,
write request or session storage key was recorded. A 200 and a heading
alone do not prove the correct route or content.

| Mutually exclusive flags at inspection | Destinations |
|---|---:|
| A local storage key only | 221 |
| Local key plus console errors | 6 |
| Console errors plus two broken loaded images | 1 |
| Console errors only | 1 |
| No issue recorded | 2 |
| **Total** | **231** |

The reported **229 flags are not 229 broken pages**. The same
`jiwar.hotel-commerce.v1` key was first observed at `/guest/home` and present
on 227 destinations. This says nothing about 227 independent writes. Eight
visits recorded a total of 23 console 404 messages. The server counted 7,423
successful responses and **25 missing responses across 15 distinct WebP
paths**, all in the excluded hotel-preview directory. Browser samples of
completed images, console messages and server responses have different
counting rules. Do not equate these with one another, the ten failed tests,
or the inventory of 21 absent references. On the development server the
same kind of missing asset can return HTML with status 200. Validate decoded
content as well as status; do not weaken the original photo checks.

Re-derived all 229 issue records from the ordered raw records, checking the
union rather than adding overlapping totals. Three isolated counterexamples
(an unexpected write, a missing issue record and an unexpected missing path)
were each rejected. No edits to the original measurements.

## Evidence fingerprints

SHA-256 of the raw reports, not of a release package:

| Input or record | SHA-256 |
|---|---|
| Original full run | `71483937e3dd69c649cbe1fc501a5d63ba22c6b981e645847740b8cf667a38e1` |
| 21-case repeat | `58d1fb491607b5b7298f4b25cb1a8761795f1ed5fbb2b89043a7927aabbace6d` |
| 12-case alternate launch | `abb298402fe669066aae54a088e18a429da28c5e2dec95fcc262be6bb5753765` |
| Compiled comparison | `3d1e58c360aa7380ebce81b941f0863742e19c654dbe38b64f54bf0adfd71ea6` |
| Unmodified surface audit source | `58593559d50594c53d621b427b379b9e4c17238dccb04f87ee0b9022c62a6018` |
| Surface audit output | `75a309c2786c5427df0275e02d06f77f9e8f8862755eb7671d42aec070a1a3f0` |
| Private server session record | `38c98f36c4497d86d1adf7aa0383ff2a910bbd3334d8256ab7417814e70c15db` |

## Open boundaries

- The [architecture audit](W00-architecture.md) and [storage probes](W00-backend.md)
  distinguish fixtures and browser state from authoritative server operations.
  Retain the historical no-write checks alongside a distinct future
  persisted guest-to-staff journey. No business operation was accepted.
- The [database drill](W00-tools.md) verified individual offline sessions,
  not multi-client access, tenant isolation or recovery under concurrent load.
- Supplemental cross-browser, visual and tool-scope reports and independent
  dossier review remain open. Reports on separate checkpoint branches are
  references, not a merged tree. No settings change, deployment or shared
  preview. Keep [S02](../plans/S02.md) in review until inventory sign-off.
