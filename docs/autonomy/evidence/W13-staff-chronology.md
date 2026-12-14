# W13 · Request history in the staff queue

**Worker 2 · G2-W13-HISTORY-UI · 14 December 2026 UTC**
[Server contract](W13-staff-history.md) · [Service refresh](W13-panels.md) · [TWL-012 and TWL-018](../acceptance/scenarios-v1.json) · [Parser checks](../../../tests/contracts/staff-history.test.ts)

## What a staff member can inspect

1. In the authorized service queue, open **View history** / **عرض السجل** for a full task. Only this view opts into the existing queue read with `{reference, includeHistory: true}`. The ordinary list and guest activity do not request the staff ledger. A redacted task cannot supply a timeline.
2. The request reference appears once above the steps. Each step gives the committed version, action, actor class, department, resulting state and explicitly labeled UTC time. The machine-readable timestamp preserves milliseconds. Assignment and acceptance are separate actions even when the status does not change. No employee identifier, room, free-text note or operation key is copied into a history step.
3. The newest step is marked current. If the source returns a bounded tail, the view explains the 64-step limit. It never invents a missing beginning. A gap, changing prefix, stale version, invalid transition, wider response or mismatched reference is not shown as history. Return reads the task again rather than restoring a stored note.
4. A live host renews the protected read; the notification itself carries no service details. A scope reset goes back through the ordinary queue. Without that opt-in, the history display expires 30 seconds from read start or earlier on an observed access loss. Revocation is not instantaneous in a running browser. Screen hiding and offline transitions do not trigger a task submission.

## Evidence and limits

Parent `0035f064767555371a51b907aa7edd67727b4d43`; five-path SHA-256 manifest `abd83d5152bbb85aa3713dff2192866800e4a059d7602b50bbe0486070f41322`. The earlier browser probe failed at the absent history action; the contract check failed on the missing reader. The fix adds three contract cases, not a replacement for a legacy test.

- **Clean build and gate:** On Node 24.24.0 and npm 11.21.3 an isolated offline install of 199 packages passed typecheck, lint before and after builds, 34 boundary checks, 125 contracts, and 14 office tests with zero skips. The demonstration emitted 112 files; the staff and guest builds emitted nine each. The office suite includes the four bilingual towel journeys, isolation, protected live updates and the capability-gated local host. This did not rerun the legacy browser inventory or the whole PostgreSQL suite.
- **Independent browser witness:** Chromium 158.0.8127.0 and PostgreSQL 17.12. The staff UI matched five committed steps and the guest UI matched four public status changes: assignment remained a staff-only step. A separate SQL read of the origin and task events joined to actor classes matched the reference, version, action, status, department and exact timestamps. The synthetic guest note and internal actor identifiers were not rendered as steps. The unauthorized observer saw no queue rows. Arabic and English in light and dark modes passed 36 layout checks (320, 360, 390, 430, 768, 1024, 1366, 1440 and 1920 CSS pixels). A late read after page hide could not reopen history. Following confirmed enrollment, the view cleared 20.204 s after the lab grant was withdrawn, without another action. Background updates preserved focus. The normal path’s unexpected-error list stayed empty.
- **Long and manual histories:** In a separate synthetic trial with the same five client paths and matching 015 source, 66 assignments and two exact retries produced 68 versions, not 70. Only versions 5–68 appeared, with 64 matching timestamps and the truncation warning in both languages. Without a relay, the display was still present at 24 seconds and absent at 31 seconds on the controlled browser clock. A denied refresh and the offline event each cleared it. These are separate lab controls, not extra cases in the checked-in office suite.
- **Negative kept separate:** In a separate 015 trial with the same reviewed client files, a withdrawal during watch admission produced one empty HTTP 403 and its corresponding Chromium console diagnostic. Holding the watch just before dispatch reproduced the result: zero response payload bytes, no task replay, history and actions gone 102 ms after withdrawal in that run. The strict no-error assertion stayed **red** for that deliberate refusal (`bad stream` and `console error` only). No error was exempted from the normal suite.

The browser comparison uses synthetic identities, isolated storage, a local HTTPS service and disposable PostgreSQL. The independent witness uses a separate connection in a repeatable-read, read-only transaction, not a separately provisioned reporting account. These checks do not establish physical device timing, all operational log retention, hosted access, complete wave acceptance or release readiness.

## Recheck

With the disposable helpers configured (`JIWAR_PG_BIN`, `JIWAR_CHROMIUM`) and no real account or production database:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck && npm run lint
npm run test:boundaries && npm run test:contracts
npm run build && npm run test:office && npm run lint
sha256sum apps/hotel-web/src/{office-api.ts,queue-api.ts,service-queue.tsx,service-queue.css} tests/contracts/staff-history.test.ts | sha256sum
```

For the separate visual comparison, open independent guest, dispatcher, assigned employee, unauthorized employee and observer sessions in the synthetic hotel. The observer is a second authorized dispatcher view. Create a two-towel request; assign, accept, start and confirm delivery. Compare the exact reference and stored origin plus ordered task events against the staff steps. Compare status changes only against guest activity. At each switch use a current authorized read. Hold a pending refresh across page hide, restore the screen, and test access withdrawal once after successful watch enrollment and separately before enrollment. Do not record cookies, bodies, notes or private session material.

| Local receipt | SHA-256 |
| --- | --- |
| Contract run | `99bd2ae0098846de965731a61d81daadda127c6aa8ed7b0067ae4ea6cf556bc4` |
| Full office run | `8ff76fb181b38343b9fc95ec57cfbf114c574b35830ce5a8839c581beb7a7e0f` |
| Separate chronology comparison | `84590f72f9aed7192b1c98eeef5c4c6577e208579679b933e20e2dc1a75c877a` |
| Deliberate pre-admission refusal, strict gate red | `5cdf48f6a7a75fe68a4571cb7e4149523b0dbc903d0d75e951a918657c9a88e8` |

Logs are local, time-dependent receipts, not expected deterministic rerun hashes. To roll back in the lab, rebuild the parent client with the compatible 015 server. Do not delete history or issue service commands.
