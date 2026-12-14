# W12 · Dispatch and delivery in the staff workspace

**G2-W12-ACTIVITY-QUEUE · 14 December 2026 UTC.** Based on `7c3d9abc033fcdc5485c737c4277ea611b8ed279`. See [guest progress](W12-guest-activity.md). The staff screen consumes server-selected duties; account issuance and department choice are not browser operations.

## Operator controls

1. In the protected staff workspace, select **Service queue**. Access does not imply hotel editing rights. No service query runs before selection. Read active tasks, filter by state, page older requests or find a known reference. Completed work is available by reference or explicit filter, not in the default active list.
2. Review room, request, quantity, note, assignment and revision only when the server provides a current task. A review marker is not an actionable task. Times are explicitly UTC. Staff references are identifiers, not invented names.
3. Confirm assignment with a current eligible staff reference and revision. Assignment is **not** acceptance. The authorized dispatcher can accept separately. The assigned eligible carrier starts work; completion additionally requires explicit confirmation of delivery. The checkbox records an operator assertion, not proof of physical delivery.
4. Stale and conflicting writes require reconciliation. A lost reply allows a read or an explicit retry of the same immutable command. A positive acknowledgement is followed by a fresh read. Never send property or grant data as browser authority; allow the server to reject a withdrawn shift even if the page is stale.

## Verification

The six staff paths have SHA-256 manifest `5fb81abf897bb41a559c48006992f08b02f0a170dc66cc18fa887072f4fc95be`. The API import and panel import failed before implementation. Five [staff contracts](../../../tests/contracts/staff-service-queue.test.ts) cover scoped lists, roster identity, allowed operations, replies and transport. Run `npm run test:contracts`, `npm run test:boundaries`, `npm run build:office`, `npm run lint`, then the integrated protected browser tests with isolated database and browser paths. Never seed real account material.

On the private 012 + HTTP assembly, before the canonical join: Node 24.24.0, PostgreSQL 17.12, headless Chromium 158 over loopback HTTPS. 111 contracts, 34 guards, build, lint and 5 existing protected host groups passed. These counts describe that exact assembly, not the complete Release Candidate.

- Five independent browser contexts: one guest, two dispatchers, assigned carrier and out-of-scope staff. No property editing grant required for the service operators. Separate synthetic sessions and current duties; no UI role override.
- 93 checks and nine masked captures spanning English desktop and Arabic touch layouts. Withhold the committed guest reply. Find the one request by an authenticated read. Two dispatchers view the same version: one assigns, the other's stale action is not accepted. The winner accepts; only the assigned carrier can start. The carrier confirms delivery in Arabic after checking the explicit control.
- Withhold the first completion reply. An identical manual retry recovers the result; the item leaves the active list. The guest sees four ordered stages, even after manually recovering the original receipt. The withdrawn dispatcher loses details on recheck. No unexpected browser errors or missing application assets.
- Two guest command posts and six staff posts including the stale attempt and recovery. One request and initial history, four action events (assign/accept/start/complete) and four corresponding outbox entries. Correct operator and versions 2–5 were verified in PostgreSQL. Outbox rows do not prove delivery of notifications.

The trial used synthetic grants, not a live identity provider. There is no automatic event feed, guarantee of complete bilingual coverage or claim of physical-device testing. Prime separately owns the durable four-pair regression and merged verification. Off-device proof, production promotion and public sharing are not included. For rollback stop writes first and revert only this UI to its reviewed parent; preserve committed requests and audit history.
