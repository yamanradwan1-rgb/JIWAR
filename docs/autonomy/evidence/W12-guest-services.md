# W12 · Guest services and confirmed submission

**G2-W12-GUEST-SERVICES · 14 December 2026 UTC.** Incremental guest UI on `d0c96fe3a33dc7efebdf0c287ac48b2fe251f42b` (rollback parent). Prime owns the protected read/write endpoints and all publication. This patch does not deploy a Preview or change the demo.

## What the guest can do

- After server authorization and a current room read, open **Browse services**. An explicit catalog POST requests no property, grant or price override. Search either language or filter by department. Read the item's actual availability, local hours, quantity bounds and price. Only currently open offers are actionable. A paused item, no available team and a missing service are different outcomes.
- **Review request** checks a fresh offer. **Confirm request** checks it again. A changed price, content, coverage or review token prevents an outdated submission. A changed room, property revision or session causes an access recheck. The command includes only the reviewed details plus a new operation key and draft reference. No payment or room charge.
- The shared W04 request client binds the quantity, note and IDs for one deliberate submission. A double tap cannot launch two in-flight commands. An absent or mismatched reply is not success or refusal. **Retry same request** uses the original body only. **Refresh stay** and dismissal cannot discard an uncertain attempt in this panel. Leaving the session clears it; no permanent browser draft or secret storage.
- A confirmed receipt is an acknowledgement, not a current status. The bounded recent list and current timeline are a separate protected W12 change. If a page is lost before recovery, reconcile the stored record before starting a new request.

## Evidence and limits

Seven additive `tests/contracts/guest-services.test.ts` cases exercise the matching catalog, advisory details, changed terms, exact same-body retry, price cross-check and transport. The missing adapter and missing component were initially observed as failures. Run `npm run test:contracts`, `npm run test:boundaries`, `npm run lint` and `npm run build:office` on the integrated revision. The office build type-checks both clients. For a browser exercise use only an isolated property, test staff duties and an authorized synthetic stay; do not seed real guest details or copy session material into logs.

Private lab: canonical W10 client tree `a92c4706`, reviewed host and 010/011 trial manifest `3866e7ae…`. Six-file UI manifest SHA-256 `3daba93e27c6a426cf92159539fcd0e9ba9c682207637a43e7a86a36f4de17df`. Node 24.24.0, Chromium 158 headless with touch emulation, loopback TLS, PostgreSQL 17.12. The last local source pass had 98 contract and 34 architecture checks; these counts refer to that assembly, not the release.

1. The first pass checked 103 predicates. A second pass shortened the narrow toolbar, kept the localized clock together and returned keyboard focus to the launcher on close. Final trial: 106 assertions, 10 synthetic views (320, 390 and 1440px; English/Arabic; both themes). No unexpected browser errors or missing assets.
2. Unstaffed, paused and hidden items were not selectable. Price changes and a loss of shift coverage between review and confirmation produced **zero** guest commands. A failed catalog read did not submit.
3. Two towels with an Arabic note, 475 JOD minor units each (950 total). Withhold the first committed response, hide the product, change language, then explicitly retry. The same body yielded the original receipt and exactly one draft, request, key, history row, destination and initial outbox record. A separate intentional request then created a distinct second record. Across that run: 16 catalog reads and 3 command posts. A revoked stay cleared the private interface.

This proves a scoped synthetic submission path, not all TWL scenarios, a real identity provider, notifications, physical phones, or a production operation.
