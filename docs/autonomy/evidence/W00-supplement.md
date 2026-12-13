# W00 · Scope of the final supplemental evidence

This addendum refers to independent, immutable reports. They are **not a
merged branch** and this is **not an acceptance run for the new product**.
All three lanes left the product, configuration, artwork and tests unchanged
from `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`.

| Scope | Evidence | Independent check |
|---|---|---|
| Original regression, compiled diagnostic and crawl | [Prime dossier, c4f1219](https://github.com/yamanradwan1-rgb/JIWAR/blob/c4f121971d0c2e03d1af8a57aadfa148c80d82af/docs/autonomy/evidence/W00-reconciliation.md) | [Initial run by spec](W00-frontend.md). Retain the 237 passes, 21 executed failures and 12 launch blocks as measured. |
| UI and workflows | [Worker 2, 02904c1](https://github.com/yamanradwan1-rgb/JIWAR/blob/02904c15eb8f3d8a4d160e57579e3e529468c1e7/docs/autonomy/evidence/W00-frontend.md) | Prime matched all 124 index entries and reconstructed 424 unique engine, route, viewport, language and theme combinations. Checked six towel simulations and six framed dialogs. Rejected 12 counterexamples: duplicate tuples, inverted directions, write attempts and unexpected note propagation in each engine. |
| Tool coverage and storage | [Worker 1, 1983d52](https://github.com/yamanradwan1-rgb/JIWAR/blob/1983d52d399094abf96959ad08cdc52678b78efb/docs/autonomy/evidence/W00-test-boundary.md) | Prime independently checked the TypeScript programs, ESLint API, two negative linter controls, strict helper diagnostics, and 16 storage observations against a separate copy. |

## Why these checks must stay separate

- **Rendering and usability.** All 424 cells met the limited document checks.
  Each of 60 showcase samples contained at least one broken image. The
  original 320 px English and Arabic gift labels split awkwardly, and the
  390 px Arabic WebKit dark switch briefly produced hard-to-read headings.
  Settled captures recovered. Check both transitions and settled states before
  sign-off. In all three engine samples, the Arabic guest experience reverted
  to English/LTR on reload while the theme survived. The current
  [provider](../../../src/app/providers.tsx) only persists the theme.
  Make the new language preference explicit and safe on shared devices.
- **Access and workflow.** Keyboard sampling covered 146 stops, not every
  control or screen reader. Nine of 28 automated accessibility checks needed
  follow-up: eight naming and 22 contrast node observations. Neither a clean
  accessibility verdict nor 30 confirmed violations follows. Guest notes
  never reached the separate staff fixture. A different guest page remained
  stale after a demo-clock change until reload. The first operational milestone
  still needs independent sessions and actual persisted outcomes.
- **Test inclusion.** The configured TypeScript projects include 66 local
  application inputs and two tool configs, not the 16 test specs or five
  helper scripts. ESLint checked 90 files including all 21. Strict DOM + Node
  checking of the specs alone gave zero diagnostics. Extra `allowJs` and
  `checkJs` checking of the standalone scripts produced 83 diagnostics at
  71 lines across four scripts. Reproduced the exact normalized digest
  `cc0434ddcfb33ccbae175589131b46e19892cbaf6c61b8cc8aa52dc909cb26ce`
  with the same parent and child dependencies. These are additional
  diagnostics, not new failures of the existing typecheck.

## Key presence is not a write count

In a separate, local Chromium 158 test at 1440 × 1000 on 2026-12-13
04:01:25–04:01:58 UTC, a before-load counter observed completed
`localStorage.setItem` calls for the demo commerce key. It delegated to the
original method and retained only initial and final presence and call counts,
never the stored values. The same 112 compiled files were hash-checked.
No external or non-read network requests. The temporary loopback server
was closed after use.

Visit the eight original [crawl seeds](../../../tests/e2e/surface-audit.mjs)
in order, then visit guest home a second time. In a second sequence, open
a new browser context **for each visit**. Wait for the main heading, fonts,
document completion, two animation frames and a further 250 ms. This is an
observation window, not a timing budget.

| Visits | One shared context | A fresh context for each visit |
|---|---|---|
| First four seeds | Key absent; no writes | Key absent; no writes |
| Guest home | Two writes; key visible | Two writes; key visible |
| Hotel, restaurant, merchant | Key already present; no new writes | Key absent; no writes |
| Guest home again | Key already present; no new writes | Two writes; key visible |

The 18-visit result (SHA-256
`9fd980253885729a9ceb33bce10975578bee1feb1937d7790b3ade5b149923e2`)
explains how a shared session can carry a flag across destinations. This is
not a census of writes on the earlier 231 visits, a database check or proof
of business delivery. The independent [store audit](W00-backend.md)
also shows why the browser store cannot be the operating source of truth.

Keep the raw measurements private. No real accounts, protected personal
data, production endpoints, publishing or settings changes are part of W00.
