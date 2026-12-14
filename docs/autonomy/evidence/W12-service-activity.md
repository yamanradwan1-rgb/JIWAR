# W12 · Staff delivery and current guest activity

G2-W12-STAFF · Worker 1 · 2026-12-14 00:34 UTC, candidate on `d0c96fe3a33dc7efebdf0c287ac48b2fe251f42b`.
This is the server/database portion of [TWL-006–016](../acceptance/scenarios-v1.json), not acceptance of those scenarios in browsers. See [S10](../plans/S10.md), [W05](W05-service-store.md), [the roster](W08-roster.md) and [guest access](W09-guest-access.md).

## What changes

- [Migration 012](../../../database/migrations/012_service_activity.sql) retains the 002 receipt, initial guest event and outbox plus the [011 frozen destination](W12-submission.md). It never assigns an old receipt to today’s occupant by room number. No mutation of earlier migrations, no destination guessed for a legacy receipt. Missing initial evidence on a destination-linked request means staff review and no guest timeline reconstructed from the receipt alone.
- [Server entry points](../../../modules/service-requests/index.ts) take the dedicated runtime pool, server-resolved session handle, selected property (plus fixed department for staff), and a [typed command](../../../packages/contracts/src/service-activity.ts). No posted actor, time, grant, room, route or price. The public DTO is not an authorization decision.
- `staffQueue`: active work by default, descending original creation time then reference. Explicit completed filter and individual detail support reconciliation. Page limit 1–50, default 20. Dispatchers/receivers can find department work; fulfillment-only employees see only their current revision’s assignments. `serviceAssignees` is not a staff directory: only a dispatcher receives scoped current duty IDs and revisions, without names or contact details.
- `changeServiceTask`: recompute actor/target rights and shifts after waits; check live stay window, room and occupancy under locks. Serialize the actor’s operation and request in that order; use full identifiers, not lock hashes, for matching. The same actor/key/input may reconcile the original result after reauthorization, not write again. A changed input conflicts. Only a current request may advance. A competing manager gets a stale version and current assignee instead of a second win.
- Assigning does **not** accept. A request can be accepted before assignment, but only the current eligible assignee can start accepted work. Reassignment before start requires a reason and preserves first acceptance. Completion requires explicit confirmation; no automated completion, silent reassignment, delivery after transfer or reopening of terminal requests. Loss of effective membership during fulfillment requires review, not a second fulfillment.
- One event per accepted staff change, contiguous from 2, and a linked outbox in the same commit. Record prior/new assignment, actor, relevant revisions, reason, operation fingerprint and server time; no free-text guest note, proof or handle in those records. Outbox entries are pending work, **not** evidence of notification delivery. A lost commit reply is `unknown`, never a success inferred from silence.
- `guestServiceActivity`: authenticated original guest, stay, room and occupancy only. `{reference}` shows frozen bilingual title, amount, quantity and public status transitions; staff IDs, reassignment reasons and operational notes stay out. `{kind:"recent"}` returns the latest 20 reference/title/quantity/status/time summaries plus as-of and more, not a proof that a particular unknown submission succeeded. No access for a companion in the same room, a revoked device or a later occupant. Review a matching reference or retry the original intent under current authority; never synthesize a new intent from a lost acknowledgment.

## Evidence on synthetic data

[Contract](../../../tests/contracts/service-activity.test.ts) and [PostgreSQL](../../../tests/integration/service-activity.test.ts) checks exercise the actual identity, handover, effective property profile, catalog, request and staff seams. Test accounts and handover decisions are private lab fixtures, not production identity verification.

| Exercise | Observed scoped result |
|---|---|
| Distinct guest, companion, manager and two assignees | Five ordered staff events and five outbox rows. First acceptance preserved after handoff. One completion after replay and restart. The guest timeline contains new, accepted, in progress, completed, not the two staffing actions. |
| Concurrent dispatch and retries | Ten two-manager races: one win and one stale response per request. Thirty subsequent pairs of identical commands: one change and one replay per pair. Forty event/outbox pairs, no duplicated change. Two requests sharing the same actor operation compete instead of both advancing. |
| Role, shift and destination | Changed memberships do not inherit work. Two observed PostgreSQL waits crossed target and actor cutoffs. A replacement room sign did not revoke the admitted guest. Moving 101 → 102 → 101, checkout and a new arrival all blocked the original delivery and redacted prior work. |
| Same identifiers in different scopes | Two synthetic hotels, both with room 101 and overlapping employees, persisted separate real requests. Other-scope reads and actions did not reveal each other’s request. A shared operator command key scoped correctly to each hotel. |
| Interrupted operations | Refused outbox insert left no durable action. Withheld a real COMMIT acknowledgment; the same command replayed once. A separate lost guest receipt survived restart; twenty of twenty-one own requests were shown, companion list empty, explicit request detail and replay matched. |
| Defects found before handoff | An artificial gap in 002 history initially produced a guessed first event. Now detail is refused and staff see review. Default queue initially retained a completed order. Now only explicit history/detail can find it. The original assertions were rerun, not weakened. |

### Private forward-upgrade exercise

A separate disposable 011 cluster held an actual synthetic guest request. A test-only constraint rejected recording the last migration receipt (SQLSTATE 23514). The 012 DDL rolled back; fingerprints of 12 populated relations, all 11 previous migration records, policies, indexes, functions and table/column grants matched. After removing only that temporary constraint, two concurrent migrators applied 012 once and another pass applied nothing. The existing order was visible; after an assignment and a real PostgreSQL restart, the original guest receipt and staff operation both replayed, one event/outbox pair remained. This is a local transactional failure/retry exercise, not a live production rollback or a disaster-recovery certification.

## Reproduction and limits

Use Node 24 and a trusted PostgreSQL 17 binary directory. The fixture provisions an isolated loopback cluster and closes it after each group; do not point this suite at an existing hotel database.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run lint
npm run test:boundaries
npm run test:contracts
JIWAR_PG_BIN=/path/to/postgresql/17/bin npm run test:database
npm run build
```

On 2026-12-14 00:38 UTC, the clean branch candidate from `d0c96fe3` used Node 24.24.0, npm 11.21.3, an offline install of 199 locked packages, PostgreSQL 17.12 on loopback and headless Chromium 158. The seven implementation/test paths match the earlier review manifest (SHA-256 `7deebefa0ba614122ad36a507bcd4211189cafc2aff4b44d1cb91d608ceb1236`). Typecheck, lint, build (112 files), 34/34 import checks, 94/94 contracts and 66/66 PostgreSQL groups passed, with no skipped tests. Planning structure rejected 55 mutations, not a product verdict. `JIWAR_CHROMIUM=/path/to/chromium JIWAR_PG_BIN=/path/to/postgresql/17/bin npm run test:office` also rebuilt both entries and passed 6/6 existing local office/guest host and browser groups. Those tests cover the prior desk and guest journey, not a staff order UI. PostgreSQL counts include the nine new service-activity groups; contract counts include three new groups.

Transport, operator sign-in, browser sessions, two-language UI, notification delivery, escalation and corrections, capacity and deployment are **not** certified by this handoff. No payment or room charge. Keep 012 isolated from main until independent review; a merged file does not mean business acceptance.
