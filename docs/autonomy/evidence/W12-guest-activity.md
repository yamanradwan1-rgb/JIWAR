# W12 · Reading guest requests without resubmitting

**G2-W12-ACTIVITY-QUEUE · 14 December 2026 UTC.** Reviewed base `7c3d9abc033fcdc5485c737c4277ea611b8ed279` (rollback parent). Companion [staff queue](W12-staff-queue.md) and [submission](W12-guest-services.md). This is a protected, manual read, not a notification service.

## Guest behavior

On a current stay, **Recent requests** asks the server for this guest's bounded list. **View progress** sends only the chosen opaque reference. The guest cannot choose a hotel, room or another guest. Titles, quantities and times are from the protected response. The timestamp is the last read in the hotel's time zone. More than 20 results is explicitly indicated; this is not a full-history export.

- The guest sees Received → Accepted → In progress → Completed. Assignment or reassignment can advance a version without generating a guest step. Refuse reordered, duplicate, missing, rolled-back or incompatible data on a detailed refresh. Show the original submission total, not a new quote.
- A missing reply leaves the original request uncertain. The separate read never equates a matching title, time or total with that command, does not send another order and does not overwrite later progress with the first receipt. An unavailable read hides prior results. Expiry or denial returns to an access check. No automatic polling or private browser storage.
- English and Arabic controls move keyboard focus to the panel on read and back to its launcher on close. Reference direction remains left-to-right. No staff identity, private staff action or guest note is accepted in a timeline.

## Independent inputs and local controls

The six guest paths have SHA-256 manifest `c0cc00c7ffa238984994a2c23fc9ab5b473c928329f63be939677c5134b6cd3c`. Prior to implementation the client import and then panel import failed. Five cases in [guest-activity.test.ts](../../../tests/contracts/guest-activity.test.ts) cover list order, history, prior data, failures and wire scope.

In a separate synthetic Chromium 158 session over loopback HTTPS and PostgreSQL 17.12 with the 012 server and HTTP transport, 97 checks and 13 protected reads passed. Five masked captures covered 390px touch, 320px Arabic dark and 1366px desktop. Staff progression in this **first** exercise was driven through separate staff API sessions, not the office UI. No private artifacts are included.

1. Withhold one successful POST response. Open the guest list, then the detail. The first step appears before any retry. An assignment does not add another guest step.
2. Accept and start from authorized sessions. Verify each guest step through a manual read. Complete, show the old three steps until refreshed, then show four in Arabic.
3. Interrupt the next progress read. The old reference and history disappear. Reopen and inspect. Replay the original command manually; the original receipt returns without rolling the history back. Reload and recheck from the server. Revocation removes the protected view.

The later five-context browser test is recorded separately with the staff controls. Neither exercise certifies real accounts, phones or a complete Arabic-throughout scenario. The original demo never sends these requests.
