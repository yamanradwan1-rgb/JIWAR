# W12 · HTTPS request processing and guest visibility

**G2-W12-HTTP · 14 December 2026 UTC.** Composition on [011](W12-submission.md), [guest submission UI](W12-guest-services.md) and [staff and activity store](W12-service-activity.md). Before combining these changes the candidate was `d0c96fe3a33dc7efebdf0c287ac48b2fe251f42b`. Retain the matching database separately for rollback. The previous code is not authorized to discard a later transition or its outbox.

## Scope

The existing [application server](../../../apps/api/office.ts) binds the hotel and optional service department on the server. A missing department denies queue access. A request cannot choose authority. The existing staff cookie is separate from the guest cookie. All requests use the existing same-origin JSON POST boundary:

| Path | Use |
|---|---|
| `/api/v1/staff/queue` | Read a scoped current list or exact record. No room details for a displaced stay. |
| `/api/v1/staff/assignees` | Dispatcher reads currently eligible assignees for the fixed department. |
| `/api/v1/staff/tasks` | A single explicit command with operation ID and expected version, under a current staff grant. |
| `/api/v1/guest/activity` | Read only the current authorized guest’s recent summaries or one reference’s public timeline. |

Recheck role, shift and occupancy at the operation, not only when the user opens a page. Assignment, first acceptance, start and delivery are separate actions. A reply lost after commit is recovered with the **same** operation, never an automatic repeat or instruction to deliver twice. The guest reads public transitions, not a sequence of internal assignments. Status reads are not live delivery receipts.

## What was tested

- Worker 1 independently checked the two-file transport pin `ff7ce2a86173d674b7a9c52ef18d7831f41271b70abc1adb6758bb87f8e32f2c` on the reviewed 012 implementation. The supplied case and two independent PostgreSQL 17.12 / TLS cases passed: 392 predicates, 80 POSTs and three deliberately withheld responses. Original guest, companion, dispatch and fulfillment roles remained distinct. A missing department and another scope were denied. The original reference was recoverable through recent activity; completion replayed with four total staff events and four matching outboxes.
- Concurrent departure: three actual database waiters encountered a committed stay closure. The guest read became signed out; staff saw a redacted review and a completion was refused. There was no delivery event to a successor.
- On the merged engineering tree `5f4f38c69cae378b439dccbc3c916dbd6c62ae7e` before documentation: clean locked install, typecheck, lint before/after builds, 34/34 architecture controls, 132 sources and 84 legacy edges with no import errors, 101/101 contracts, 67/67 PostgreSQL groups, 6/6 prior host and protected browser checks, no skipped cases. Planning checker rejected 55 mutations; this does not certify product acceptance. Demo, hotel and guest production-mode builds passed. Legacy discovery 277 in 17 files is not a pass. Reproduce using the [transition checks](W03-transition.md) and [transport integration test](../../../tests/integration/handover-api.test.ts).

The status panel and staff queue UI are **not in this server checkpoint**. A separate four-context Chromium trial on a composed, private follow-up exercised both languages, two database restarts, a real offline read, lost request and completion acknowledgments, and a single delivery history. It must be repeated on the actual integration. No real identity provider, notification delivery, external hotel data, payments, room charges, shared Preview or production deployment.
